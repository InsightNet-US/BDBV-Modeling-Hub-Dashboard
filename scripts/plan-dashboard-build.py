"""Plan a dashboard build against the artifact from the last successful Pages deployment."""
import hashlib
import json
import os
from pathlib import Path, PurePosixPath
import re
import shutil
import subprocess
import sys
import tarfile
import tempfile


MODEL_FILE = re.compile(r"model-output/([^/]+)/(\d{4}-\d{2}-\d{2})-\1\.(?:csv|parquet)")
DATE = re.compile(r"\d{4}-\d{2}-\d{2}")
WORKFLOW = ".github/workflows/build-deploy.yml"
HUB_URL = "https://github.com/InsightNet-US/BDBV-Modeling-Hub.git"
SCHEMA_VERSION = 1


def run(*args):
    return subprocess.check_output(args)


def git(path, *args):
    return run("git", "-C", str(path), *args)


def tree(path, *names):
    return git(path, "ls-tree", "-rz", "HEAD", "--", *names)


def digest(raw):
    return hashlib.sha256(raw).hexdigest()


def dashboard_inputs():
    return {
        "schema": SCHEMA_VERSION,
        "dashboard": digest(tree(".", WORKFLOW, "index.html", "evaluation.html", "assets", "pipeline", "scripts", "data/geo")),
        "preview": os.environ["PREVIEW_REF"],
        "preview_gate": digest(os.environ["PREVIEW_PASSPHRASE"].strip().encode()),
        "ensemble": [os.environ.get("ENSEMBLE_SOURCE", ""), os.environ.get("ENSEMBLE_MODEL_ID", "")],
    }


def hub_inputs(hub):
    rounds = {}
    other = []
    for entry in tree(hub, "model-output").split(b"\0"):
        if not entry:
            continue
        info, name = entry.split(b"\t", 1)
        match = MODEL_FILE.fullmatch(os.fsdecode(name))
        if match and info.startswith(b"100"):
            rounds.setdefault(match[2], []).append(entry)
        elif not name.endswith((b".md", b".txt")):
            other.append(entry)
    return {
        "branch": git(hub, "rev-parse", "--abbrev-ref", "HEAD").decode().strip(),
        "commit": git(hub, "rev-parse", "HEAD").decode().strip(),
        "shared_hub": digest(tree(hub, "auxiliary-data", "hub-config", "model-metadata", "target-data")
                             + b"\0".join(other)),
        "rounds": {ref: digest(b"\0".join(entries)) for ref, entries in rounds.items()},
    }


def clone_hub(hub):
    branch = os.environ["HUB_BRANCH"]
    args = ["git", "clone", "--depth", "1", "--branch"]
    result = subprocess.run([*args, branch, HUB_URL, str(hub)], stderr=subprocess.PIPE)
    if result.returncode:
        print(f"Could not clone Hub ref {branch!r}; retrying with main.", file=sys.stderr)
        subprocess.run([*args, "main", HUB_URL, str(hub)], check=True)


def plan(current, previous):
    if not isinstance(previous, dict) or previous.get("schema") != SCHEMA_VERSION:
        return "full", [], "No compatible deployment state"
    for field in ("branch", "dashboard", "shared_hub", "preview", "preview_gate", "ensemble"):
        if current[field] != previous.get(field):
            return "full", [], f"Changed {field}"
    if current["preview"] and not previous.get("preview_ok"):
        return "full", [], "Retrying the preview build"
    before = previous["rounds"]
    after = current["rounds"]
    if not isinstance(before, dict) or not all(DATE.fullmatch(ref) for ref in before):
        raise ValueError("Invalid round date in deployment state")
    changed = sorted(ref for ref in before.keys() | after.keys() if before.get(ref) != after.get(ref))
    if changed:
        return "partial", changed, "Changed submission files"
    return "skip", [], "Dashboard inputs are unchanged"


def api(repo, endpoint):
    return json.loads(run("gh", "api", f"repos/{repo}/{endpoint}"))


def last_deployment(repo, server):
    run_url = re.compile(re.escape(f"{server}/{repo}/actions/runs/") + r"(\d+)/job/(\d+)")
    for deploy in api(repo, "deployments?environment=github-pages&per_page=30"):
        statuses = api(repo, f"deployments/{deploy['id']}/statuses?per_page=20")
        success = next((s for s in statuses if s["state"] == "success"), None)
        if not success:
            continue
        # Stop at the actual successful deployment. Reusing older outputs when a newer
        # deployment has no recognized artifact could make a no-change decision incorrect.
        match = run_url.fullmatch(success["log_url"])
        if match is None:
            break
        run_id, job_id = match.groups()
        workflow = api(repo, f"actions/runs/{run_id}")
        if workflow["path"] != WORKFLOW or workflow["head_branch"] != "main":
            break
        job = api(repo, f"actions/jobs/{job_id}")
        bundle = re.fullmatch(r"deploy \(github-pages-(\d+)\)", job["name"])
        if job["conclusion"] == "success" and bundle:
            return run_id, bundle[1]
        break
    return None


def download(repo, run_id, artifact, destination):
    run("gh", "run", "download", run_id, "--repo", repo, "--name", artifact, "--dir", str(destination))


def extract_data(archive, destination):
    """Restore generated data only, using regular files and directories."""
    with tarfile.open(archive) as tar:
        for member in tar:
            path = PurePosixPath(member.name)
            if path.parts[:1] != ("data",) and path.parts[:2] != ("preview", "data"):
                continue
            if ".." in path.parts or not (member.isfile() or member.isdir()):
                raise ValueError("Unexpected member in deployed data")
            tar.extract(member, destination, filter="data")


def check_data(data, expected_commit):
    manifest = json.loads((data / "manifest.json").read_text())
    commit = manifest["hub"]["commit"]
    if not re.fullmatch(r"[0-9a-f]{7,40}", commit) or not expected_commit.startswith(commit):
        raise ValueError("Deployed data does not match its recorded Hub commit")
    for version in manifest["as_of_versions"]:
        if not DATE.fullmatch(version) or not (data / "observed" / f"{version}.json").is_file():
            raise ValueError("Missing or invalid observed file in deployed data")
    for entry in manifest["rounds"]:
        ref = entry["reference_date"]
        if not DATE.fullmatch(ref) or not all((data / sub / f"{ref}.json").is_file() for sub in ("rounds", "trend")):
            raise ValueError("Missing or invalid round files in deployed data")


def checkpoint(repo, temp):
    baseline = last_deployment(repo, os.environ["GITHUB_SERVER_URL"])
    if baseline is None:
        return None, {}
    run_id, attempt = baseline
    with tempfile.TemporaryDirectory(dir=temp) as scratch:
        scratch = Path(scratch)
        download(repo, run_id, f"dashboard-state-{attempt}", scratch)
        previous = json.loads((scratch / "dashboard-state.json").read_text())
    return baseline, previous


def restore(repo, temp, baseline, previous):
    run_id, attempt = baseline
    with tempfile.TemporaryDirectory(dir=temp) as scratch:
        scratch = Path(scratch)
        download(repo, run_id, f"github-pages-{attempt}", scratch)
        extracted = scratch / "site"
        extract_data(scratch / "artifact.tar", extracted)
        check_data(extracted / "data", previous["commit"])
        if previous["preview"]:
            check_data(extracted / "preview" / "data", previous["commit"])
        shutil.move(extracted, temp / "dashboard-base")


def main():
    temp = Path(os.environ["RUNNER_TEMP"])
    repo = os.environ["GITHUB_REPOSITORY"]
    dashboard = dashboard_inputs()
    hub = Path(os.environ["HUB_DIR"])
    baseline, previous = None, {}
    current = dashboard
    mode, rounds, reason = "full", [], "Scheduled full build or on-demand run"
    reuse_errors = (OSError, ValueError, TypeError, KeyError, subprocess.CalledProcessError, tarfile.TarError)
    if "--incremental" in sys.argv:
        try:
            baseline, previous = checkpoint(repo, temp)
            reason = "No compatible successful Pages deployment"
            if baseline and isinstance(previous, dict) and previous.get("branch") == "main":
                head = run("git", "ls-remote", HUB_URL, "refs/heads/main").decode().split()
                if head and head[0] == previous.get("commit"):
                    current = previous | dashboard
                    mode, rounds, reason = plan(current, previous)
        except reuse_errors as error:
            print(f"Could not reuse a deployment: {error}", file=sys.stderr)
            reason = "Deployment checkpoint unavailable"
    if mode != "skip":
        clone_hub(hub)
        current = dashboard | hub_inputs(hub)
        print(f"Hub at {current['commit']} ({current['branch']})")
        if baseline:
            try:
                mode, rounds, reason = plan(current, previous)
                if mode == "partial":
                    restore(repo, temp, baseline, previous)
            except reuse_errors as error:
                print(f"Could not reuse a deployment: {error}", file=sys.stderr)
                mode, rounds, reason = "full", [], "Deployment checkpoint unavailable"
    if mode != "skip":
        (temp / "dashboard-state.json").write_text(json.dumps(current))
    if baseline:
        reason += f" (deployment from run {baseline[0]})"
    summary = f"**Dashboard build: {mode}.** {reason}"
    if rounds:
        summary += "\n\nForecast rounds: " + ", ".join(rounds)
    print(summary)
    with open(os.environ["GITHUB_STEP_SUMMARY"], "a") as file:
        file.write(summary + "\n")
    with open(os.environ["GITHUB_OUTPUT"], "a") as file:
        file.write(f"mode={mode}\nrounds={' '.join(rounds)}\nbundle=github-pages-{os.environ['GITHUB_RUN_ATTEMPT']}\n")


if __name__ == "__main__":
    main()
