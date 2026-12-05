"""Evaluation inputs (pipeline/evaluate.py): cutoff, horizons, observed trend, and the export on a tiny hub."""
import csv
import gzip
import json
import shutil
import sys
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import config  # noqa: E402
from evaluate import cutoff_week, export, horizon, observed_trend  # noqa: E402


def test_cutoff_is_four_weeks_before_the_last_closed_week():
    # release of Sunday 29 Nov 2026: last closed week ends Sat 28 Nov; scorable weeks end <= 31 Oct
    assert cutoff_week("2026-11-29") == "2026-10-31"
    # a Saturday release: that week is still open, so the last closed week is the one before
    assert cutoff_week("2026-11-28") == "2026-10-24"


def test_horizon_counts_weeks_from_the_reference_week():
    assert horizon("2026-10-31", "2026-10-31") == 0
    assert horizon("2026-10-17", "2026-10-31") == -2
    assert horizon("2026-11-14", "2026-10-31") == 2


@pytest.mark.parametrize("base,val,want", [
    (10, 12, "increase"), (10, 11, "stable"), (10, 8, "decrease"), (10, 9, "stable"),
    (0, 0, "stable"), (0, 1, "increase"),
])
def test_observed_trend_follows_the_dashboard_rule(base, val, want):
    obs = {"2026-10-24": float(base), "2026-11-07": float(val)}   # R-7 and R+1 for R = 31 Oct
    assert observed_trend(obs, "2026-10-31", 1) == want


def test_observed_trend_needs_both_weeks():
    assert observed_trend({"2026-10-24": 3.0}, "2026-10-31", 1) is None


# ---------------------------------------------------------------- a tiny hub
R1 = "2026-10-17"
WEEKS = ["2026-10-03", "2026-10-10", "2026-10-17", "2026-10-24", "2026-10-31", "2026-11-07"]
LOCS = [("CD", "DRC", "country", ""), ("CD-IT", "Ituri", "province", "DRC"), ("CD-IT-01", "Zone A", "health zone", "Ituri")]


def write_hub(root: Path):
    (root / "hub-config").mkdir(parents=True)
    (root / "hub-config" / "tasks.json").write_text(json.dumps({"rounds": [{
        "round_name": config.ROUND_NAME, "model_tasks": [{"task_ids": {
            "reference_date": {"required": None, "optional": [R1]},
            "location": {"required": None, "optional": [l[0] for l in LOCS]},
            "target_end_date": {"required": None, "optional": WEEKS},
            "target": {"required": None, "optional": [config.TARGET]}}}]}]}))
    (root / "auxiliary-data").mkdir()
    with open(root / "auxiliary-data" / "locations.csv", "w", newline="") as f:
        w = csv.writer(f)
        w.writerow(["location", "location_name", "location_type", "parent"])
        w.writerows(LOCS)
    (root / "target-data").mkdir()
    with open(root / "target-data" / "time-series.csv", "w", newline="") as f:
        w = csv.writer(f)
        w.writerow(["as_of", "target_end_date", "target", "location", "location_name", "location_type", "observation"])
        for i, wk in enumerate(WEEKS):
            for loc, name, typ, _ in LOCS:
                w.writerow(["2026-11-29", wk, config.TARGET, loc, name, typ, 10 + i])
    (root / "model-metadata").mkdir()
    for mid, extra in (("A-one", ""), ("B-two", ""), ("Hub-base", "designated_model: false\n")):
        (root / "model-metadata" / f"{mid}.yml").write_text(f"team_abbr: {mid.split('-')[0]}\nmodel_name: {mid}\n{extra}")
    # A: weeks 10-03..11-07, B: weeks 10-10..11-07 (both 3 samples), baseline: 10-17..11-07
    for mid, weeks, val in (("A-one", WEEKS, 12), ("B-two", WEEKS[1:], 20), ("Hub-base", WEEKS[2:], 10)):
        d = root / "model-output" / mid
        d.mkdir(parents=True)
        with open(d / f"{R1}-{mid}.csv", "w", newline="") as f:
            w = csv.writer(f)
            w.writerow(["reference_date", "target", "target_end_date", "location", "output_type", "output_type_id", "value"])
            for loc in ("CD", "CD-IT"):
                for wk in weeks:
                    for s in range(3):
                        w.writerow([R1, config.TARGET, wk, loc, "sample", s, val + s])


def rows(path: Path):
    with gzip.open(path, "rt") as f:
        return list(csv.DictReader(f))


def test_export_on_a_tiny_hub(tmp_path, monkeypatch):
    hub, work = tmp_path / "hub", tmp_path / "work"
    write_hub(hub)
    work.mkdir()
    monkeypatch.setattr("evaluate.BASELINE_ID", "Hub-base")
    meta = export(hub, work)
    assert meta["cutoff"] == "2026-10-31" and meta["rounds"] == [R1]
    assert meta["models"]["Hub-base"]["kind"] == "baseline"
    assert meta["models"][config.DASHBOARD_ENSEMBLE_ID]["kind"] == "ensemble"

    s = rows(work / "samples.csv.gz")
    weeks = {r["target_end_date"] for r in s}
    assert max(weeks) == "2026-10-31"                       # 11-07 is after the cutoff
    ens = [r for r in s if r["model"] == config.DASHBOARD_ENSEMBLE_ID and r["location"] == "CD"]
    # the pool keeps a member's rows only for the weeks it submitted: 10-03 has A's 3, 10-10 on has 6
    assert sum(r["target_end_date"] == "2026-10-03" for r in ens) == 3
    assert sum(r["target_end_date"] == "2026-10-10" for r in ens) == 6
    assert len({r["sample_id"] for r in ens}) == 6           # unique ids across members
    assert not any(r["model"] == "Hub-base" for r in ens)
    assert {r["level"] for r in s} == {"country", "province"}
    assert {r["horizon"] for r in s if r["model"] == "A-one"} == {"-2", "-1", "0", "1", "2"}

    # energy score: the weeks every model covered (baseline from 10-17) up to the cutoff, same ids each week
    j = rows(work / "joint.csv.gz")
    assert {r["target_end_date"] for r in j} == {"2026-10-17", "2026-10-24", "2026-10-31"}
    for mid in ("A-one", "B-two", "Hub-base", config.DASHBOARD_ENSEMBLE_ID):
        per_week = {}
        for r in j:
            if r["model"] == mid and r["location"] == "CD":
                per_week.setdefault(r["target_end_date"], set()).add(r["sample_id"])
        assert len({frozenset(v) for v in per_week.values()}) == 1, mid

    b = rows(work / "binary.csv.gz")
    assert all(r["predicted"] == "1.0" and r["observed"] == "1" for r in b)

    # trend: R-7 = 10-10 (B and A have it; the baseline does not); horizons 0..2 end by the cutoff
    t = rows(work / "trend.csv.gz")
    assert {r["model"] for r in t} == {"A-one", "B-two", config.DASHBOARD_ENSEMBLE_ID}
    assert {r["horizon"] for r in t} == {"0", "1", "2"}
    # observed 10-10 = 11, 10-31 = 14: increase at h = 2; constant trajectories are stable
    a2 = {r["predicted_label"]: float(r["predicted"]) for r in t if r["model"] == "A-one" and r["horizon"] == "2" and r["location"] == "CD"}
    assert a2 == {"decrease": 0.0, "stable": 1.0, "increase": 0.0}
    assert {r["observed"] for r in t if r["horizon"] == "2"} == {"increase"}


# ---------------------------------------------------------------- R scoring (skipped without R + scoringutils)
def _have_scoringutils():
    import shutil
    import subprocess
    if not shutil.which("Rscript"):
        return False
    r = subprocess.run(["Rscript", "-e", "stopifnot(packageVersion('scoringutils') >= '2.1.0')"], capture_output=True)
    return r.returncode == 0


@pytest.mark.skipif(not _have_scoringutils(), reason="Rscript with scoringutils >= 2.1.0 not available")
def test_r_scoring_on_the_tiny_hub(tmp_path, monkeypatch):
    import subprocess

    import numpy as np
    hub, work = tmp_path / "hub", tmp_path / "work"
    write_hub(hub)
    work.mkdir()
    monkeypatch.setattr("evaluate.BASELINE_ID", "Hub-base")
    meta = export(hub, work)
    (work / "meta.json").write_text(json.dumps(meta))
    out = work / "eval"
    subprocess.run(["Rscript", str(Path(__file__).resolve().parents[1] / "evaluate.R"), str(work), str(out)], check=True)
    idx = json.loads((out / "scores.json").read_text())
    assert idx["meta"]["format"] == 2
    assert idx["endpoints"]["energy"]["levels"]["country"]["horizons"] == []
    assert idx["endpoints"]["incidence"]["levels"]["country"]["horizons"] == [-2, -1, 0, 1, 2]
    # levels kept apart: one file each
    assert set(idx["endpoints"]["incidence"]["levels"]) == {"country", "province"}
    inc = json.loads((out / "incidence" / "country.json").read_text())
    assert inc["locations"] == ["CD"]
    ql = np.array(idx["meta"]["quantile_levels"])
    ranges = idx["meta"]["ranges"]
    c = inc["cols"]

    def row(model, week):
        for i in range(len(c["m"])):
            if inc["models"][c["m"][i]] == model and inc["weeks"][c["w"][i]] == week:
                return i
        return None

    def wis(y, traj):
        q = np.quantile(traj, ql)
        return float(np.sum(((y < q) - ql) * (q - y)) / ((len(ql) - 1) / 2 + 0.5))
    # one row per target, scored against that week (R = 10-17; observed 10 + week index)
    for h, w in ((-2, "2026-10-03"), (0, "2026-10-17"), (2, "2026-10-31")):
        i = row("A-one", w)
        y = 10.0 + WEEKS.index(w)
        assert c["h"][i] == h
        assert c["wis"][i] == pytest.approx(wis(y, [12.0, 13.0, 14.0]), rel=1e-3)
        if h >= 0:   # the baseline starts at 10-17
            assert c["wis"][row("Hub-base", w)] == pytest.approx(wis(y, [10.0, 11.0, 12.0]), rel=1e-3)
        else:
            assert row("Hub-base", w) is None
        # coverage bits: set exactly when y lies in the central interval of that width (width 0: the median)
        q = np.quantile([12.0, 13.0, 14.0], ql)
        for b, r in enumerate(ranges):
            lo, hi = (q[list(ql).index(0.5)],) * 2 if r == 0 else (
                q[np.argmin(abs(ql - (1 - r / 100) / 2))], q[np.argmin(abs(ql - (1 + r / 100) / 2))])
            assert bool((c["cov"][i] >> b) & 1) == bool(lo <= y <= hi), (w, r)
    en = json.loads((out / "energy" / "country.json").read_text())
    assert en["cols"]["energy_score"] and "h" not in en["cols"]
    assert json.loads((out / "trend" / "country.json").read_text())["cols"]["rps"]


@pytest.mark.skipif(not shutil.which("node"), reason="node not available")
def test_eval_agg_node():
    """the page's aggregation (assets/evalagg.js), tested with node's test runner"""
    import subprocess
    test = Path(__file__).with_name("eval_agg.test.mjs")
    r = subprocess.run(["node", "--test", str(test)], capture_output=True, text=True)
    assert r.returncode == 0, r.stdout + r.stderr
