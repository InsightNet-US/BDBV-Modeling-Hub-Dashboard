"""Forecast evaluation of the cases target (data/eval/scores.json), for evaluation.html.

Run after build.py, from the repository root:  python pipeline/evaluate.py
It reads the hub directly (same HUB_DIR as build.py), writes the scoring inputs to a working directory and
runs pipeline/evaluate.R, which scores them with the R package scoringutils. The output replaces
data/eval/scores.json only when the whole run succeeds, so a failure keeps the previous scores.

What is scored (owner's decisions, 2026-12-04):
- Truth is the LATEST target-data release. A week is scored only when it ends at least 4 weeks before
  that release's last closed week (as_of 29 Nov -> last closed week 28 Nov -> weeks ending <= 31 Oct).
- Every model, including the hub baseline (designated_model: false, hidden on the dashboard), and the
  dashboard ensemble (the linear pool of the round's models, as on the main pages, where at least
  ENSEMBLE_MIN_MODELS models gave the location). A hub ensemble is scored as a model of its own.
- Endpoints: weekly incidence (samples: WIS from quantiles, coverage, bias; energy score jointly over the
  round's scored weeks), P(>=1 case) per week (binary), trend category per horizon 0-3 (ordinal:
  decrease < stable < increase, the dashboard's +-10% rule against each trajectory's own week R-7).
- Geographic levels are never pooled: R summarises each level (country, province, health zone) apart.
"""
from __future__ import annotations

import csv
import gzip
import json
import os
import shutil
import subprocess
import sys
import tempfile
from datetime import datetime, timedelta, timezone
from pathlib import Path

import numpy as np

import config
import hub_io
from summarize import (_complete_rows, _trend_pairs, _trend_pct, d, iso, last_complete_week, samples_matrix,
                       stack_members)

BASELINE_ID = os.environ.get("EVAL_BASELINE", "BDBVHub-baseline")
SCORE_LAG_WEEKS = 4
EVAL_FORMAT = 2   # layout of data/eval (2: per-target scores per endpoint and level); the page checks it
LEVELS = ("country", "province", "health zone")
TREND_LABELS = ("decrease", "stable", "increase")


def cutoff_week(latest_as_of: str, lag_weeks: int = SCORE_LAG_WEEKS) -> str:
    """Last scorable week: the release's last closed week minus `lag_weeks` weeks."""
    return iso(d(last_complete_week(latest_as_of)) - timedelta(days=7 * lag_weeks))


def horizon(week: str, reference_date: str) -> int:
    return (d(week) - d(reference_date)).days // 7


def observed_trend(obs: dict[str, float], reference_date: str, h: int,
                   threshold: float = config.TREND_THRESHOLD) -> str | None:
    """Observed category of week R+h against week R-7 in the latest release (dashboard rule)."""
    R = d(reference_date)
    b, v = obs.get(iso(R - timedelta(days=7))), obs.get(iso(R + timedelta(days=7 * h)))
    if b is None or v is None:
        return None
    p_dec, p_inc = _trend_pct(np.array([v]), np.array([b]), threshold)
    return TREND_LABELS[0] if p_dec else TREND_LABELS[2] if p_inc else TREND_LABELS[1]


class Writer:
    """Gzipped CSV with a header row."""
    def __init__(self, path: Path, header: list[str]):
        self.f = gzip.open(path, "wt", newline="")
        self.w = csv.writer(self.f)
        self.w.writerow(header)
        self.n = 0

    def row(self, *vals):
        self.w.writerow(vals)
        self.n += 1

    def close(self):
        self.f.close()


def export(hub: Path, work: Path) -> dict | None:
    """Write samples / joint / binary / trend inputs for R into `work`; return the run's metadata
    (None when no week is scorable yet)."""
    locs = hub_io.read_locations(hub)
    level = dict(zip(locs["location"], locs["location_type"]))
    names = dict(zip(locs["location"], locs["location_name"]))
    # a health zone's province (locations.csv gives the parent's name), for the page's location picker
    prov_code = {n: c for c, n, t in zip(locs["location"], locs["location_name"], locs["location_type"]) if t == "province"}
    parent = {c: prov_code.get(p) for c, p in zip(locs["location"], locs.get("parent", [""] * len(locs)))}
    allowed = set(hub_io.read_round_config(hub).locations)
    target = hub_io.read_target_data(hub)
    target = target[target["location"].isin(allowed)]
    latest = sorted(target["as_of"].unique())[-1]
    cut = cutoff_week(latest)
    t = target[target["as_of"] == latest]
    obs: dict[str, dict[str, float]] = {}
    for loc, w, v in zip(t["location"], t["target_end_date"], t["observation"]):
        obs.setdefault(loc, {})[w] = float(v)

    metadata = hub_io.read_model_metadata(hub)
    flagged = [m for m, meta in metadata.items() if meta.get("ensemble_of_hub_models")]
    hub_ens = config.ENSEMBLE_MODEL_ID or (flagged[0] if len(flagged) == 1 else None)
    never_pool = set(flagged) | set(config.ENSEMBLE_EXCLUDE) | ({hub_ens} if hub_ens else set())
    designated = {m for m, meta in metadata.items() if meta.get("designated_model", True)}

    # (round -> model -> location -> (matrix, weeks)), only rounds with a scorable week
    mats: dict[str, dict[str, dict[str, tuple]]] = {}
    for mid, ref, path in hub_io.list_model_output_files(hub):
        if mid not in designated and mid != BASELINE_ID:
            continue
        df =hub_io.read_sample_submission(path)
        if df is None:
            continue
        df = df[df["location"].isin(allowed) & (df["target_end_date"] <= cut)]
        if df.empty:
            continue
        for loc, g in df.groupby("location"):
            mat, weeks = samples_matrix(g)
            mat = _complete_rows(mat)
            if mat.shape[0]:
                mats.setdefault(ref, {}).setdefault(mid, {})[loc] = (mat, weeks)
    if not mats:
        return None

    # the dashboard ensemble: pooled trajectories (rows labelled by member) where enough members gave the location
    ens_id = config.DASHBOARD_ENSEMBLE_ID
    pooled: dict[str, dict[str, tuple]] = {}
    for ref, by_model in mats.items():
        members_all = [m for m in sorted(by_model) if m not in never_pool and m != BASELINE_ID]
        by_loc: dict[str, dict] = {}
        for m in members_all:
            for loc, mw in by_model[m].items():
                by_loc.setdefault(loc, {})[m] = mw
        for loc, members in by_loc.items():
            if len(members) >= config.ENSEMBLE_MIN_MODELS:
                pooled.setdefault(ref, {})[loc] = stack_members(members)

    samples = Writer(work / "samples.csv.gz", ["model", "round", "location", "level", "target_end_date",
                                              "horizon", "sample_id", "predicted", "observed"])
    joint = Writer(work / "joint.csv.gz", ["model", "round", "location", "level", "target_end_date",
                                          "sample_id", "predicted", "observed"])
    binary = Writer(work / "binary.csv.gz", ["model", "round", "location", "level", "target_end_date",
                                            "horizon", "predicted", "observed"])
    trend = Writer(work / "trend.csv.gz", ["model", "round", "location", "level", "horizon",
                                          "predicted_label", "predicted", "observed"])
    models_scored: set[str] = set()

    for ref in sorted(mats):
        # every forecast of the round as (model, location) -> (matrix, presence, weeks, row ids)
        fc: dict[tuple[str, str], tuple] = {}
        for mid, by_loc in mats[ref].items():
            for loc, (mat, weeks) in by_loc.items():
                fc[(mid, loc)] = (mat, np.ones(mat.shape, dtype=bool), weeks,
                                  np.array([f"{i}" for i in range(mat.shape[0])], dtype=object))
        for loc, (mat, pres, weeks, row_model) in pooled.get(ref, {}).items():
            ids = np.array([f"{m}#{i}" for i, m in enumerate(row_model)], dtype=object)
            fc[(ens_id, loc)] = (mat, pres, weeks, ids)

        # the energy score's week set per location: the scorable weeks every forecast of it covers
        joint_weeks: dict[str, list[str]] = {}
        for (mid, loc), (mat, pres, weeks, _) in fc.items():
            if mid == ens_id:
                continue
            ws = set(weeks) if loc not in joint_weeks else set(joint_weeks[loc]) & set(weeks)
            joint_weeks[loc] = sorted(ws)

        for (mid, loc), (mat, pres, weeks, ids) in sorted(fc.items()):
            lv = level.get(loc)
            o = obs.get(loc, {})
            if lv not in LEVELS:
                continue
            models_scored.add(mid)
            for j, w in enumerate(weeks):
                if w not in o:
                    continue
                rows = pres[:, j]
                h = horizon(w, ref)
                for sid, v in zip(ids[rows], mat[rows, j]):
                    samples.row(mid, ref, loc, lv, w, h, sid, v, o[w])
                binary.row(mid, ref, loc, lv, w, h, float(np.mean(mat[rows, j] >= 1)), int(o[w] >= 1))
            jw = [w for w in joint_weeks.get(loc, []) if w in o]
            if len(jw) >= 2:
                cols = [weeks.index(w) for w in jw]
                rows = pres[:, cols].all(axis=1)
                if rows.any():
                    for sid, r in zip(ids[rows], mat[rows][:, cols]):
                        for w, v in zip(jw, r):
                            joint.row(mid, ref, loc, lv, w, sid, v, o[w])
            pairs = _trend_pairs(mat, pres, weeks, ref, config.HORIZONS)
            for hs, vb in (pairs or {}).items():
                h = int(hs)
                if vb is None or iso(d(ref) + timedelta(days=7 * h)) > cut:
                    continue
                ob = observed_trend(o, ref, h)
                if ob is None:
                    continue
                p_dec, p_inc = _trend_pct(*vb, config.TREND_THRESHOLD)
                for lab, p in zip(TREND_LABELS, (p_dec, max(0.0, 1.0 - p_dec - p_inc), p_inc)):
                    trend.row(mid, ref, loc, lv, h, lab, p, ob)

    for w in (samples, joint, binary, trend):
        w.close()
    print(f"eval inputs: {samples.n} sample rows, {joint.n} joint rows, {binary.n} binary, {trend.n} trend "
          f"rows; rounds {sorted(mats)}; cutoff {cut}")

    def model_meta(m: str) -> dict:
        if m == ens_id:
            return {"name": "Dashboard ensemble", "kind": "ensemble"}
        meta = metadata.get(m, {})
        return {"name": meta.get("model_name") or m, "kind": "baseline" if m == BASELINE_ID else
                "hub ensemble" if m == hub_ens else "model"}

    return {
        "as_of": latest, "last_closed_week": last_complete_week(latest), "cutoff": cut,
        "lag_weeks": SCORE_LAG_WEEKS, "rounds": sorted(mats), "baseline": BASELINE_ID, "ensemble": ens_id,
        "models": {m: model_meta(m) for m in sorted(models_scored)},
        "locations": {l: {"name": names.get(l, l), "level": level.get(l),
                          **({"parent": parent[l]} if level.get(l) == "health zone" and parent.get(l) else {})}
                      for l in sorted(allowed)
                      if level.get(l) in LEVELS},
        "trend_threshold": config.TREND_THRESHOLD, "levels": list(LEVELS),
    }


def drop_old_format(scores: Path) -> None:
    """Remove a data/eval written in an older layout, which the current page cannot read (it then shows
    that the scores are being rebuilt)."""
    try:
        fmt = json.loads(scores.read_text()).get("meta", {}).get("format")
    except (OSError, ValueError):
        return
    if fmt != EVAL_FORMAT:
        shutil.rmtree(scores.parent, ignore_errors=True)
        print(f"evaluation: removed {scores.parent} (format {fmt}, page expects {EVAL_FORMAT})")


def main() -> int:
    hub = config.hub_dir()
    out = config.DATA_DIR / "eval" / "scores.json"
    work = Path(os.environ.get("EVAL_WORK") or tempfile.mkdtemp(prefix="bdbv-eval-"))
    work.mkdir(parents=True, exist_ok=True)
    meta = export(hub, work)
    if meta is None:
        print("evaluation: no scorable week yet; scores.json not written")
        return 0
    info = hub_io.describe(hub)
    meta["hub"] = {"repo": config.HUB_REPO, "commit": info.commit}
    meta["format"] = EVAL_FORMAT
    meta["generated_at"] = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    (work / "meta.json").write_text(json.dumps(meta))
    tmp_out = work / "eval"
    shutil.rmtree(tmp_out, ignore_errors=True)
    r = subprocess.run(["Rscript", str(Path(__file__).with_name("evaluate.R")), str(work), str(tmp_out)])
    if r.returncode != 0 or not (tmp_out / "scores.json").exists():
        print("evaluation: R scoring failed; previous scores kept")
        drop_old_format(out)
        return 1
    # swap the whole folder in (the page reads scores.json and the per-endpoint files together)
    out_dir = out.parent
    old = out_dir.with_name("eval.old")
    shutil.rmtree(old, ignore_errors=True)
    if out_dir.exists():
        out_dir.rename(old)
    shutil.move(str(tmp_out), out_dir)
    shutil.rmtree(old, ignore_errors=True)
    size = sum(f.stat().st_size for f in out_dir.rglob("*.json"))
    print(f"wrote {out_dir} ({size // 1024} KB in {len(list(out_dir.rglob('*.json')))} files)")
    if not os.environ.get("EVAL_WORK"):
        shutil.rmtree(work, ignore_errors=True)
    return 0


if __name__ == "__main__":
    sys.exit(main())
