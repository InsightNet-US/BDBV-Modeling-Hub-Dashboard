"""Pure functions turning sample trajectories into the compact summaries the dashboard reads."""
from __future__ import annotations

from datetime import date, timedelta

import numpy as np
import pandas as pd

import config


def d(s: str) -> date:
    return date.fromisoformat(s)


def iso(x: date) -> str:
    return x.isoformat()


def select_as_of(reference_date: str, as_of_versions: list[str],
                 lag_days: int = config.AS_OF_LAG_DAYS) -> tuple[str | None, bool]:
    """Latest as_of on or before reference_date - lag_days; else earliest version (fallback=True)."""
    if not as_of_versions:
        return None, True
    cutoff = d(reference_date) - timedelta(days=lag_days)
    ok = sorted(v for v in as_of_versions if d(v) <= cutoff)
    if ok:
        return ok[-1], False
    return sorted(as_of_versions)[0], True


def last_complete_week(as_of: str) -> str:
    """Last Saturday on or before as_of minus... a week ending on/after as_of is still in progress.
    A week is complete only if its Saturday is strictly before the release date."""
    a = d(as_of)
    # Saturday = weekday 5
    back = (a.weekday() - 5) % 7
    sat = a - timedelta(days=back)
    if sat >= a:
        sat -= timedelta(days=7)
    return iso(sat)


def qvals(arr: np.ndarray, levels=config.QUANTILE_LEVELS, nd: int = 1) -> list[float]:
    q = np.quantile(np.asarray(arr, dtype=float), levels)
    return [round(float(v), nd) for v in q]


def samples_matrix(sub: pd.DataFrame) -> tuple[np.ndarray, list[str]]:
    """sub: rows for ONE (model, reference_date, location). Returns (n_samples x n_weeks matrix, weeks)."""
    piv = sub.pivot_table(index="output_type_id", columns="target_end_date", values="value",
                          aggfunc="first")
    piv = piv.sort_index(axis=1)
    weeks = [str(c) for c in piv.columns]
    mat = piv.to_numpy(dtype=float)
    return mat, weeks


def _complete_rows(mat: np.ndarray) -> np.ndarray:
    """Trajectories must cover the same weeks; drop incomplete samples rather than fail."""
    if np.isnan(mat).any():
        mat = mat[~np.isnan(mat).any(axis=1)]
    return mat


def _summaries(mat: np.ndarray, weeks: list[str], reference_date: str, present: np.ndarray,
               obs_fixed_rows: np.ndarray, horizons, observed_fixed: float | None = None) -> dict:
    """Shared core for one model and for a pool of models.

    mat: rows x weeks (aligned to `weeks`, ISO Saturdays); present: boolean rows x weeks, True where the
    row's model submitted that week (all True for a single model); obs_fixed_rows: per-row reported total
    for the closed weeks the row's model did not submit. Every derived quantity (per-week values, nowcast
    cumulative, forecast windows, presence) is computed trajectory by trajectory and summarised afterwards.
    """
    R = d(reference_date)
    widx = {w: i for i, w in enumerate(weeks)}
    n = mat.shape[0]
    # Nowcast weeks have closed (Saturday before the reference date) but are incompletely reported.
    # The reference week itself (horizon 0) has not finished when submissions are made, so it is a
    # forecast horizon like +1..+3 and is never filled from reported data.
    nowcast_weeks = [w for w in weeks if d(w) < R]
    fc_week = {h: iso(R + timedelta(days=7 * h)) for h in horizons}

    def col(i: int) -> np.ndarray:   # a week's values, 0 for rows whose model did not submit it
        return np.where(present[:, i], mat[:, i], 0.0)

    out: dict = {
        "weeks": weeks,
        "q": [qvals(mat[present[:, i], i]) for i in range(len(weeks))],
        # per-week probability of at least one case (drives the map's P(>=1 case) metric)
        "presence_wk": [round(float(np.mean(mat[present[:, i], i] >= 1)), 3) for i in range(len(weeks))],
        "n_samples": int(n),
        "n_nowcast_weeks": len(nowcast_weeks),
        "horizon_sum": {}, "presence": {}, "cum_through_h": {},
    }

    # nowcast cumulative through the last closed week (R - 7): reported counts for unsubmitted
    # closed weeks, trajectory values for submitted ones
    cum_now = np.asarray(obs_fixed_rows, dtype=float).copy()
    for w in nowcast_weeks:
        cum_now += col(widx[w])
    out["cum_nowcast"] = qvals(cum_now)
    out["nowcast_through"] = iso(R - timedelta(days=7))
    if observed_fixed is not None:
        out["observed_fixed"] = observed_fixed

    # Forecast windows run from the reference week (h=0) through R+h; every week in the window must
    # be submitted, and a gap makes that horizon and all longer ones unavailable. In a pool, a row
    # whose model misses a week of the window drops out of that horizon and the longer ones.
    run = np.zeros(n)
    cum_h = cum_now.copy()
    mask = np.ones(n, dtype=bool)
    have_all = True
    for h in sorted(horizons):
        w = fc_week[h]
        if w not in widx:
            have_all = False
        if have_all:
            i = widx[w]
            mask = mask & present[:, i]
            have_all = bool(mask.any())
        if have_all:
            c = col(i)
            run = run + c
            cum_h = cum_h + c
            out["horizon_sum"][str(h)] = qvals(run[mask])
            out["presence"][str(h)] = round(float(np.mean(run[mask] >= 1)), 3)
            out["cum_through_h"][str(h)] = qvals(cum_h[mask])
        else:
            out["horizon_sum"][str(h)] = None
            out["presence"][str(h)] = None
            out["cum_through_h"][str(h)] = None
    return out


def trend_probs(mat: np.ndarray, present: np.ndarray, weeks: list[str], reference_date: str,
                horizons=config.HORIZONS, threshold: float = config.TREND_THRESHOLD) -> dict | None:
    """P(decrease), P(stable), P(increase) at each horizon, trajectory by trajectory.

    Each row's week R+h value is compared with the same row's value for the last closed week R-7 (its
    model's own nowcast of it): increase above (1 + threshold) x baseline, decrease below
    (1 - threshold) x baseline, stable otherwise; a zero baseline is stable at 0 and an increase above.
    A row counts for horizon h only when its model submitted both R-7 and R+h (per-week masking, not the
    cumulative window mask). None when no row has R-7; a horizon without rows is None.
    """
    pairs = _trend_pairs(mat, present, weeks, reference_date, horizons)
    if pairs is None:
        return None
    out: dict = {}
    for h, vb in pairs.items():
        if vb is None:
            out[h] = None
            continue
        p_dec, p_inc = _trend_pct(*vb, threshold)
        out[h] = [round(p_dec, 3), round(1.0 - p_inc - p_dec, 3), round(p_inc, 3)]
    return out


def _trend_pairs(mat: np.ndarray, present: np.ndarray, weeks: list[str], reference_date: str,
                 horizons) -> dict | None:
    """Per horizon (str), the (week R+h values, week R-7 baselines) of the rows that have both, or None
    for a horizon without such rows; None overall when no row has R-7 (see trend_probs)."""
    R = d(reference_date)
    widx = {w: i for i, w in enumerate(weeks)}
    base_w = iso(R - timedelta(days=7))
    if base_w not in widx:
        return None
    ib = widx[base_w]
    has_base = present[:, ib]
    if not has_base.any():
        return None
    b = mat[:, ib]
    out: dict = {}
    for h in sorted(horizons):
        w = iso(R + timedelta(days=7 * h))
        rows = has_base & present[:, widx[w]] if w in widx else None
        out[str(h)] = (mat[rows, widx[w]], b[rows]) if rows is not None and rows.any() else None
    return out


def _trend_pct(v: np.ndarray, b: np.ndarray, threshold: float) -> tuple[float, float]:
    """P(decrease), P(increase) for a +-threshold relative band (zero baseline: stable at 0, up above)."""
    inc = np.where(b > 0, v > (1 + threshold) * b, v > 0)
    dec = np.where(b > 0, v < (1 - threshold) * b, False)
    return float(dec.mean()), float(inc.mean())


def _trend_cases(v: np.ndarray, b: np.ndarray, n: float) -> tuple[float, float]:
    """P(decrease), P(increase) for a +-n cases band."""
    return float(np.mean(v < b - n)), float(np.mean(v > b + n))


def trend_grid(mat: np.ndarray, present: np.ndarray, weeks: list[str], reference_date: str,
               horizons=config.HORIZONS) -> dict | None:
    """trend_probs for every viewer preset (config.TREND_PCT as "p<percent>", config.TREND_CASES as
    "c<n>"): per preset, per horizon in order, [P(decrease), P(increase)] in thousandths (stable is the
    rest) or None. Rounded through trend_probs' 3 decimals so "p10" matches it exactly."""
    pairs = _trend_pairs(mat, present, weeks, reference_date, horizons)
    if pairs is None:
        return None
    ms = lambda p: int(round(round(p, 3) * 1000))
    presets = [(f"p{round(x * 100)}", _trend_pct, x) for x in config.TREND_PCT] \
        + [(f"c{n}", _trend_cases, n) for n in config.TREND_CASES]
    return {key: [None if vb is None else [ms(p) for p in fn(*vb, x)] for vb in pairs.values()]
            for key, fn, x in presets}


def summarize_location(mat: np.ndarray, weeks: list[str], reference_date: str,
                       observed: dict[str, float], horizons=config.HORIZONS) -> dict:
    """Summaries for one model/location.

    mat: samples x weeks (aligned to `weeks`, ISO Saturdays). observed: week -> reported count in the
    round's data version (used to fill weeks <= reference_date the model did not submit).
    """
    mat = _complete_rows(mat)
    R = d(reference_date)
    obs_fixed = sum(v for w, v in observed.items() if d(w) < R and w not in set(weeks))
    present = np.ones(mat.shape, dtype=bool)
    out = _summaries(mat, weeks, reference_date, present, np.full(mat.shape[0], float(obs_fixed)),
                     horizons, observed_fixed=round(float(obs_fixed), 1))
    out["trend"] = trend_probs(mat, present, weeks, reference_date, horizons)
    out["trend_grid"] = trend_grid(mat, present, weeks, reference_date, horizons)
    return out


def stack_members(members: dict[str, tuple[np.ndarray, list[str]]]):
    """Stack several models' trajectories for one location on the union of their weeks (linear pool).

    Returns (matrix, presence, weeks, row_model): rows of every member (incomplete trajectories dropped),
    a value of 0 and presence False where the row's model did not submit the week, and the model id of
    each row. Members are taken in sorted order.
    """
    weeks = sorted({w for _, wk in members.values() for w in wk})
    widx = {w: i for i, w in enumerate(weeks)}
    blocks, pres, ids = [], [], []
    for mid in sorted(members):
        mat, wk = members[mid]
        mat = _complete_rows(np.asarray(mat, dtype=float))
        full = np.zeros((mat.shape[0], len(weeks)))
        p = np.zeros((mat.shape[0], len(weeks)), dtype=bool)
        for j, w in enumerate(wk):
            full[:, widx[w]] = mat[:, j]
            p[:, widx[w]] = True
        blocks.append(full)
        pres.append(p)
        ids += [mid] * mat.shape[0]
    return np.vstack(blocks), np.vstack(pres), weeks, np.array(ids, dtype=object)


def pres_all_models_per_week(pres: np.ndarray, row_model: np.ndarray) -> np.ndarray:
    """Number of members that submitted each week (columns of a stack_members presence matrix)."""
    return np.array([len(set(row_model[pres[:, j]])) for j in range(pres.shape[1])], dtype=int)


def pool_members(members: dict[str, tuple[np.ndarray, list[str]]], reference_date: str,
                 observed: dict[str, float], horizons=config.HORIZONS) -> dict:
    """Linear-pool ensemble of several models for one location (hubEnsemble::linear_pool on samples).

    members: model_id -> (samples x weeks matrix, weeks). Every trajectory of every member is kept
    (equal weight per model when sample counts are equal). Rows are stacked on the union of weeks with a
    per-row presence mask, so per-week values use the models that submitted the week, while cumulative
    and forecast-window quantities are computed per trajectory (reported counts filling the closed weeks
    a row's own model did not submit) and summarised over the pool.
    """
    R = d(reference_date)
    mat_all, pres_all, weeks, row_model = stack_members(members)
    n_models_wk = pres_all_models_per_week(pres_all, row_model)
    fixed = []
    for mid in sorted(members):
        wk = set(members[mid][1])
        obs_fixed = sum(v for w, v in observed.items() if d(w) < R and w not in wk)
        fixed.append(np.full(int(np.sum(row_model == mid)), float(obs_fixed)))
    out = _summaries(mat_all, weeks, reference_date, pres_all, np.concatenate(fixed), horizons)
    out["trend"] = trend_probs(mat_all, pres_all, weeks, reference_date, horizons)
    out["trend_grid"] = trend_grid(mat_all, pres_all, weeks, reference_date, horizons)
    out["n_models"] = len(members)
    out["members"] = sorted(members)
    out["n_models_wk"] = [int(x) for x in n_models_wk]
    return out


def validate_submission(df: pd.DataFrame, reference_date: str, model_id: str,
                        allowed_locations: set[str] | None = None) -> list[str]:
    """Checks from model-output/README.md. Returns a list of problems (empty = valid)."""
    problems: list[str] = []
    if (df["reference_date"] != reference_date).any():
        problems.append("reference_date column does not match the file's reference_date")
    if (df["output_type"] != "sample").any():
        problems.append("output_type must be 'sample'")
    if (df["target"] != config.TARGET).any():
        problems.append(f"target must be '{config.TARGET}'")
    if (df["value"] < 0).any() or df["value"].isna().any():
        problems.append("values must be non-negative numbers")
    R = d(reference_date)
    if "forecast_date" in df.columns:
        for fd in df["forecast_date"].unique():
            try:
                if d(fd) > R:
                    problems.append(f"forecast_date {fd} is after the reference_date")
            except ValueError:
                problems.append(f"forecast_date {fd!r} is not a YYYY-MM-DD date")
        multi = df.groupby("location")["forecast_date"].nunique()
        for loc in multi[multi > 1].index:
            problems.append(f"{loc}: more than one forecast_date")
    for w in df["target_end_date"].unique():
        wd = d(w)
        if wd.weekday() != 5:
            problems.append(f"target_end_date {w} is not a Saturday")
        if wd > R + timedelta(days=21) or wd < d("2026-02-14"):
            problems.append(f"target_end_date {w} outside the allowed range")
    if allowed_locations is not None:
        bad = sorted(set(df["location"]) - allowed_locations)
        if bad:
            problems.append(f"locations not in tasks.json: {bad}")
    for loc, g in df.groupby("location"):
        n = g["output_type_id"].nunique()
        if n != 100:
            problems.append(f"{loc}: {n} samples (need exactly 100)")
        weeks_per_sample = g.groupby("output_type_id")["target_end_date"].apply(
            lambda s: tuple(sorted(s)))
        if weeks_per_sample.nunique() != 1:
            problems.append(f"{loc}: samples do not share the same set of target_end_dates")
        if g.duplicated(["output_type_id", "target_end_date"]).any():
            problems.append(f"{loc}: duplicate (sample, target_end_date) rows")
    return problems


# ---------------------------------------------------------------- effective reproduction number
def rt_quantiles(levels, values, at=config.RT_LEVELS) -> list[float]:
    """Values at the levels `at`, by linear interpolation of the submitted quantile function (exact when
    the level is submitted; clamped to the outermost submitted values beyond them)."""
    return [float(np.interp(a, levels, values)) for a in at]


def rt_p_above(levels, values, x: float = 1.0) -> float:
    """P(R_t > x) from a quantile function: 1 - F(x), F linear between neighbouring levels. Ties at exactly
    x take the midpoint of the tied levels; beyond the submitted tails P is clamped to 1 - max level and
    1 - min level (the front end shows those as ">99%" / "<1%")."""
    lv, vs = np.asarray(levels, float), np.asarray(values, float)
    if x < vs[0]:
        return float(1 - lv[0])
    if x > vs[-1]:
        return float(1 - lv[-1])
    eq = lv[vs == x]
    if eq.size:
        return float(1 - (eq.min() + eq.max()) / 2)
    i = int(np.searchsorted(vs, x))        # vs[i-1] < x < vs[i]
    f = lv[i - 1] + (lv[i] - lv[i - 1]) * (x - vs[i - 1]) / (vs[i] - vs[i - 1])
    return float(1 - f)


def rt_quantile_functions(df: pd.DataFrame, allowed_locations: set[str] | None = None, warn=print,
                          name: str = "") -> dict:
    """{location: {target end date: (levels, values)}} from one file's `wk R_t` quantile rows
    (hub_io.read_rt_submission), sorted by level. Bad rows are dropped with a WARN, so the output never holds
    NaN; values that decrease with the level are sorted."""
    df = df.copy()
    bad = df["value"].isna() | (df["value"] < 0) | df["level"].isna() | (df["level"] <= 0) | (df["level"] >= 1)
    if bad.any():
        warn(f"WARN {name}: {int(bad.sum())} R_t row(s) with a missing or invalid value/level dropped")
        df = df[~bad]
    if allowed_locations is not None:
        out_loc = ~df["location"].isin(allowed_locations)
        if out_loc.any():
            warn(f"WARN {name}: R_t locations not in tasks.json dropped: {sorted(df.loc[out_loc, 'location'].unique())}")
            df = df[~out_loc]
    dup = df.duplicated(["location", "target_end_date", "level"])
    if dup.any():
        warn(f"WARN {name}: {int(dup.sum())} duplicate R_t (location, date, level) row(s); kept the first")
        df = df[~dup]
    out: dict = {}
    for loc, g in df.groupby("location"):
        for w, gw in g.groupby("target_end_date"):
            gw = gw.sort_values("level")
            lv, vs = gw["level"].to_numpy(float), gw["value"].to_numpy(float)
            if np.any(np.diff(vs) < 0):
                warn(f"WARN {name}: {loc} {w}: R_t quantiles not increasing; sorted")
                vs = np.sort(vs)
            out.setdefault(loc, {})[w] = (lv, vs)
    return out


def rt_summarize(qf: dict) -> dict:
    """{location: {"dates": [target end dates], "q": [[RT_LEVELS values] per date], "p_gt1": [...]}} from
    quantile functions (rt_quantile_functions)."""
    out: dict = {}
    for loc in sorted(qf):
        dates = sorted(qf[loc])
        out[loc] = {"dates": dates,
                    "q": [[round(v, 3) for v in rt_quantiles(*qf[loc][w])] for w in dates],
                    "p_gt1": [round(rt_p_above(*qf[loc][w]), 3) for w in dates]}
    return out


def rt_summary(df: pd.DataFrame, allowed_locations: set[str] | None = None, warn=print,
               name: str = "") -> dict:
    """rt_summarize(rt_quantile_functions(...)): one file's R_t summary per location."""
    return rt_summarize(rt_quantile_functions(df, allowed_locations, warn, name))


def rt_ensemble(qfs: dict[str, dict], min_models: int = config.ENSEMBLE_MIN_MODELS) -> dict:
    """Quantile-average R_t ensemble: qfs is model_id -> rt_quantile_functions output. For every (location,
    date) at least `min_models` models gave, the members' values are averaged level by level on the levels
    all of them share (no member is extrapolated), and the averaged quantile function is summarised as in
    rt_summarize (so P(R_t > 1) comes from the averaged quantiles). Returns {location: {"dates", "q", "p_gt1",
    "n"}} with n = members per date; locations and dates below the minimum are left out."""
    by: dict[str, dict[str, list]] = {}
    for mid in sorted(qfs):
        for loc, ws in qfs[mid].items():
            for w, f in ws.items():
                by.setdefault(loc, {}).setdefault(w, []).append(f)
    ens_qf, counts = {}, {}
    for loc, ws in by.items():
        for w, fs in ws.items():
            if len(fs) < min_models:
                continue
            shared = sorted(set.intersection(*(set(lv.tolist()) for lv, _ in fs)))
            if len(shared) < 2:
                continue
            vals = np.mean([[vs[np.searchsorted(lv, l)] for l in shared] for lv, vs in fs], axis=0)
            ens_qf.setdefault(loc, {})[w] = (np.asarray(shared, float), np.sort(vals))
            counts.setdefault(loc, {})[w] = len(fs)
    out = rt_summarize(ens_qf)
    for loc, e in out.items():
        e["n"] = [counts[loc][w] for w in e["dates"]]
    return out
