"""Build data/ from a hub checkout."""
from __future__ import annotations

import argparse
import csv
import json
import re
import shutil
import sys
import unicodedata
from datetime import datetime, timedelta, timezone
from pathlib import Path

import numpy as np
import pandas as pd

import config
import hub_io
from summarize import d, iso, last_complete_week, pool_members, rt_ensemble, rt_quantile_functions, rt_summarize, samples_matrix, select_as_of, \
    summarize_location, validate_submission


NATIONAL = "CD"   # the hub's national location code


def write_json(path: Path, obj) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(obj, separators=(",", ":"), ensure_ascii=False, allow_nan=False))


def saturdays(first: str, last: str) -> list[str]:
    out, cur = [], d(first)
    while cur <= d(last):
        out.append(iso(cur))
        cur += timedelta(days=7)
    return out


def norm(s: str) -> str:
    s = unicodedata.normalize("NFKD", str(s or "")).encode("ascii", "ignore").decode()
    s = s.lower().replace("-", " ").replace("'", " ").replace("’", " ")
    s = re.sub(r"[^a-z0-9 ]+", " ", s)
    return re.sub(r"\s+", " ", s).strip()


# ---------------------------------------------------------------- locations
def location_table(locs: pd.DataFrame) -> list[dict]:
    """[{code, name, type, parent}] with `parent` as a code (country -> None)."""
    prov = locs[locs["location_type"] == "province"]
    name2code = dict(zip(prov["location_name"], prov["location"]))
    out = []
    for _, r in locs.iterrows():
        t = r["location_type"]
        parent = None if t == "country" else (NATIONAL if t == "province" else name2code.get(r["parent"], r["parent"]))
        out.append({"code": r["location"], "name": r["location_name"], "type": t, "parent": parent})
    return out


# ---------------------------------------------------------------- observed
def build_observed(target: pd.DataFrame, out_dir: Path) -> dict:
    versions = sorted(target["as_of"].unique())
    all_weeks = sorted(target["target_end_date"].unique())
    weeks = saturdays(all_weeks[0], all_weeks[-1])
    for v in versions:
        t = target[target["as_of"] == v]
        by_loc = {}
        for loc, g in t.groupby("location"):
            m = dict(zip(g["target_end_date"], g["observation"]))
            by_loc[loc] = [float(m.get(w, 0)) for w in weeks]
        write_json(out_dir / "observed" / f"{v}.json", {
            "as_of": v, "weeks": weeks, "last_complete_week": last_complete_week(v),
            "by_location": by_loc})
    return {"versions": versions, "weeks": weeks}


# ---------------------------------------------------------------- geo
def load_aliases() -> dict[tuple[str, str], tuple[str, str]]:
    """Boundary-file (norm name, norm province) -> hub (name, parent name), from data/geo/hz-aliases.csv."""
    path = config.GEO_SRC / "hz-aliases.csv"
    out = {}
    if path.exists():
        with path.open() as fh:
            for r in csv.DictReader(fh):
                if r.get("src_name"):
                    out[(norm(r["src_name"]), norm(r.get("src_province", "")))] = (r["hub_name"], r["hub_parent"])
    return out


def match_zones(features: list[dict], locs: pd.DataFrame, dhis2: dict[str, str]) -> tuple[set, list]:
    """Stamp hub codes on health-zone polygons in place; returns (hub codes used, unmatched polygons).

    A polygon carries its boundary-file name, province and DHIS2 id, either raw from the GRID3 shapefile
    (Nom, PROVINCE, ZSCode) or as src_name / src_province / dhis2 from an earlier stamp (kept unchanged, so
    stamping is idempotent). Matching, first hit wins: DHIS2 id via the hub's code mapping; then the
    alias table (name + province); then normalised name within province; then a hub zone name that is
    unique across provinces. Each hub zone is given to one polygon only.
    """
    prov = locs[locs["location_type"] == "province"]
    name2code = dict(zip(prov["location_name"], prov["location"]))
    hz = locs[locs["location_type"] == "health zone"]
    rows = {r["location"]: (r["location"], r["location_name"], name2code.get(r["parent"], r["parent"]))
            for _, r in hz.iterrows()}
    by_np = {(norm(r["location_name"]), norm(r["parent"])): rows[r["location"]] for _, r in hz.iterrows()}
    by_name: dict[str, list] = {}
    for k, v in by_np.items():
        by_name.setdefault(k[0], []).append(v)
    aliases = load_aliases()
    used, unmatched = set(), []
    for f in features:
        p = f["properties"]
        sn, sp = p.get("src_name") or p.get("Nom"), p.get("src_province") or p.get("PROVINCE")
        code = p.get("dhis2") or p.get("ZSCode")
        nn, np_ = norm(sn), norm(sp)
        cands = [rows.get(dhis2.get(code or ""))]
        a = aliases.get((nn, np_))
        if a:
            cands.append(by_np.get((norm(a[0]), norm(a[1]))))
        cands.append(by_np.get((nn, np_)))
        same = by_name.get(nn, [])
        if len(same) == 1:
            cands.append(same[0])
        hit = next((c for c in cands if c and c[0] not in used), None)
        if hit:
            used.add(hit[0])
            f["properties"] = {"location": hit[0], "name": hit[1], "parent": hit[2], "src_name": sn,
                               "src_province": sp, "dhis2": code, "matched": True}
        else:
            unmatched.append((sn, sp))
            f["properties"] = {"location": None, "name": sn, "parent": None, "src_name": sn,
                               "src_province": sp, "dhis2": code, "matched": False}
    return used, unmatched


def stamp_geo_codes(locs: pd.DataFrame, out_dir: Path, dhis2: dict[str, str]) -> None:
    """Attach hub location codes to the committed boundary files.

    Provinces (dissolved from the zones by pipeline/geo.py) already carry their hub code. Health zones:
    see match_zones.
    """
    geo = out_dir / "geo"
    prov = locs[locs["location_type"] == "province"]
    name2code = dict(zip(prov["location_name"], prov["location"]))
    pfile = geo / "provinces.json"
    if pfile.exists():
        gj = json.loads(pfile.read_text())
        for f in gj["features"]:
            p = f["properties"]
            code = p.get("location") or ""
            if code and not code.startswith("CD-"):
                code = f"CD-{code}"
            if code not in set(prov["location"]):
                code = name2code.get(p.get("name"), code)
            p["location"] = code
        write_json(pfile, gj)

    zfile = geo / "health-zones.json"
    if zfile.exists():
        gj = json.loads(zfile.read_text())
        hz = locs[locs["location_type"] == "health zone"]
        used, unmatched = match_zones(gj["features"], locs, dhis2)
        write_json(zfile, gj)
        missing = sorted(set(hz["location"]) - used)
        print(f"health-zone boundaries: {len(gj['features']) - len(unmatched)}/{len(gj['features'])} polygons "
              f"carry a hub code; {len(missing)} hub zones without a polygon: "
              f"{[(m, hz.set_index('location').loc[m, 'location_name']) for m in missing][:12]}")
        if unmatched:
            print(f"  polygons without a hub zone (add rows to data/geo/hz-aliases.csv): {unmatched[:12]}")


# ---------------------------------------------------------------- ensemble
def resolve_ensemble(source: str, hub_ensemble_id: str | None, submitted_ids,
                     warn=print) -> tuple[str | None, str | None]:
    """Which ensemble a round shows: ('hub', id), ('dashboard', DASHBOARD_ENSEMBLE_ID) or (None, None)."""
    hub_has = bool(hub_ensemble_id) and hub_ensemble_id in set(submitted_ids)
    if hub_ensemble_id and not hub_has and source != "dashboard":
        warn(f"WARN hub ensemble {hub_ensemble_id} has no submission for this round")
    if source == "hub":
        return ("hub", hub_ensemble_id) if hub_has else (None, None)
    if source == "dashboard" or not hub_has:
        return "dashboard", config.DASHBOARD_ENSEMBLE_ID
    return "hub", hub_ensemble_id


def pool_round(mats: dict[str, dict[str, tuple]], reference_date: str, observed_by_loc: dict,
               exclude=(), min_models: int = config.ENSEMBLE_MIN_MODELS, warn=print) -> dict:
    """Dashboard ensemble for one round.

    mats: model_id -> location -> (matrix, weeks) for every submission in the round; models in `exclude`
    (hub ensembles, ENSEMBLE_EXCLUDE) are never pooled. Returns {"locations": {loc: summary},
    "members": [ids]} with an entry for every location at least `min_models` members submitted.
    """
    members_all = sorted(m for m in mats if m not in set(exclude))
    by_loc: dict[str, dict[str, tuple]] = {}
    for mid in members_all:
        for loc, mw in mats[mid].items():
            by_loc.setdefault(loc, {})[mid] = mw
    locs_out = {}
    for loc in sorted(by_loc):
        members = by_loc[loc]
        if len(members) < min_models:
            continue
        counts = {m: int(np.sum(~np.isnan(mw[0]).any(axis=1))) for m, mw in members.items()}
        if len(set(counts.values())) > 1:
            warn(f"WARN {loc}: unequal sample counts {counts}; pool weights are proportional to samples")
        locs_out[loc] = pool_members(members, reference_date, observed_by_loc.get(loc, {}))
    return {"locations": locs_out, "members": members_all}


def attach_rt(models_out: dict, rt_by_model: dict[str, dict]) -> bool:
    """Put each model's R_t summary (summarize.rt_summary) under models_out[mid]["rt"]. A model that sent
    R_t only (no case samples this round) is added with no case locations, so it is listed and can be
    ticked for the Rt tab. Returns whether any model in the round has R_t."""
    any_rt = False
    for mid, rt in sorted(rt_by_model.items()):
        if rt:
            models_out.setdefault(mid, {"locations": {}})["rt"] = rt
            any_rt = True
    return any_rt


def attach_rt_ensemble(models_out: dict, rt_qf: dict[str, dict], never_pool=(), source: str = "auto",
                       hub_ensemble_id: str | None = None,
                       min_models: int = config.ENSEMBLE_MIN_MODELS) -> tuple[str | None, str | None]:
    """R_t ensemble for one round. rt_qf: model_id -> rt_quantile_functions output. A hub ensemble that sent
    R_t is used as in resolve_ensemble; otherwise the dashboard averages the quantiles of the other R_t models
    (summarize.rt_ensemble) and puts the result under models_out[DASHBOARD_ENSEMBLE_ID]["rt"], with the
    pooled ids in ["rt_members"] beside it (an entry with no case output gets `locations: {}`).
    Returns (id, source), or (None, None) when no location and week reaches `min_models`."""
    submitters = [m for m, qf in rt_qf.items() if qf]
    src, eid = resolve_ensemble(source, hub_ensemble_id, submitters, warn=lambda m: None)
    if src != "dashboard":
        return (src, eid) if eid else (None, None)
    members = sorted(m for m in submitters if m not in set(never_pool))
    ens = rt_ensemble({m: rt_qf[m] for m in members}, min_models)
    if not ens:
        return None, None
    entry = models_out.setdefault(eid, {"locations": {}})
    entry["rt"] = ens
    entry["rt_members"] = members
    return src, eid


def default_metadata(mid: str) -> dict:
    """Metadata for a model without a hub metadata file."""
    return {"model_id": mid, "team_name": mid.split("-")[0], "team_abbr": mid.split("-")[0],
            "model_name": mid, "model_abbr": mid, "methods": "", "data_inputs": "",
            "website_url": "", "repo_url": "", "license": "",
            "ensemble_of_hub_models": False, "designated_model": True}


def dashboard_ensemble_metadata() -> dict:
    return {"model_id": config.DASHBOARD_ENSEMBLE_ID, "team_name": "BDBV Modeling Hub", "team_abbr": "BDBV",
            "model_name": "BDBV dashboard ensemble", "model_abbr": "dashboard-ensemble",
            "methods": "", "data_inputs": "", "website_url": "", "repo_url": "", "license": "",
            "ensemble_of_hub_models": True, "computed_by": "dashboard", "ensemble_method": "linear_pool",
            "rt_ensemble_method": "quantile_mean",
            "min_models": config.ENSEMBLE_MIN_MODELS}


# ---------------------------------------------------------------- main
def main(rebuild_rounds: set[str] | None = None) -> int:
    hub = config.hub_dir()
    info = hub_io.describe(hub)
    print(f"hub: {hub} ({info.branch} @ {info.commit})")
    rc = hub_io.read_round_config(hub)
    locs = hub_io.read_locations(hub)
    loc_table = location_table(locs)
    allowed = set(rc.locations)
    metadata = hub_io.read_model_metadata(hub)

    out_dir = config.DATA_DIR
    rounds_out = []
    if rebuild_rounds is None:
        if out_dir != config.GEO_SRC.parent.resolve():
            out_dir.mkdir(parents=True, exist_ok=True)
            shutil.copytree(config.GEO_SRC, out_dir / "geo", dirs_exist_ok=True)
        for sub in ("observed", "rounds", "trend"):
            if (out_dir / sub).exists():
                shutil.rmtree(out_dir / sub)
        target = hub_io.read_target_data(hub)
        versions = build_observed(target[target["location"].isin(allowed)], out_dir)["versions"]
        stamp_geo_codes(locs, out_dir, hub_io.read_hz_dhis2(hub))
    else:
        previous = json.loads((out_dir / "manifest.json").read_text())
        versions = previous["as_of_versions"]
        rounds_out = [r for r in previous["rounds"] if r["reference_date"] not in rebuild_rounds]
        for ref in rebuild_rounds:
            for sub in ("rounds", "trend"):
                (out_dir / sub / f"{ref}.json").unlink(missing_ok=True)

    # ---- collect submissions: {(model_id, reference_date): DataFrame}
    subs: dict[tuple[str, str], pd.DataFrame] = {}
    real_files = hub_io.drop_non_designated(hub_io.list_model_output_files(hub), metadata)
    n_real = 0
    rt_subs: dict[tuple[str, str], dict] = {}
    rt_qf: dict[tuple[str, str], dict] = {}
    for model_id, ref, path in real_files:
        if rebuild_rounds is not None and ref not in rebuild_rounds:
            continue
        raw = hub_io.read_submission_file(path)
        rt = hub_io.read_rt_submission(path, warn=lambda m: print(f"NOTE {m}"), raw=raw)
        if rt is not None:
            qf = rt_quantile_functions(rt, allowed, name=path.name)
            if qf:
                rt_qf[(model_id, ref)] = qf
                rt_subs[(model_id, ref)] = rt_summarize(qf)
        df = hub_io.read_sample_submission(path, warn=lambda m: print(f"NOTE {m}"), raw=raw)
        if df is None:
            continue
        n_real += 1
        problems = validate_submission(df, ref, model_id, allowed)
        if problems:
            print(f"WARN {path.name}: {'; '.join(problems[:5])}")
        subs[(model_id, ref)] = df
    print(f"real round-2 submissions: {n_real}; with R_t: {len(rt_subs)}")

    # ---- hub ensemble id (used directly with ENSEMBLE_SOURCE=hub, or by auto when it submitted)
    flagged = [m for m, meta in metadata.items() if meta.get("ensemble_of_hub_models")]
    hub_ensemble_id = config.ENSEMBLE_MODEL_ID or (flagged[0] if len(flagged) == 1 else None)
    if len(flagged) > 1 and not config.ENSEMBLE_MODEL_ID:
        print(f"WARN several models flagged as ensembles {flagged}; set ENSEMBLE_MODEL_ID")
    never_pool = set(flagged) | set(config.ENSEMBLE_EXCLUDE) | ({hub_ensemble_id} if hub_ensemble_id else set())
    print(f"ENSEMBLE_SOURCE={config.ENSEMBLE_SOURCE}; hub ensemble: {hub_ensemble_id or 'none'}")

    # ---- per round summaries
    by_round: dict[str, dict[str, pd.DataFrame]] = {}
    for (mid, ref), df in subs.items():
        by_round.setdefault(ref, {})[mid] = df
    obs_cache: dict[str, dict] = {}
    for ref in sorted(set(by_round) | {r for _, r in rt_subs}):
        as_of, fallback = select_as_of(ref, versions)
        if as_of not in obs_cache:
            obs_cache[as_of] = json.loads((out_dir / "observed" / f"{as_of}.json").read_text())
        ov = obs_cache[as_of]
        obs_weeks = ov["weeks"]
        models_out = {}
        week_union: set[str] = set(obs_weeks)
        n_loc_type = {"country": 0, "province": 0, "health zone": 0}
        type_of = {l["code"]: l["type"] for l in loc_table}
        observed_by_loc = {loc: dict(zip(obs_weeks, vals)) for loc, vals in ov["by_location"].items()}
        mats: dict[str, dict[str, tuple]] = {}
        for mid, df in sorted(by_round.get(ref, {}).items()):
            locs_out = {}
            for loc, g in df.groupby("location"):
                mat, weeks = samples_matrix(g)
                mats.setdefault(mid, {})[loc] = (mat, weeks)
                locs_out[loc] = summarize_location(mat, weeks, ref, observed_by_loc.get(loc, {}))
                week_union.update(weeks)
                n_loc_type[type_of.get(loc, "province")] += 1
            models_out[mid] = {"locations": locs_out}
        ens_source, ens_id = resolve_ensemble(config.ENSEMBLE_SOURCE, hub_ensemble_id, models_out)
        if ens_source == "dashboard":
            pooled = pool_round(mats, ref, observed_by_loc, exclude=never_pool)
            if pooled["locations"]:
                models_out[ens_id] = pooled
                metadata[ens_id] = dashboard_ensemble_metadata()
                n_loc_type["ensemble"] = len(pooled["locations"])
            else:
                print(f"WARN round {ref}: no location with >= {config.ENSEMBLE_MIN_MODELS} models; no ensemble")
                ens_source, ens_id = None, None
        has_rt = attach_rt(models_out, {mid: rt for (mid, r), rt in rt_subs.items() if r == ref})
        rt_src, rt_ens_id = attach_rt_ensemble(models_out, {mid: qf for (mid, r), qf in rt_qf.items() if r == ref},
                                               never_pool, config.ENSEMBLE_SOURCE, hub_ensemble_id)
        if rt_src == "dashboard":
            metadata[rt_ens_id] = dashboard_ensemble_metadata()
        if has_rt:
            print(f"round {ref}: R_t ensemble: {rt_src or 'none'}"
                  + (f" ({len(models_out[rt_ens_id].get('rt', {}))} locations)" if rt_ens_id else ""))
        # R_t dates join the week list, so a round with R_t but no case output still spans its R_t weeks
        week_union.update(w for m in models_out.values() for r in m.get("rt", {}).values() for w in r["dates"])
        for mid in models_out:
            metadata.setdefault(mid, default_metadata(mid))
        weeks_all = saturdays(min(week_union), max(week_union))
        # the trend presets go to their own file, fetched only when the viewer picks a non-default threshold
        grids = {mid: {loc: s.pop("trend_grid", None) for loc, s in m["locations"].items()} for mid, m in models_out.items()}
        write_json(out_dir / "trend" / f"{ref}.json", {
            "pct": [round(x * 100) for x in config.TREND_PCT], "cases": config.TREND_CASES,
            "models": {mid: {loc: g for loc, g in gs.items() if g} for mid, gs in grids.items()}})
        write_json(out_dir / "rounds" / f"{ref}.json", {
            "reference_date": ref, "as_of": as_of, "as_of_fallback": fallback,
            "weeks": weeks_all, "horizons": config.HORIZONS, "quantile_levels": config.QUANTILE_LEVELS,
            "models": models_out})
        rounds_out.append({"reference_date": ref, "as_of": as_of, "as_of_fallback": fallback,
                           "models": sorted(models_out), "n_models": len(models_out),
                           "ensemble_model_id": ens_id, "ensemble_source": ens_source, "trend_grid": True, "rt": has_rt,
                           "rt_ensemble_model_id": rt_ens_id, "rt_ensemble_source": rt_src,
                           "n_zone_models": sum(1 for m in models_out.values()
                                                if any(type_of.get(l) == "health zone" for l in m["locations"]))})
        size_kb = (out_dir / "rounds" / f"{ref}.json").stat().st_size // 1024
        print(f"round {ref}: {len(models_out)} models, data as of {as_of}{' (fallback)' if fallback else ''}; "
              f"ensemble: {ens_source or 'none'}; model x location summaries: {n_loc_type}; {size_kb} KB")

    used = {m for r in rounds_out for m in r["models"]}
    if any(r.get(key) == "dashboard" for r in rounds_out for key in ("ensemble_source", "rt_ensemble_source")):
        metadata[config.DASHBOARD_ENSEMBLE_ID] = dashboard_ensemble_metadata()
    write_json(out_dir / "models.json", {m: metadata.get(m) or default_metadata(m) for m in sorted(used)})

    # location table with cumulative cases in the latest data version; provinces and zones sorted by cases
    latest = versions[-1]
    lv = json.loads((out_dir / "observed" / f"{latest}.json").read_text())
    for l in loc_table:
        l["total"] = float(sum(lv["by_location"].get(l["code"], [0])))
    order = {"country": 0, "province": 1, "health zone": 2}
    loc_table.sort(key=lambda l: (order.get(l["type"], 3), -l["total"], l["name"]))

    rounds_sorted = sorted(rounds_out, key=lambda r: r["reference_date"], reverse=True)
    latest_round = rounds_sorted[0] if rounds_sorted else None
    write_json(out_dir / "manifest.json", {
        "generated_at": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "hub": {"repo": config.HUB_REPO, "branch": info.branch, "commit": info.commit},
        "target": config.TARGET, "horizons": config.HORIZONS, "quantile_levels": config.QUANTILE_LEVELS,
        "locations": loc_table, "national_code": NATIONAL,
        "as_of_versions": versions, "latest_as_of": latest,
        # latest round's choice, kept for compatibility; each rounds[] entry carries its own
        "ensemble_model_id": latest_round["ensemble_model_id"] if latest_round else None,
        "ensemble_source": latest_round["ensemble_source"] if latest_round else None,
        "rounds": rounds_sorted,
        "accepted_reference_dates": rc.reference_dates,
    })
    print(f"wrote {out_dir} — {len(rounds_out)} rounds, {len(used)} models, {len(versions)} data versions, "
          f"{len(loc_table)} locations")
    return 0


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--rebuild-rounds", nargs="+", type=lambda value: iso(d(value)),
                        help="Rebuild these reference dates from a compatible deployed data directory.")
    args = parser.parse_args()
    sys.exit(main(set(args.rebuild_rounds) if args.rebuild_rounds else None))
