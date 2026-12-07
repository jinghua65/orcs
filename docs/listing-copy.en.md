# ORCS store listing copy (English) v1.0

> Organ replacement simulator · Dossier SUB-0117 / D4 · 2026-12-07 (matches product v3.8)
> Every figure is model output under illustrative parameters. Not a medical device; not clinical advice.
> This file is ready to paste: each block is final copy, not a draft.

---

## 1. Naming and fixed fields

| Field | Value | Note |
| --- | --- | --- |
| Store name | ORCS · Organ Simulator | Short, memorable, makes no outcome claim |
| Full name | Organ Replacement & Functional Compensation Simulator | Docs, reviews, copyright filing |
| Abbreviation | ORCS | Introduced after the full name on first use |
| Dossier | SUB-0117 / D4 | Printed in the footer and image corners for traceability |
| One-liner | Which organs to replace, in what order, how much function returns, and what ten years cost — as editable parameters and intervals, computed locally. | Answers "what it is", never "how good it is" |

### Three things this is not

- **Not a diagnostic tool.** Inputs are illustrative parameters; outputs are model intervals, not statements about any person.
- **Not a treatment plan.** It orders "which item first", not "whether to operate" — that belongs to clinicians and ethics committees.
- **Not a medical device.** No registration, no clinical validation, no quality system. Treating it as a device is a compliance incident, not a marketing choice.

### Pre-submission screening

| Check | How | Status |
| --- | --- | --- |
| Trademark screen | Search "ORCS" in class 9 (software) and class 44 (medical); first-pass only, not legal advice | To do |
| Store name collisions | Search the target store for "ORCS", "organ replacement" | To do |
| Acronym ambiguity | ORCS also appears in telecoms; always spell the full name before the acronym | Handled |

---

## 2. Three checkable promises

These three are the only substantive claims allowed in the long description. No adjectives beyond them.

| # | Promise | How a user verifies it | Where |
| --- | --- | --- | --- |
| 1 | Every number states its value, its basis of magnitude and its evidence grade (A registered / B multicentre / C single cohort / D estimate) | Open the parameter-source table in chapter 10 and check cell by cell, or download `docs/data/model-parameters.csv` (94 rows) | `/ #provPanel` |
| 2 | The single uncalibrated parameter (synergy coefficient k_c) comes with an upgrade threshold, not a hedge | Calibration page: reaching grade C needs roughly 60 cases (I² ≤ 50%); switching it off moves plan B from 9.95 to 8.98 years — 10% of the headline reading rests on that one cell | `/docs/kc-calibration.html` |
| 3 | Parameters have a replacement order; they are not "all equally important" | Sensitivity page: 52 parameters perturbed ±10%, ranked by impact × evidence uncertainty; EPI (grade D, 3.6%) ranks first | `/docs/sensitivity.html` |

> Wording discipline: you may write "checkable", "replaceable", "has a threshold". You may **not** write "validated", "clinically reliable" or "accurate prediction". The first is a statement of fact; the second is a guarantee this product has not earned.

## 3. Field limits across stores

| Field | Store | Limit | This package |
| --- | --- | --- | --- |
| Subtitle | App Store | 30 characters | 28 |
| Short description | Google Play | 80 characters | 77 |
| Promotional text | App Store | 170 characters | 164 |
| Full description | Both | 4000 characters | 1,535 |
| Keywords | App Store | 100 characters | 99 |
| What's new | Both | 500 characters | 250 |

> Count in characters, not bytes. Em dashes, multiplication signs and the ¥ symbol each count as one character but several bytes.

### Subtitle (App Store · 28 characters)

Organ replacement, auditable

### Short description (Google Play · 77 characters)

12 organs, 6 pathways: rollback, cost and risk, computed on device.

### Promotional text (App Store · 164 characters)

Change one slider and every reading recomputes: recovered function, immune load, ten-year cost, biological-age interval. All parameters are visible and replaceable.

### Full description (1,535 characters)

**The open question is not whether to operate. It is what is left afterwards.**

Organ replacement is usually argued as a single surgical decision, and the harder questions are skipped: how much function returns, what that function is worth in years, where the money goes, and which organ carries the risk.

**What it does: every step becomes a parameter.**

A fit matrix over 12 organ systems and 6 pathway classes. Six-dimension scoring — fit, immune load, access, durability, cost efficiency, evidence maturity. A multi-system synergy coefficient. A Monte Carlo interval from 500 draws. Ten-year total cost and incremental cost per rollback year. Move one slider and every reading recomputes; the same parameters always reproduce the same result.

**What it does not do.**

It is not about any individual, does not diagnose, does not predict lifespan, and excludes acute complications and graft failure. The synergy coefficient is currently uncalibrated and evidence maturity tops out at grade D. Everything is computed locally — no account, no upload, no analytics — and every figure is model output under illustrative parameters, not a basis for clinical decisions.

**Why the interface looks like an instrument panel.**

Because the argument is about assumptions, not slogans. Each reading carries its basis and grade; the sensitivity page ranks which parameters actually move the conclusion; the calibration page states the sample size needed before the synergy term could be called calibrated. Read the interval, not the point.

### Keywords (App Store · 99 characters)

organ replacement,biological age,health economics,decision support,simulation,transplant,cost model

### What's new (250 characters)

English interface added alongside Chinese, generated from one source so both languages show identical numbers. English docs hub and privacy policy added. Same model, same readings: 56.5 years, 9.9-year rollback, 1,236 (¥10k), immune load 33, grade D.

---

## 4. Screenshot captions (6 images, 1080×1920)

| # | Caption (EN) | What the frame shows |
| --- | --- | --- |
| 01 | One screen, five readings: age, rollback, cost, risk, grade | Hero with the 56.5 reading, the −9.9 delta and the four KPI cells |
| 02 | Twelve organs, and the markers behind each reserve figure | Organ bus table with reserve bars, decline rates and priority index |
| 03 | Six pathways per organ, scored on the same six dimensions | Pathway cards with fit grade, immune load, ten-year cost, durability |
| 04 | Change a slider, watch every reading recompute | Parameter panel, sensitivity bars, rollback composition |
| 05 | Ten years, with an 80% interval — not a single line | Trajectory chart with the uncertainty band and the three presets |
| 06 | A ranker that only orders inside your constraints | Constraint ranker plus sources and basis table |

> The English set is shipped: `assets/store/en/`, six 1080×1920 PNGs re-shot from the live `/en/` page by `tools/store/shoot-en.py`. The Chinese set in `assets/store/` stays as the zh listing's set — do not cross-submit either one, since shipping Chinese screenshots under an English listing (or the reverse) is the most common review rejection for bilingual apps.

---

## 5. Submission notes per store

| Store | Status | Note |
| --- | --- | --- |
| Web (PWA) | Ready | Installable, offline-capable, privacy page linked. Primary channel. |
| Google Play | Can submit | Category Health & Fitness, framed as reference/education. Data safety: no data collected, no data shared. English screenshot set ready (`assets/store/en/`). |
| App Store | Hold | Health-adjacent apps attract scrutiny; without a named medical reviewer the review risk outweighs the reach. |
| Mainland Android stores | Not recommended | Medical-adjacent category requires credentials this project does not hold. |

### Reviewer note (paste into the review field)

This app is a local calculator for organ-replacement sequencing. It collects no data, requires no account, and performs no diagnosis. All numbers are model output under illustrative parameters; the interface states "not a medical device" in the header, the footer and the privacy policy.

---

## 6. Compliance word list

| Do not write | Write instead |
| --- | --- |
| reverse ageing, rejuvenate, extend lifespan | biological-age rollback under the model |
| cure, treat, therapy, efficacy | recovered function, model estimate |
| validated, clinically proven | checkable, replaceable, has a threshold |
| replaces your doctor | supports a conversation with a clinician |
| accurate prediction, personalised forecast | interval under illustrative parameters |

> Chinese counterpart: `docs/listing-copy.md`. If a number in this file and a number in the product ever disagree, the product is right and this file is a defect.
