# Score the cases forecasts exported by pipeline/evaluate.py with scoringutils (>= 2.1.0).
# usage: Rscript pipeline/evaluate.R <work dir> <output dir>
# Output: <output dir>/scores.json (meta, and per endpoint its metrics and the subsets, levels and horizons
# scored) and <output dir>/<endpoint>/<subset>.json (per level: by_horizon rows for the chart, and per
# horizon the summary and by-location tables), so the page loads only what it shows.
# Inputs in <work dir>: meta.json, samples.csv.gz, joint.csv.gz, binary.csv.gz, trend.csv.gz.
# Geographic levels are never pooled: every summary is made within one level (country, province,
# health zone). Summaries are made over all scored rounds ("all") and per round.
suppressPackageStartupMessages({
  library(scoringutils)
  library(data.table)
  library(jsonlite)
})
stopifnot(packageVersion("scoringutils") >= "2.1.0")

args <- commandArgs(trailingOnly = TRUE)
work <- args[1]
out_dir <- args[2]
meta <- fromJSON(file.path(work, "meta.json"), simplifyVector = FALSE)
baseline <- meta$baseline
P_FLOOR <- 0.005   # probabilities clamped to [P_FLOOR, 1 - P_FLOOR] for the log scores
# the hub's 23 quantile levels
QL <- c(0.01, 0.025, seq(0.05, 0.95, by = 0.05), 0.975, 0.99)

rd <- function(name) fread(cmd = paste("gzip -dc", shQuote(file.path(work, name))), colClasses = list(character = c("round", "location")))

# ---------------------------------------------------------------- scoring
score_incidence <- function() {
  s <- rd("samples.csv.gz")
  if (!nrow(s)) return(NULL)
  s[, target_end_date := as.character(target_end_date)]
  fs <- as_forecast_sample(s, forecast_unit = c("model", "round", "location", "level", "target_end_date", "horizon"))
  fq <- as_forecast_quantile(fs, probs = QL)
  rm(s, fs); invisible(gc())
  m <- get_metrics(fq)
  m <- m[c("wis", "overprediction", "underprediction", "dispersion", "bias", "interval_coverage_50", "ae_median")]
  m$interval_coverage_95 <- function(observed, predicted, quantile_level) {
    interval_coverage(observed, predicted, quantile_level, interval_range = 95)
  }
  sc <- as.data.table(score(fq, metrics = m))
  # interval coverage at every central interval the quantiles give (0, 10, ..., 90, 95, 98%), for the
  # coverage plot: per model, level and horizon, over all scored rounds and per round
  keep <- c("model", "level", "horizon", "interval_range", "interval_coverage")
  cov_all <- as.data.table(get_coverage(fq, by = c("model", "level", "horizon")))[, ..keep]
  cov_rd <- as.data.table(get_coverage(fq, by = c("model", "round", "level", "horizon")))[, c("round", keep), with = FALSE]
  attr(sc, "coverage") <- list(all = cov_all, by_round = cov_rd)
  sc
}

# attach the coverage rows to an endpoint's per-horizon tables
attach_coverage <- function(subsets, cov) {
  for (sub in names(subsets)) {
    cv <- if (sub == "all") cov$all else cov$by_round[round == sub]
    for (lv in names(subsets[[sub]])) for (h in names(subsets[[sub]][[lv]]$horizons)) {
      x <- unique(cv[level == lv & horizon == as.integer(h), .(model, interval_range, interval_coverage)])
      subsets[[sub]][[lv]]$horizons[[h]]$coverage <- x
    }
  }
  subsets
}

score_energy <- function() {
  j <- rd("joint.csv.gz")
  if (!nrow(j)) return(NULL)
  j[, target_end_date := as.character(target_end_date)]
  fm <- as_forecast_multivariate_sample(j, forecast_unit = c("model", "round", "location", "level", "target_end_date"),
                                        joint_across = "target_end_date")
  sc <- as.data.table(score(fm))
  sc[, horizon := NA_integer_]
  sc
}

score_binary <- function() {
  b <- rd("binary.csv.gz")
  if (!nrow(b)) return(NULL)
  b[, `:=`(target_end_date = as.character(target_end_date),
           predicted = pmin(pmax(predicted, P_FLOOR), 1 - P_FLOOR),
           observed = factor(observed, levels = c(0, 1)))]
  fb <- as_forecast_binary(b, forecast_unit = c("model", "round", "location", "level", "target_end_date", "horizon"))
  as.data.table(score(fb))
}

score_trend <- function() {
  tr <- rd("trend.csv.gz")
  if (!nrow(tr)) return(NULL)
  labs <- c("decrease", "stable", "increase")
  tr[, predicted := pmax(predicted, P_FLOOR)]
  tr[, predicted := predicted / sum(predicted), by = .(model, round, location, level, horizon)]
  tr[, `:=`(predicted_label = factor(predicted_label, levels = labs, ordered = TRUE),
            observed = factor(observed, levels = labs, ordered = TRUE))]
  fo <- as_forecast_ordinal(tr, forecast_unit = c("model", "round", "location", "level", "horizon"))
  as.data.table(score(fo))
}

# ---------------------------------------------------------------- summaries
# Score relative to the baseline: the ratio of the model's mean score to the baseline's mean score over the
# targets both forecast (scoringutils pairwise comparison, the row compared against the baseline), within
# one level and subset. NA for a model with no target in common with the baseline or when the baseline's
# mean is 0 there (a ratio is then undefined).
rel_skill <- function(sc, metric) {
  if (!(baseline %in% sc$model) || uniqueN(sc$model) < 2) return(NULL)
  pw <- tryCatch(get_pairwise_comparisons(sc, compare = "model", metric = metric, baseline = baseline),
                 error = function(e) { message("pairwise ", metric, ": ", conditionMessage(e)); NULL })
  if (is.null(pw)) return(NULL)
  r <- as.data.table(pw)[compare_against == baseline, .(model, rel = mean_scores_ratio)]
  r[!is.finite(rel), rel := NA_real_]
  setnames(r, "rel", paste0("rel_", metric))
  r
}

# number of targets each model shares with the baseline
overlap_n <- function(sc, unit) {
  if (!(baseline %in% sc$model)) return(NULL)
  b <- unique(sc[model == baseline, ..unit])
  sc[b, on = unit, nomatch = 0][, .(n_base = .N), by = model]
}

mean_by <- function(sc, metrics, by) {
  sc[, c(list(n = .N), lapply(.SD, function(x) mean(x, na.rm = TRUE))), by = by, .SDcols = metrics]
}

# one table of a level: mean score per model (n, share of the targets, vs baseline) and per location
summary_table <- function(x, metrics, headline, unit, lv) {
  summ <- mean_by(x, metrics, "model")
  # share of the scored targets (any model's, at this level, subset and horizon) that the model forecast
  summ[, share := n / nrow(unique(x[, ..unit]))]
  for (hm in headline) {
    rs <- rel_skill(x, hm)
    if (!is.null(rs)) summ <- merge(summ, rs, by = "model", all.x = TRUE)
  }
  ov <- overlap_n(x, unit)
  if (!is.null(ov)) {
    summ <- merge(summ, ov, by = "model", all.x = TRUE)
    for (cc in grep("^rel_", names(summ), value = TRUE)) summ[is.na(n_base), (cc) := NA_real_]
  }
  byloc <- if (lv == "country") NULL else mean_by(x, metrics, c("model", "location"))
  list(summary = summ, by_location = byloc)
}

# Summaries never pool levels or horizons: per subset (all scored rounds, or one round), per level, per
# horizon ("joint" for the energy score, which scores whole trajectories over the round's weeks).
summarise_endpoint <- function(sc, metrics, headline, unit) {
  if (is.null(sc) || !nrow(sc)) return(NULL)
  subsets <- c("all", sort(unique(sc$round)))
  joint <- all(is.na(sc$horizon))
  res <- list()
  for (sub in subsets) {
    ss <- if (sub == "all") sc else sc[round == sub]
    lv_out <- list()
    for (lv in unique(ss$level)) {
      x <- ss[level == lv]
      hz <- list()
      if (joint) {
        hz[["joint"]] <- summary_table(x, metrics, headline, unit, lv)
      } else {
        for (h in sort(unique(x$horizon))) hz[[as.character(h)]] <- summary_table(x[horizon == h], metrics, headline, unit, lv)
      }
      byh <- if (joint) NULL else mean_by(x, metrics, c("model", "horizon"))
      lv_out[[lv]] <- list(by_horizon = byh, horizons = hz)
    }
    res[[sub]] <- lv_out
  }
  res
}

# ---------------------------------------------------------------- run
t0 <- Sys.time()
out <- list(meta = meta)
out$meta$scoringutils <- as.character(packageVersion("scoringutils"))
out$meta$prob_floor <- P_FLOOR
out$meta$quantile_levels <- QL

inc <- score_incidence()
inc_m <- c("wis", "overprediction", "underprediction", "dispersion", "bias",
           "interval_coverage_50", "interval_coverage_95", "ae_median")
inc_cov <- attr(inc, "coverage")
out$endpoints$incidence <- list(metrics = inc_m, headline = list("wis"),
  subsets = attach_coverage(summarise_endpoint(inc, inc_m, "wis", c("round", "location", "level", "target_end_date", "horizon")), inc_cov))
rm(inc); invisible(gc())

en <- score_energy()
out$endpoints$energy <- list(metrics = list("energy_score"), headline = list("energy_score"),
  subsets = summarise_endpoint(en, "energy_score", "energy_score", c("round", "location", "level")))

bi <- score_binary()
out$endpoints$presence <- list(metrics = c("brier_score", "log_score"), headline = list("brier_score"),
  subsets = summarise_endpoint(bi, c("brier_score", "log_score"), c("brier_score", "log_score"),
                               c("round", "location", "level", "target_end_date", "horizon")))

tr <- score_trend()
out$endpoints$trend <- list(metrics = c("rps", "log_score"), headline = list("rps"),
  subsets = summarise_endpoint(tr, c("rps", "log_score"), c("rps", "log_score"),
                               c("round", "location", "level", "horizon")))

dir.create(out_dir, recursive = TRUE, showWarnings = FALSE)
wj <- function(obj, path) writeLines(toJSON(obj, auto_unbox = TRUE, digits = 4, na = "null", null = "null",
                                            dataframe = "rows"), path)
index <- list(meta = out$meta, endpoints = list())
for (ep in names(out$endpoints)) {
  e <- out$endpoints[[ep]]
  if (is.null(e$subsets)) next
  dir.create(file.path(out_dir, ep), showWarnings = FALSE)
  index$endpoints[[ep]] <- list(metrics = e$metrics, headline = e$headline,
    subsets = lapply(e$subsets, function(s) lapply(s, function(l) as.list(names(l$horizons)))))
  for (sub in names(e$subsets)) wj(e$subsets[[sub]], file.path(out_dir, ep, paste0(sub, ".json")))
}
wj(index, file.path(out_dir, "scores.json"))
message(sprintf("scores written in %.0f s", as.numeric(difftime(Sys.time(), t0, units = "secs"))))
