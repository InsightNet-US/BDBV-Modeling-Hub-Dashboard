# Score the cases forecasts exported by pipeline/evaluate.py with scoringutils (>= 2.1.0).
# usage: Rscript pipeline/evaluate.R <work dir> <output dir>
# Output (format 2): <output dir>/scores.json (meta, and per endpoint its metrics and, per level, the file,
# horizons and rounds scored) and <output dir>/<endpoint>/<level>.json: one row per scored target (model x
# round x location x week/horizon) in columnar form. The page averages these rows over the rounds, horizons
# and locations the viewer ticks (and compares with the baseline over shared targets), always within one
# geographic level (country, province, health zone): levels are kept in separate files.
# Inputs in <work dir>: meta.json, samples.csv.gz, joint.csv.gz, binary.csv.gz, trend.csv.gz.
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

# central interval widths of the coverage plot (those the 23 quantile levels give); bit i-1 of a target's
# `cov` is set when the observation lies inside the RANGES[i]% interval (width 0: equal to the median)
RANGES <- c(0, 10, 20, 30, 40, 50, 60, 70, 80, 90, 95, 98)

# ---------------------------------------------------------------- scoring
score_incidence <- function() {
  s <- rd("samples.csv.gz")
  if (!nrow(s)) return(NULL)
  s[, target_end_date := as.character(target_end_date)]
  fs <- as_forecast_sample(s, forecast_unit = c("model", "round", "location", "level", "target_end_date", "horizon"))
  fq <- as_forecast_quantile(fs, probs = QL)
  rm(s, fs); invisible(gc())
  m <- get_metrics(fq)
  m <- m[c("wis", "overprediction", "underprediction", "dispersion", "bias", "ae_median")]
  for (r in RANGES) m[[paste0("cov_", r)]] <- local({
    rr <- r
    function(observed, predicted, quantile_level) interval_coverage(observed, predicted, quantile_level, interval_range = rr)
  })
  sc <- as.data.table(score(fq, metrics = m))
  cc <- paste0("cov_", RANGES)
  sc[, cov := as.integer(Reduce(`+`, Map(function(col, i) as.integer(get(col)) * 2L^(i - 1L), cc, seq_along(cc))))]
  sc[, (cc) := NULL]
  sc
}

score_energy <- function() {
  j <- rd("joint.csv.gz")
  if (!nrow(j)) return(NULL)
  j[, target_end_date := as.character(target_end_date)]
  fm <- as_forecast_multivariate_sample(j, forecast_unit = c("model", "round", "location", "level", "target_end_date"),
                                        joint_across = "target_end_date")
  as.data.table(score(fm))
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

# ---------------------------------------------------------------- per-target tables
# One level's rows in columnar form: models / rounds / locations / weeks as lookup lists, and per row their
# 0-based indices (m, r, l, w), the horizon h and each score column (4 significant digits, null = NA).
columnar <- function(x, cols) {
  idx <- function(v, lv) match(v, lv) - 1L
  models <- sort(unique(x$model)); rounds <- sort(unique(x$round)); locs <- sort(unique(x$location))
  out <- list(models = models, rounds = rounds, locations = locs)
  cl <- list(m = idx(x$model, models), r = idx(x$round, rounds), l = idx(x$location, locs))
  if ("target_end_date" %in% names(x)) {
    out$weeks <- sort(unique(x$target_end_date))
    cl$w <- idx(x$target_end_date, out$weeks)
  }
  if ("horizon" %in% names(x)) cl$h <- as.integer(x$horizon)
  for (cc in cols) cl[[cc]] <- if (is.integer(x[[cc]])) x[[cc]] else signif(as.numeric(x[[cc]]), 4)
  out$cols <- cl
  out
}

# ---------------------------------------------------------------- run
t0 <- Sys.time()
out <- list(meta = meta)
out$meta$scoringutils <- as.character(packageVersion("scoringutils"))
out$meta$prob_floor <- P_FLOOR
out$meta$quantile_levels <- QL
out$meta$format <- 2L
out$meta$ranges <- RANGES
EP <- list(
  incidence = list(score = score_incidence, cols = c("wis", "overprediction", "underprediction", "dispersion", "bias", "ae_median", "cov"),
                   metrics = c("wis", "overprediction", "underprediction", "dispersion", "bias",
                               "interval_coverage_50", "interval_coverage_95", "ae_median"), headline = list("wis")),
  energy = list(score = score_energy, cols = "energy_score", metrics = list("energy_score"), headline = list("energy_score")),
  presence = list(score = score_binary, cols = c("brier_score", "log_score"), metrics = c("brier_score", "log_score"),
                  headline = c("brier_score", "log_score")),
  trend = list(score = score_trend, cols = c("rps", "log_score"), metrics = c("rps", "log_score"), headline = c("rps", "log_score"))
)
dir.create(out_dir, recursive = TRUE, showWarnings = FALSE)
# digits = I(4): significant digits (plain 4 would round small health-zone scores to 0)
wj <- function(obj, path) writeLines(toJSON(obj, auto_unbox = TRUE, digits = I(4), na = "null", null = "null",
                                            dataframe = "rows"), path)

index <- list(meta = out$meta, endpoints = list())
slug <- function(lv) gsub("[^a-z0-9]+", "-", tolower(lv))
for (ep in names(EP)) {
  e <- EP[[ep]]
  sc <- e$score()
  if (is.null(sc) || !nrow(sc)) next
  dir.create(file.path(out_dir, ep), showWarnings = FALSE)
  lvs <- list()
  for (lv in intersect(unlist(meta$levels), unique(sc$level))) {
    x <- sc[level == lv]
    f <- file.path(ep, paste0(slug(lv), ".json"))
    # no auto-unboxing here: every entry is an array, even with a single row
    writeLines(toJSON(columnar(x, e$cols), digits = I(4), na = "null"), file.path(out_dir, f))
    lvs[[lv]] <- list(file = f, rounds = as.list(sort(unique(x$round))),
                      horizons = if ("horizon" %in% names(x)) as.list(sort(unique(as.integer(x$horizon)))) else list())
  }
  index$endpoints[[ep]] <- list(metrics = e$metrics, headline = e$headline, levels = lvs)
  rm(sc); invisible(gc())
}
wj(index, file.path(out_dir, "scores.json"))
message(sprintf("scores written in %.0f s", as.numeric(difftime(Sys.time(), t0, units = "secs"))))
