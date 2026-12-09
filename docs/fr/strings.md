# Dashboard strings, English and French

Generated from `assets/i18n.js` by `node scripts/i18n-table.js`; do not edit the French here by hand without also telling the developer, since the file is regenerated from the dictionary. Suggest changes in the French column (a pull request or comments by email are both fine) and they will be transferred to the dictionary.

How to read the table: `{n}`, `{d}`, `{loc}` and similar are placeholders filled at run time (a number, a date, a location name); the *Example* column shows one filled-in rendering. Rows with *(one)* and *(other)* are the singular and plural forms; French uses the singular for 0 and 1. Bold parts of a message are shown as "bold part — rest". The sign ␣ marks the narrow no-break space used in French numbers and before %. ISO dates such as 2026-10-24 identify a data release and stay as they are in both languages. Model names, team names and method descriptions come from the hub in English and are not translated. See `glossary.md` for the terminology choices.

Try it: the French interface is on the live dashboard, add `?lang=fr` to the address or use the EN | FR switch in the toolbar.

## Week labels

| Where | English | French | Example (French) |
|---|---|---|---|
| month abbreviations used in every date | Jan, Feb, Mar, Apr, May, Jun, Jul, Aug, Sep, Oct, Nov, Dec | janv., févr., mars, avr., mai, juin, juil., août, sept., oct., nov., déc. | 24 oct. |
| kind of a nowcast week, e.g. "nowcast −2 wk" | nowcast {rel} | estimation en temps réel {rel} | estimation en temps réel −2 sem. |
| kind of the reference week | forecast wk 0 | prévision sem. 0 | prévision sem. 0 |
| kind of a forecast week | forecast +{n} wk | prévision +{n} sem. | prévision +3 sem. |
| offset label of the reference week | wk 0 | sem. 0 | sem. 0 |
| offset of a forecast week | +{n} wk | +{n} sem. | +3 sem. |
| offset of a nowcast week | −{n} wk | −{n} sem. | −3 sem. |

## Page

| Where | English | French | Example (French) |
|---|---|---|---|
| browser tab title | BDBV Modeling Hub — nowcasts and forecasts | BDBV Modeling Hub — estimations en temps réel et prévisions | BDBV Modeling Hub — estimations en temps réel et prévisions |
| search-engine description | Nowcasts and short-term forecasts of weekly confirmed Bundibugyo virus disease cases by province, from the BDBV Modeling Hub. | Estimations en temps réel et prévisions à court terme des cas confirmés hebdomadaires de maladie à virus Bundibugyo par province, produits par le BDBV Modeling Hub. | Estimations en temps réel et prévisions à court terme des cas confirmés hebdomadaires de maladie à virus Bundibugyo par province, produits par le BDBV Modeling Hub. |

## Header

| Where | English | French | Example (French) |
|---|---|---|---|
| after the title "BDBV Modeling Hub" (the * points to the footnote foot.casesNote) | · nowcasts & forecasts of weekly confirmed cases* | · estimations en temps réel et prévisions des cas confirmés hebdomadaires* | · estimations en temps réel et prévisions des cas confirmés hebdomadaires* |
|  | · estimates of the effective reproduction number (Rt) | · estimations du nombre de reproduction effectif (Rt) | · estimations du nombre de reproduction effectif (Rt) |
| start of the header sentence "Projections of [Cases\|Rt] from [round], data as of …" | Projections of | Projections | Projections |
| in that sentence, before the round selector | from | au | au |
|  | Earlier round | Cycle de projection précédent | Cycle de projection précédent |
|  | Later round | Cycle de projection suivant | Cycle de projection suivant |
| hover text of the round selector | Submission round: the week projections were made (reference date = Saturday ending that week). Click to pick, or step with the arrows. | Cycle de projection : la semaine où les projections ont été faites (date de référence = samedi clôturant cette semaine). Cliquez pour choisir, ou utilisez les flèches. | Cycle de projection : la semaine où les projections ont été faites (date de référence = samedi clôturant cette semaine). Cliquez pour choisir, ou utilisez les flèches. |
| round selector when no round has a submission | no rounds yet | aucun cycle de projection pour l’instant | aucun cycle de projection pour l’instant |
| end of the header sentence, after the round selector | , based on data as of {d}. | , d’après les données au {d}. | , d’après les données au 24 oct.. |
|  | Location | Zone géographique | Zone géographique |
|  | Country or province | Pays ou province | Pays ou province |
|  | Health zone within the selected province | Zone de santé de la province sélectionnée | Zone de santé de la province sélectionnée |
| last item of the Models menu, opens the model descriptions | About the models… | À propos des modèles… | À propos des modèles… |
| hover text of the EN/FR switch | Language | Langue | Langue |

## View switch (header)

| Where | English | French | Example (French) |
|---|---|---|---|
| view menu in the header sentence (also shown as plain text when no round has Rt) | Cases | des cas | des cas |
| view menu in the header sentence | Rt | de Rt | de Rt |
| hover text of the view menu | What the dashboard shows: case nowcasts and forecasts, or estimates of the effective reproduction number | Ce que montre le tableau de bord : estimations en temps réel et prévisions des cas, ou estimations du nombre de reproduction effectif | Ce que montre le tableau de bord : estimations en temps réel et prévisions des cas, ou estimations du nombre de reproduction effectif |

## Header / panel labels

| Where | English | French | Example (French) |
|---|---|---|---|
| label before the Models menu | Models | Modèles | Modèles |
| label before the map model selector | Model | Modèle | Modèle |
| note in the panels and the map subtitle when no model is ticked | No model ticked: choose in Models | Aucun modèle coché : choisir dans Modèles | Aucun modèle coché : choisir dans Modèles |
| the same note when the ticked models are not in the round shown | None of the ticked models submitted this round: choose in Models | Aucun des modèles cochés n’a soumis pour ce cycle : choisir dans Modèles | Aucun des modèles cochés n’a soumis pour ce cycle : choisir dans Modèles |
| joins the upper-left panel title and the selected location, e.g. "Weekly confirmed cases for Haut Uele" | for | pour | pour |

## Preview marks (preview copy)

| Where | English | French | Example (French) |
|---|---|---|---|
| header badge on the preview copy (or with ?preview=1) | Preview | Aperçu | Aperçu |
| hover text of that badge | Features under development, built from the same hub snapshot as the live dashboard | Fonctionnalités en cours de développement, à partir du même instantané du hub que le tableau de bord public | Fonctionnalités en cours de développement, à partir du même instantané du hub que le tableau de bord public |
| banner under the header of the preview copy | PREVIEW · features under development, built from the same hub snapshot as the live dashboard ·  | APERÇU · fonctionnalités en cours de développement, à partir du même instantané du hub que le tableau de bord public ·  | APERÇU · fonctionnalités en cours de développement, à partir du même instantané du hub que le tableau de bord public ·  |
| in that banner: which commit of the preview branch is shown | branch {branch} @ {commit}, built {d} ·  | branche {branch} @ {commit}, générée le {d} ·  | branche main @ 07b9844, générée le 24 oct. ·  |
| replaces the banner text when the preview branch failed to build | PREVIEW · the preview branch failed to build on {d} · showing the live version ·  | APERÇU · la branche d’aperçu n’a pas pu être générée le {d} · version publique affichée ·  | APERÇU · la branche d’aperçu n’a pas pu être générée le 24 oct. · version publique affichée ·  |
| link in that notice to the Actions run | see the run | voir l’exécution | voir l’exécution |
| replaces the banner text while there is no preview branch | PREVIEW · no preview branch yet · showing the live version ·  | APERÇU · pas encore de branche d’aperçu · version publique affichée ·  | APERÇU · pas encore de branche d’aperçu · version publique affichée ·  |
| link at the end of that banner | go to the live dashboard | aller au tableau de bord public | aller au tableau de bord public |

## Test-phrase gate (preview copy)

| Where | English | French | Example (French) |
|---|---|---|---|
|  | Preview dashboard | Aperçu du tableau de bord | Aperçu du tableau de bord |
| gate paragraph, first part | This copy shows  | Cette copie présente des  | Cette copie présente des  |
| gate paragraph, bold part | features under development | fonctionnalités en cours de développement | fonctionnalités en cours de développement |
| gate paragraph, middle |  built from the same hub snapshot as the live dashboard. Enter the test phrase to continue, or go to the  |  à partir du même instantané du hub que le tableau de bord public. Saisissez la phrase de test pour continuer, ou allez au  |  à partir du même instantané du hub que le tableau de bord public. Saisissez la phrase de test pour continuer, ou allez au  |
| gate paragraph, link | live dashboard | tableau de bord public | tableau de bord public |
| gate paragraph, end | . | . | . |
|  | test phrase | phrase de test | phrase de test |
|  | Test phrase | Phrase de test | Phrase de test |
|  | Open | Ouvrir | Ouvrir |
| gate error when the page is not served over https | Open this page over https (or localhost) to unlock it. | Ouvrez cette page en https (ou sur localhost) pour la déverrouiller. | Ouvrez cette page en https (ou sur localhost) pour la déverrouiller. |
| gate error after a wrong phrase | That is not the test phrase. | Ce n’est pas la phrase de test. | Ce n’est pas la phrase de test. |

## Locations

| Where | English | French | Example (French) |
|---|---|---|---|
| name of the country in subtitles | DRC (national) | RDC (national) | RDC (national) |
| country name after a zone name | DRC | RDC | RDC |
| first entry of the location selector | DRC · national | RDC · national | RDC · national |
| first entry of the zone selector | Whole province | Province entière | Province entière |

## Models

| Where | English | French | Example (French) |
|---|---|---|---|
| label of the hub-sourced ensemble wherever models are listed | Hub ensemble | Ensemble multimodèle | Ensemble multimodèle |
| label of the ensemble computed by the dashboard wherever models are listed | Dashboard ensemble | Ensemble du tableau de bord | Ensemble du tableau de bord |
| suffix after the ensemble name in the Models menu and tooltips *(one)* | (pools {n} model) | (regroupe {n} modèle) | (regroupe 1 modèle) |
| suffix after the ensemble name in the Models menu and tooltips *(other)* | (pools {n} models) | (regroupe {n} modèles) | (regroupe 3 modèles) |

## Models menu (header)

| Where | English | French | Example (French) |
|---|---|---|---|
| top of the Models menu | Weekly chart always shows the ensemble median | Le graphique hebdomadaire affiche toujours la médiane de l’ensemble multimodèle | Le graphique hebdomadaire affiche toujours la médiane de l’ensemble multimodèle |
| continues that hint line (ensemble size) | pools {n} models for {loc} | regroupe {n} modèles pour {loc} | regroupe 3 modèles pour Ituri |
| hint at the top of the Models menu in the Rt view | Ensemble: average of the models’ Rt quantiles where at least {n} models gave Rt | Ensemble : moyenne des quantiles de Rt des modèles là où au moins {n} modèles ont fourni Rt | Ensemble : moyenne des quantiles de Rt des modèles là où au moins 3 modèles ont fourni Rt |
| hover text of a greyed-out model | No submission for {loc} | Pas de soumission pour {loc} | Pas de soumission pour Ituri |
|  | No Rt for {loc} | Pas de Rt pour {loc} | Pas de Rt pour Ituri |
|  | No model sent Rt for this round | Aucun modèle n’a envoyé de Rt pour ce cycle | Aucun modèle n’a envoyé de Rt pour ce cycle |
| Models menu when the round has no submission | No submissions in this round | Aucune soumission dans ce cycle de projection | Aucune soumission dans ce cycle de projection |
| Models menu button *(one)* | Ensemble + {n} model | Ensemble + {n} modèle | Ensemble + 1 modèle |
| Models menu button *(other)* | Ensemble + {n} models | Ensemble + {n} modèles | Ensemble + 3 modèles |
| Models menu button | Ensemble | Ensemble | Ensemble |
| Models menu button and map model selector | none | aucun | aucun |
| Models menu button | All models | Tous les modèles | Tous les modèles |
| Models menu button *(one)* | {n} model | {n} modèle | 1 modèle |
| Models menu button *(other)* | {n} models | {n} modèles | 3 modèles |

## Weekly chart

| Where | English | French | Example (French) |
|---|---|---|---|
|  | Weekly confirmed cases* | Cas confirmés hebdomadaires* | Cas confirmés hebdomadaires* |
| legend | reported (as of {d}) | déclarés (au {d}) | déclarés (au 24 oct.) |
| legend | week in progress | semaine en cours | semaine en cours |
| legend when the round shown is older than the latest release | reported since (as of {d}) | déclarés depuis (au {d}) | déclarés depuis (au 24 oct.) |
| legend | Hub ensemble median | Médiane de l’ensemble multimodèle | Médiane de l’ensemble multimodèle |
| legend | Hub ensemble median + 50% and 95% intervals | Médiane de l’ensemble multimodèle + intervalles à 50 % et 95 % | Médiane de l’ensemble multimodèle + intervalles à 50 % et 95 % |
| legend (dashboard-computed ensemble) | Dashboard ensemble median | Médiane de l’ensemble du tableau de bord | Médiane de l’ensemble du tableau de bord |
| legend (dashboard-computed ensemble) | Dashboard ensemble median + 50% and 95% intervals | Médiane de l’ensemble du tableau de bord + intervalles à 50 % et 95 % | Médiane de l’ensemble du tableau de bord + intervalles à 50 % et 95 % |
| legend | week on map | semaine sur la carte | semaine sur la carte |
| hover text of a model name in the Trend tab | Click to show this model on the map | Cliquer pour afficher ce modèle sur la carte | Cliquer pour afficher ce modèle sur la carte |
| the same hover text for the model shown on the map | Shown on the map | Affiché sur la carte | Affiché sur la carte |
| message over the chart when the ticked models lack the location *(one)* | None of the selected models covers {loc} — One model submitted it in this round: {list}. Tick it in the Models menu. | Aucun des modèles sélectionnés ne couvre {loc} — Un modèle l’a soumise dans ce cycle de projection : {list}. Cochez-le dans le menu Modèles. | Aucun des modèles sélectionnés ne couvre Ituri — Un modèle l’a soumise dans ce cycle de projection : OHTJHU-BM, CEPH-Rtrend_BDBV. Cochez-le dans le menu Modèles. |
| message over the chart when the ticked models lack the location *(other)* | None of the selected models covers {loc} — {n} models submitted it in this round: {list}. Tick them in the Models menu. | Aucun des modèles sélectionnés ne couvre {loc} — {n} modèles l’ont soumise dans ce cycle de projection : {list}. Cochez-les dans le menu Modèles. | Aucun des modèles sélectionnés ne couvre Ituri — 3 modèles l’ont soumise dans ce cycle de projection : OHTJHU-BM, CEPH-Rtrend_BDBV. Cochez-les dans le menu Modèles. |
| message over the chart when no model covers the country | No model output for {loc} — No model submitted a national (CD) series in this round; reported national counts are shown. | Aucun résultat de modèle pour {loc} — Aucun modèle n’a soumis de série nationale (CD) dans ce cycle de projection ; les cas déclarés au niveau national sont affichés. | Aucun résultat de modèle pour Ituri — Aucun modèle n’a soumis de série nationale (CD) dans ce cycle de projection ; les cas déclarés au niveau national sont affichés. |
| message over the chart when no model covers the location | No model output for {loc} — No model submitted this location in this round. | Aucun résultat de modèle pour {loc} — Aucun modèle n’a soumis cette zone géographique dans ce cycle de projection. | Aucun résultat de modèle pour Ituri — Aucun modèle n’a soumis cette zone géographique dans ce cycle de projection. |
| message over the chart before any submission | No submissions yet — The first accepted reference date is {d}. Reported cases are shown. | Pas encore de soumissions — La première date de référence acceptée est le {d}. Les cas déclarés sont affichés. | Pas encore de soumissions — La première date de référence acceptée est le 24 oct.. Les cas déclarés sont affichés. |
| caption under the x axis | week ending (Saturday) · cases by symptom onset | semaine se terminant le (samedi) · cas par date de début des symptômes | semaine se terminant le (samedi) · cas par date de début des symptômes |
| hover text and accessible label of the week-window strip under the weekly chart (the selected dates are appended) | Weeks shown — drag the window or its handles, double-click to reset | Semaines affichées — glisser la fenêtre ou ses poignées, double-clic pour réinitialiser | Semaines affichées — glisser la fenêtre ou ses poignées, double-clic pour réinitialiser |

## Other

| Where | English | French | Example (French) |
|---|---|---|---|
| start of the hover text of a ticked model in the Models ribbon with no output for the location | No output for {loc}. | Pas de résultats pour {loc}. | Pas de résultats pour Ituri. |
|  | No Rt for {loc}. | Pas de Rt pour {loc}. | Pas de Rt pour Ituri. |
| hover text of a greyed (unticked) model in the Models ribbon | Not ticked. Click to tick this model; double-click to tick it and show it on the map (keys: Space ticks, Enter maps) | Non coché. Cliquer pour cocher ce modèle ; double-cliquer pour le cocher et l’afficher sur la carte (touches : Espace coche, Entrée affiche sur la carte) | Non coché. Cliquer pour cocher ce modèle ; double-cliquer pour le cocher et l’afficher sur la carte (touches : Espace coche, Entrée affiche sur la carte) |
| hover text of a ticked model in the Models ribbon | Ticked. Click to untick this model; double-click to show it on the map (keys: Space unticks, Enter maps) | Coché. Cliquer pour décocher ce modèle ; double-cliquer pour l’afficher sur la carte (touches : Espace décoche, Entrée affiche sur la carte) | Coché. Cliquer pour décocher ce modèle ; double-cliquer pour l’afficher sur la carte (touches : Espace décoche, Entrée affiche sur la carte) |
| hover text of the model shown on the map, in the Models ribbon | Ticked and shown on the map. Click to untick this model (keys: Space) | Coché et affiché sur la carte. Cliquer pour décocher ce modèle (touche : Espace) | Coché et affiché sur la carte. Cliquer pour décocher ce modèle (touche : Espace) |

## Weekly chart tooltip

| Where | English | French | Example (French) |
|---|---|---|---|
| tooltip heading | Week ending {d} | Semaine se terminant le {d} | Semaine se terminant le 24 oct. |
| tooltip heading suffix |  · forecast wk 0 (reference week) |  · prévision sem. 0 (semaine de référence) |  · prévision sem. 0 (semaine de référence) |
| tooltip heading suffix |  · forecast wk +{n} |  · prévision sem. +{n} |  · prévision sem. +3 |
| tooltip heading suffix |  · nowcast |  · estimation en temps réel |  · estimation en temps réel |
|  | Reported (as of {d}) | Déclarés (au {d}) | Déclarés (au 24 oct.) |
|  | week in progress | semaine en cours | semaine en cours |
|  | Reported | Déclarés | Déclarés |
|  | no data yet | pas encore de données | pas encore de données |
| tooltip row when the round shown is older than the latest release | Known at round time (as of {d}) | Connus au moment du cycle (au {d}) | Connus au moment du cycle (au 24 oct.) |
| suffix after the reported count in the tooltip: change since the round | {n} since | {n} depuis | 3 depuis |
| tooltip row of the hub-sourced ensemble | Hub ensemble | Ensemble multimodèle | Ensemble multimodèle |
| tooltip row of the dashboard-computed ensemble | Dashboard ensemble | Ensemble du tableau de bord | Ensemble du tableau de bord |
| after the ensemble label in the tooltip: how many models submitted that week *(one)* | · {n} model | · {n} modèle | · 1 modèle |
| after the ensemble label in the tooltip: how many models submitted that week *(other)* | · {n} models | · {n} modèles | · 3 modèles |
| after each model median in the tooltip: the 50% and 95% ranges | (50%: {r50} · 95%: {r95}) | (50 % : {r50} · 95 % : {r95}) | (50 % : 286–433 · 95 % : 150–720) |
| tooltip last line | shown on map | affichée sur la carte | affichée sur la carte |
| tooltip last line | click to show this week on the map | cliquer pour afficher cette semaine sur la carte | cliquer pour afficher cette semaine sur la carte |
| last line of a cumulative-box tooltip | click to show this model on the map | cliquer pour afficher ce modèle sur la carte | cliquer pour afficher ce modèle sur la carte |

## Lower-left panel tabs

| Where | English | French | Example (French) |
|---|---|---|---|
| heading of the lower-left panel (read by screen readers only) | Trend and cumulative confirmed cases | Tendance et cas confirmés cumulés | Tendance et cas confirmés cumulés |

## Trend tab

| Where | English | French | Example (French) |
|---|---|---|---|
| tab button | Trend | Tendance | Tendance |
| Trend tab subtitle | {loc} · change from week −1 | {loc} · variation par rapport à la semaine −1 | Ituri · variation par rapport à la semaine −1 |
| tooltip line under the week | change from wk −1 (±{x}) | variation par rapport à sem. −1 (±{x}) | variation par rapport à sem. −1 (±{x}) |
| legend (arrow up) | Increase (up more than {x}) | Hausse (plus de {x}) | Hausse (plus de {x}) |
| legend (level arrow) | Stable (within ±{x}) | Stable (à ±{x} près) | Stable (à ±{x} près) |
| legend (arrow down) | Decrease (down more than {x}) | Baisse (plus de {x}) | Baisse (plus de {x}) |
| label before the Trend threshold menu (panel header) | Change threshold | Seuil de variation | Seuil de variation |
| group heading in the threshold menu | Percent | Pourcentage | Pourcentage |
| group heading in the threshold menu | Cases | Cas | Cas |
| a percent threshold, {x} in the legend and tooltip and in the menu after ± | {n}% | {n} % | 3 % |
| a case-count threshold, {x} in the legend and tooltip and in the menu after ± *(one)* | {n} case | {n} cas | 1 cas |
| a case-count threshold, {x} in the legend and tooltip and in the menu after ± *(other)* | {n} cases | {n} cas | 3 cas |
| legend note while the threshold file loads | loading ±{x}… | chargement de ±{x}… | chargement de ±{x}… |
| legend note when the round has no threshold file | ±{x} is not available for this round; showing ±{d} | ±{x} n’est pas disponible pour ce cycle ; affichage à ±{d} | ±{x} n’est pas disponible pour ce cycle ; affichage à ±24 oct. |
| column heading | Week 0 | Semaine 0 | Semaine 0 |
| column heading | Week +{n} | Semaine +{n} | Semaine +3 |
| second line of the column heading and tooltip title | ending {d} | fin {d} | fin 24 oct. |
| short ensemble label when the panel is narrow | Ensemble | Ensemble | Ensemble |
| italic note | No trend for the selected models here. | Aucune tendance pour les modèles sélectionnés ici. | Aucune tendance pour les modèles sélectionnés ici. |

## Cumulative panel

| Where | English | French | Example (French) |
|---|---|---|---|
| tab button | Cumulative cases | Cas cumulés | Cas cumulés |
| cumulative panel subtitle | {loc} · through week ending {d} | {loc} · jusqu’à la semaine se terminant le {d} | Ituri · jusqu’à la semaine se terminant le 24 oct. |
| section heading (shown in capitals) | To date | À ce jour | À ce jour |
|  | Reported (as of {d}) | Déclarés (au {d}) | Déclarés (au 24 oct.) |
| second line of the reported-to-date label when the round shown is older than the latest release | at round time (as of {d}) | au moment du cycle (au {d}) | au moment du cycle (au 24 oct.) |
| section heading (shown in capitals) | Eventual cumulative | Nombre total de cas estimé | Nombre total de cas estimé |
| italic note | no model output for this location | aucun résultat du modèle pour cette zone géographique | aucun résultat du modèle pour cette zone géographique |
| italic note | no submissions | aucune soumission | aucune soumission |
| row label | Nowcast · closed wks thru {d} | Estimation en temps réel sem. écoulées jusqu’au {d} | Estimation en temps réel sem. écoulées jusqu’au 24 oct. |
| italic note next to a hollow dot | no nowcast weeks submitted (reported only) | aucune semaine d’estimation en temps réel soumise (déclarés seulement) | aucune semaine d’estimation en temps réel soumise (déclarés seulement) |
| short form of the same note when the panel is narrow | reported only | déclarés seulement | déclarés seulement |
| small header above the number column of the cumulative panel | median (95% interval) | médiane (intervalle à 95 %) | médiane (intervalle à 95 %) |
| tooltip of a nowcast box *(one)* | {name}: eventual confirmed cases in weeks closed by {d} ({n} nowcast wk) | {name} : nombre total de cas confirmés estimé pour les semaines écoulées au {d} ({n} sem. d’estimation en temps réel) | Carte : nombre total de cas confirmés estimé pour les semaines écoulées au 24 oct. (1 sem. d’estimation en temps réel) |
| tooltip of a nowcast box *(other)* | {name}: eventual confirmed cases in weeks closed by {d} ({n} nowcast wk) | {name} : nombre total de cas confirmés estimé pour les semaines écoulées au {d} ({n} sem. d’estimation en temps réel) | Carte : nombre total de cas confirmés estimé pour les semaines écoulées au 24 oct. (3 sem. d’estimation en temps réel) |
| row label | Forecast wk 0 · thru {d} | Prévision sem. 0 · jusqu’au {d} | Prévision sem. 0 · jusqu’au 24 oct. |
| row label | Forecast +{n} wk · thru {d} | Prévision +{n} sem. · jusqu’au {d} | Prévision +3 sem. · jusqu’au 24 oct. |
| tooltip of a forecast box | {name}: cumulative confirmed through week 0 ({d}) | {name} : cas confirmés cumulés jusqu’à la semaine 0 ({d}) | Carte : cas confirmés cumulés jusqu’à la semaine 0 (24 oct.) |
| tooltip of a forecast box | {name}: cumulative confirmed through week +{n} ({d}) | {name} : cas confirmés cumulés jusqu’à la semaine +{n} ({d}) | Carte : cas confirmés cumulés jusqu’à la semaine +3 (24 oct.) |
| italic note | not submitted | non soumis | non soumis |

## Rt view: Rt over time

| Where | English | French | Example (French) |
|---|---|---|---|
|  | Rt = 1 | Rt = 1 | Rt = 1 |
|  | Effective reproduction number (Rt) | Nombre de reproduction effectif (Rt) | Nombre de reproduction effectif (Rt) |
|  | Growing (Rt > 1) | En croissance (Rt > 1) | En croissance (Rt > 1) |
|  | Declining (Rt < 1) | En décroissance (Rt < 1) | En décroissance (Rt < 1) |
|  | 50% interval | Intervalle à 50 % | Intervalle à 50 % |
|  | 95% interval | Intervalle à 95 % | Intervalle à 95 % |
|  | Week ending {d} | Semaine se terminant le {d} | Semaine se terminant le 24 oct. |
|  | 50%: {r50} · 95%: {r95} | 50 % : {r50} · 95 % : {r95} | 50 % : 286–433 · 95 % : 150–720 |
|  | P(Rt > 1) {p} | P(Rt > 1) {p} | P(Rt > 1) 57␣% |
|  | No Rt estimates in this round. | Aucune estimation de Rt pour ce cycle. | Aucune estimation de Rt pour ce cycle. |
|  | No Rt estimates for {loc} from the ticked models. | Aucune estimation de Rt pour {loc} parmi les modèles cochés. | Aucune estimation de Rt pour Ituri parmi les modèles cochés. |
| after the ensemble name in the Rt chart tooltip *(one)* | (average of {n} model) | (moyenne de {n} modèle) | (moyenne de 1 modèle) |
| after the ensemble name in the Rt chart tooltip *(other)* | (average of {n} models) | (moyenne de {n} modèles) | (moyenne de 3 modèles) |
| label of the epidemic curve under the Rt chart | Reported cases | Cas signalés | Cas signalés |
| Rt chart note when the time window holds none of the Rt weeks | Rt estimates are for {d}: widen the time window below to see them. | Les estimations de Rt portent sur {d} : élargissez la fenêtre de temps ci-dessous pour les voir. | Les estimations de Rt portent sur 24 oct. : élargissez la fenêtre de temps ci-dessous pour les voir. |
| Rt chart note when the ticked ensemble has no estimate for the location | No ensemble Rt for {loc}: it needs at least {n} models. Rt here from: {list}. Tick them in Models to see them. | Pas de Rt d’ensemble pour {loc} : il faut au moins {n} modèles. Rt ici pour : {list}. Cochez-les dans Modèles pour les afficher. | Pas de Rt d’ensemble pour Ituri : il faut au moins 3 modèles. Rt ici pour : OHTJHU-BM, CEPH-Rtrend_BDBV. Cochez-les dans Modèles pour les afficher. |

## Rt view: Rt by location

| Where | English | French | Example (French) |
|---|---|---|---|
|  | Rt by location | Rt par zone géographique | Rt par zone géographique |
|  | {name} · week ending {d} ({rel}) | {name} · semaine se terminant le {d} ({rel}) | Carte · semaine se terminant le 24 oct. (−2 sem.) |
|  | Week ending {d} ({rel}) · order and numbers: {name} | Semaine se terminant le {d} ({rel}) · ordre et valeurs : {name} | Semaine se terminant le 24 oct. (−2 sem.) · ordre et valeurs : Carte |
|  | median · P(Rt > 1) | médiane · P(Rt > 1) | médiane · P(Rt > 1) |
|  | No Rt from {name} for this week at this level. | Pas de Rt de {name} pour cette semaine à ce niveau. | Pas de Rt de Carte pour cette semaine à ce niveau. |
|  *(one)* | {n} province without Rt | {n} province sans Rt | 1 province sans Rt |
|  *(other)* | {n} provinces without Rt | {n} provinces sans Rt | 3 provinces sans Rt |
|  *(one)* | {n} health zone without Rt | {n} zone de santé sans Rt | 1 zone de santé sans Rt |
|  *(other)* | {n} health zones without Rt | {n} zones de santé sans Rt | 3 zones de santé sans Rt |
|  | click to select this location | cliquer pour sélectionner cette zone géographique | cliquer pour sélectionner cette zone géographique |
|  | selected location | zone géographique sélectionnée | zone géographique sélectionnée |

## Map

| Where | English | French | Example (French) |
|---|---|---|---|
| hover text of the Provinces / Health zones switch | Map level | Niveau de la carte | Niveau de la carte |
|  | Provinces | Provinces | Provinces |
|  | Health zones | Zones de santé | Zones de santé |
|  | Median cases | Cas (médiane) | Cas (médiane) |
|  | P(≥1 case) | P(≥1 cas) | P(≥1 cas) |
| map metric button | P(increase) | P(hausse) | P(hausse) |
|  | Week | Semaine | Semaine |
|  | Earlier week | Semaine précédente | Semaine précédente |
|  | Later week | Semaine suivante | Semaine suivante |
| hover text of the week selector | Week whose cases are mapped (week ending Saturday), with its offset from the projections-from date. Click to pick, or step with the arrows. | Semaine dont les cas sont cartographiés (semaine se terminant le samedi), avec son décalage par rapport à la date des projections. Cliquez pour choisir, ou utilisez les flèches. | Semaine dont les cas sont cartographiés (semaine se terminant le samedi), avec son décalage par rapport à la date des projections. Cliquez pour choisir, ou utilisez les flèches. |
|  | Week whose Rt is mapped (week ending Saturday), with its offset from the projections-from date. Click to pick, or step with the arrows. | Semaine dont le Rt est cartographié (semaine se terminant le samedi), avec son décalage par rapport à la date des projections. Cliquez pour choisir, ou utilisez les flèches. | Semaine dont le Rt est cartographié (semaine se terminant le samedi), avec son décalage par rapport à la date des projections. Cliquez pour choisir, ou utilisez les flèches. |
|  | Median Rt | Rt médian | Rt médian |
|  | P(Rt > 1) | P(Rt > 1) | P(Rt > 1) |
|  | Median Rt | Rt médian | Rt médian |
|  | Chance that Rt > 1 | Probabilité que Rt > 1 | Probabilité que Rt > 1 |
|  | week ending {d} ({rel}) | semaine se terminant le {d} ({rel}) | semaine se terminant le 24 oct. (−2 sem.) |
|  | Median Rt, {wk} | Rt médian, {wk} | Rt médian, semaine se terminant le 7 nov. (prévision +1 sem.) |
|  | P(Rt > 1) | P(Rt > 1) | P(Rt > 1) |
|  | no Rt here this week | pas de Rt ici cette semaine | pas de Rt ici cette semaine |
|  | no Rt for this week | pas de Rt pour cette semaine | pas de Rt pour cette semaine |
|  | no Rt estimates in this round | aucune estimation de Rt pour ce cycle | aucune estimation de Rt pour ce cycle |
| map model selector when the round has no model | no models | aucun modèle | aucun modèle |
| group heading in the week selector | Nowcast weeks (ending) | Semaines d’estimation en temps réel (fin de semaine) | Semaines d’estimation en temps réel (fin de semaine) |
| group heading in the week selector | Forecast weeks (ending) | Semaines de prévision (fin de semaine) | Semaines de prévision (fin de semaine) |
|  | no weeks | aucune semaine | aucune semaine |
| hover text of the + button | Zoom in | Agrandir | Agrandir |
| hover text of the − button | Zoom out | Réduire | Réduire |
| map subtitle and tooltip, e.g. "week ending 7 Nov (forecast +1 wk)" | week ending {d} ({kind}) | semaine se terminant le {d} ({kind}) | semaine se terminant le 24 oct. (prévision +1 sem.) |
|  | no week | aucune semaine | aucune semaine |
| map subtitle | Median cases | Cas (médiane) | Cas (médiane) |
| map subtitle | P(≥1 case) | P(≥1 cas) | P(≥1 cas) |
| map subtitle for the P(increase) metric; {x} = the Trend tab threshold | P(increase of more than {x} from week −1) | P(hausse de plus de {x} par rapport à la semaine −1) | P(hausse de plus de {x} par rapport à la semaine −1) |
| map subtitle when P(increase) is shown for a week outside 0 to +3 | P(increase) is only for weeks 0 to +3 | P(hausse) seulement pour les semaines 0 à +3 | P(hausse) seulement pour les semaines 0 à +3 |
| map subtitle when the model has no trend estimate for the week | no trend estimate for this week | pas d’estimation de tendance pour cette semaine | pas d’estimation de tendance pour cette semaine |
| map tooltip row with the three trend probabilities | vs wk −1 (±{x}) | par rapport à sem. −1 (±{x}) | par rapport à sem. −1 (±{x}) |
| map subtitle when the round has no model | no model | aucun modèle | aucun modèle |
| map subtitle when the mapped model has no output for the mapped week | no output for this week | pas de résultat pour cette semaine | pas de résultat pour cette semaine |
| map subtitle *(one)* | {n} province without output (dashed) | {n} province sans prévision (hachurée) | 1 province sans prévision (hachurée) |
| map subtitle *(other)* | {n} provinces without output (dashed) | {n} provinces sans prévision (hachurées) | 3 provinces sans prévision (hachurées) |
| map subtitle *(one)* | {n} zone without output (dashed) | {n} zone sans prévision (hachurée) | 1 zone sans prévision (hachurée) |
| map subtitle *(other)* | {n} zones without output (dashed) | {n} zones sans prévision (hachurées) | 3 zones sans prévision (hachurées) |
| tooltip of an unmatched zone polygon | zone not in the hub's location list | zone absente de la liste des zones géographiques du hub | zone absente de la liste des zones géographiques du hub |
|  | Median cases, {wk} | Cas (médiane), {wk} | Cas (médiane), semaine se terminant le 7 nov. (prévision +1 sem.) |
|  | P(≥1 case), same week | P(≥1 cas), même semaine | P(≥1 cas), même semaine |
| map tooltip row | Models pooled, same week | Modèles regroupés, même semaine | Modèles regroupés, même semaine |
|  | Reported so far, same week | Déclarés à ce jour, même semaine | Déclarés à ce jour, même semaine |
|  | (as of {d}) | (au {d}) | (au 24 oct.) |
|  | Model output | Résultat du modèle | Résultat du modèle |
|  | week not submitted | semaine non soumise | semaine non soumise |
|  | no submission | pas de soumission | pas de soumission |
|  | Reported, last 4 wk | Déclarés, 4 dernières sem. | Déclarés, 4 dernières sem. |
|  | Reported to date | Déclarés à ce jour | Déclarés à ce jour |
| tooltip heading suffix for a zone |  · health zone, {prov} |  · zone de santé, {prov} |  · zone de santé, Nord Kivu |
| tooltip last line | click to go back to the province | cliquer pour revenir à la province | cliquer pour revenir à la province |
| tooltip last line | click to clear selection | cliquer pour désélectionner | cliquer pour désélectionner |
| tooltip last line | click to select | cliquer pour sélectionner | cliquer pour sélectionner |

## Models drawer

| Where | English | French | Example (French) |
|---|---|---|---|
|  | Models | Modèles | Modèles |
|  | Close | Fermer | Fermer |
|  | Models in this round | Modèles ayant soumis des prévisions | Modèles ayant soumis des prévisions |
| under the drawer title *(one)* | Reference date {d} · {n} model | Date de référence {d} · {n} modèle | Date de référence 24 oct. · 1 modèle |
| under the drawer title *(other)* | Reference date {d} · {n} models | Date de référence {d} · {n} modèles | Date de référence 24 oct. · 3 modèles |
|  | No round loaded | Aucun cycle de projection chargé | Aucun cycle de projection chargé |
| under the drawer title (French only) |  | Descriptions fournies par les équipes, en anglais. | Descriptions fournies par les équipes, en anglais. |
|  | website | site web | site web |
|  | code | code | code |
| small tag after a model name | ensemble | ensemble | ensemble |
| tag after the dashboard-computed ensemble in the Models drawer | computed by the dashboard | calculé par le tableau de bord | calculé par le tableau de bord |
| method paragraph of the dashboard-computed ensemble | Equal-weight linear pool of every trajectory submitted by the models in this round (100 per model), computed by the dashboard rather than submitted to the hub. Weekly values use the models that submitted that week; cumulative totals and forecast windows are computed trajectory by trajectory and then summarised. Locations submitted by fewer than {n} models are not covered. | Regroupement linéaire à poids égaux de toutes les trajectoires soumises par les modèles de ce cycle de projection (100 par modèle), calculé par le tableau de bord et non soumis au hub. Les valeurs hebdomadaires utilisent les modèles ayant soumis la semaine ; les cumuls et les fenêtres de prévision sont calculés trajectoire par trajectoire puis résumés. Les zones géographiques soumises par moins de {n} modèles ne sont pas couvertes. | Regroupement linéaire à poids égaux de toutes les trajectoires soumises par les modèles de ce cycle de projection (100 par modèle), calculé par le tableau de bord et non soumis au hub. Les valeurs hebdomadaires utilisent les modèles ayant soumis la semaine ; les cumuls et les fenêtres de prévision sont calculés trajectoire par trajectoire puis résumés. Les zones géographiques soumises par moins de 3 modèles ne sont pas couvertes. |
| line under that paragraph listing the pooled models | Pooled models: {list} | Modèles regroupés : {list} | Modèles regroupés : OHTJHU-BM, CEPH-Rtrend_BDBV |
| Rt method paragraph of the dashboard-computed ensemble | Rt: equal-weight average of the models’ Rt quantiles, level by level (quantile average), for each location and week at least {n} models gave Rt; P(Rt > 1) is read from the averaged quantiles. Computed by the dashboard rather than submitted to the hub. | Rt : moyenne à poids égaux des quantiles de Rt des modèles, niveau par niveau (moyenne des quantiles), pour chaque zone géographique et chaque semaine où au moins {n} modèles ont fourni Rt ; P(Rt > 1) est lue sur les quantiles moyennés. Calculé par le tableau de bord et non soumis au hub. | Rt : moyenne à poids égaux des quantiles de Rt des modèles, niveau par niveau (moyenne des quantiles), pour chaque zone géographique et chaque semaine où au moins 3 modèles ont fourni Rt ; P(Rt > 1) est lue sur les quantiles moyennés. Calculé par le tableau de bord et non soumis au hub. |
| line under that paragraph listing the models averaged for Rt | Models averaged for Rt: {list} | Modèles moyennés pour Rt : {list} | Modèles moyennés pour Rt : OHTJHU-BM, CEPH-Rtrend_BDBV |
| data inputs line of a model | Data: {s} | Données : {s} | Données : Données observées du hub |
| last line of a model *(one)* | {n} location submitted | {n} zone géographique soumise | 1 zone géographique soumise |
| last line of a model *(other)* | {n} locations submitted | {n} zones géographiques soumises | 3 zones géographiques soumises |
|  | No submissions yet for this round. | Aucune soumission pour ce cycle de projection. | Aucune soumission pour ce cycle de projection. |

## Footer

| Where | English | French | Example (French) |
|---|---|---|---|
| footer provenance | Hub {repo}@{branch} ({commit}) | Hub {repo}@{branch} ({commit}) | Hub InsightNet-US/BDBV-Modeling-Hub@main (07b9844) |
| footer provenance (ISO date kept) | latest target data as of {d} | dernières données observées au {d} | dernières données observées au 24 oct. |
| footer provenance | built {d} | mis à jour le {d} | mis à jour le 24 oct. |
|  | Boundaries:  | Limites administratives :  | Limites administratives :  |
|  |  (DRC Ministry of Health zones, as on the INRB dashboard) ·  |  (zones de santé du ministère de la Santé, comme sur le tableau de bord de l’INRB) ·  |  (zones de santé du ministère de la Santé, comme sur le tableau de bord de l’INRB) ·  |
|  | Hub repository | Dépôt du hub | Dépôt du hub |
| footnote at the bottom of the page in the Cases view, for the * after "confirmed cases" in the header and the weekly chart title | * Confirmed cases may not reflect the underlying number of infections. | * Les cas confirmés peuvent ne pas refléter le nombre réel d’infections. | * Les cas confirmés peuvent ne pas refléter le nombre réel d’infections. |
|  | Partners | Partenaires | Partenaires |
| hover text of the INSP + KSPH logos | Institut National de Santé Publique (DRC), the Kinshasa School of Public Health and ANICNS | Institut National de Santé Publique (RDC), École de Santé Publique de Kinshasa et ANICNS | Institut National de Santé Publique (RDC), École de Santé Publique de Kinshasa et ANICNS |
| hover text of the KSPH logo | Kinshasa School of Public Health | École de Santé Publique de Kinshasa | École de Santé Publique de Kinshasa |
| hover text of the Insight Net logos | Insight Net centers ACCIDDA and epiENGAGE | Centres Insight Net ACCIDDA et epiENGAGE | Centres Insight Net ACCIDDA et epiENGAGE |
| hover text of the hubverse logo | Built with the hubverse data formats and tools | Construit avec les formats de données et les outils hubverse | Construit avec les formats de données et les outils hubverse |

## Panel layout

| Where | English | French | Example (French) |
|---|---|---|---|
| toolbar button opening the panel menu | Panels | Panneaux | Panneaux |
| panel name in the menu and button labels | Weekly chart | Graphique hebdomadaire | Graphique hebdomadaire |
| panel name in the menu and button labels | Trend / cumulative cases | Tendance / cas cumulés | Tendance / cas cumulés |
|  | Rt over time | Rt au fil du temps | Rt au fil du temps |
|  | Rt by location | Rt par zone géographique | Rt par zone géographique |
| panel name in the menu and button labels | Map | Carte | Carte |
| entry of the panel menu | Reset layout | Réinitialiser la disposition | Réinitialiser la disposition |
| entry of the panel menu | Copy link to this view | Copier le lien vers cette vue | Copier le lien vers cette vue |
| confirmation after copying | Link copied | Lien copié | Lien copié |
| hover text of the × button in a panel header | Hide: {name} | Masquer : {name} | Masquer : Carte |
| note shown when every panel is hidden | All panels are hidden. | Tous les panneaux sont masqués. | Tous les panneaux sont masqués. |
| button under that note | Show panels | Afficher les panneaux | Afficher les panneaux |
| hover text of the gutter between the charts and the map | Drag to resize the columns (double-click to reset) | Glisser pour redimensionner les colonnes (double-clic pour réinitialiser) | Glisser pour redimensionner les colonnes (double-clic pour réinitialiser) |
| hover text of the gutter between the two charts | Drag to resize the charts (double-click to reset) | Glisser pour redimensionner les graphiques (double-clic pour réinitialiser) | Glisser pour redimensionner les graphiques (double-clic pour réinitialiser) |

## Errors

| Where | English | French | Example (French) |
|---|---|---|---|
| red banner if the data files cannot be loaded | Failed to load dashboard data: {msg} | Échec du chargement des données du tableau de bord : {msg} | Échec du chargement des données du tableau de bord : data/manifest.json: 404 |

