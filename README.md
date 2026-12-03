# Orphadata Rare-Disease Explorer

An interactive web tool for [Orphadata](https://sciences.orphadata.com/), the open data release of the Orphanet
rare-disease knowledge base. It links about ten thousand rare diseases to their genes, clinical signs (HPO terms),
medical specialties, prevalence and age of onset, and lets researchers move between an overview of all diseases,
one disease, and one gene.

BMI 706 visualization project, Group 7: Haozhe Yao, Haolin Wan, Junhan Yang, Jerry Wan.

| | |
| --- | --- |
| Live app | https://hyao8.github.io/706_prototype/ (serves the final release, `v1.0`) |
| Process book | [`docs/processbook/processbook.pdf`](docs/processbook/processbook.pdf) (LaTeX source next to it) |
| Data | Orphadata Science, July 2026 release, full dataset, CC BY 4.0 |

## Releases

| Tag | What it is |
| --- | --- |
| [`v0.1`](https://github.com/hyao8/706_prototype/releases/tag/v0.1) | Step 4 prototype (16 Nov 2026) |
| [`v0.1.1`](https://github.com/hyao8/706_prototype/releases/tag/v0.1.1) | The prototype used in the user study (18 Nov 2026): v0.1 with a summary bar strip and a bluer palette |
| [`v1.0`](https://github.com/hyao8/706_prototype/releases/tag/v1.0) | Final version, revised after the user study (December 2026) |

Each release has the built site attached as a zip, which any static file server can serve. Release notes are in
[`docs/releases/`](docs/releases/). Commits on `main` after `v1.0` change only the documentation (process book,
README); the application code on `main` is the same as in `v1.0`.

## What it does

The header holds three page tabs (Overview, Disease, Gene), one search box for diseases, genes and clinical signs
(press `/` to jump to it) and a **Guide** button. The guide explains the pages, the colours and the scores, and has a
"Where to find…" table whose rows jump to the right view. A filter panel on the left is the same on every page:
clinical signs with a minimum frequency, classification level, age of onset, inheritance, prevalence class and data
completeness, plus an example query (three Marfan-like signs).

All six tasks from Step 2 are supported:

| Task | Where it is answered |
| --- | --- |
| T1 Which specialties have the most disorders, and how do they overlap? | Overview: specialty bars (each disorder counted once, or in every specialty it belongs to); "Which specialties overlap?" panel, one row per exact combination |
| T2 One disease's genes, clinical signs, prevalence and age of onset | Disease: key facts, profile on ordinal scales, and the source records behind the prevalence class |
| T3 A gene, all its diseases and their specialties | Gene: key facts, gene–disease graph (or matrix view), specialty bars, related genes |
| T4 Filter diseases by clinical sign frequency | Filter panel: sign search and minimum frequency; Overview: candidate list ranked by an explained score |
| T5 Compare the clinical signs that distinguish related diseases | Disease: sign comparison matrix, columns ordered by how well they separate the rows, genes next to each row |
| T6 Compare prevalence distributions across specialties | Overview: one 100% stacked bar per specialty, a "Missing prevalence" column and a details card per specialty |

The views are coordinated: one selection is shared by every view on every page.

| Action | Reflected in |
| --- | --- |
| Click a specialty row | Details card under the row; summary and candidate list scoped to that specialty; overlap rows without it faded; selection bar |
| Click an overlap row | That exact combination selected; its specialty rows marked; the candidate list shows its disorders |
| Add a clinical sign or change the minimum frequency | Candidate ranking and squares, summary, matching bars in the specialty panel, overlap counts, comparison matrix columns |
| Change any other filter | Every view on every page, and the match count in the selection bar |
| Tick candidates | Compare tray and the "Compare N diseases" button; rows of the comparison matrix |
| Hover a node in the gene graph | Its links highlighted, the rest dimmed |
| Click a disease, a gene symbol or a specialty chip anywhere | Disease page, Gene page, or the Overview with that specialty's details card |
| Back / Forward, or open a copied link | The previous or shared view, with its filters and selection |

A selection bar under the header always lists what is selected (specialty or combination, disease, comparison set,
gene), each item with a remove button, and how many entries match the filters. Chart rows, overlap rows, graph nodes
and list rows can be reached with Tab and activated with Enter or Space.

## Install and run from a clean clone

Requirements: [Node.js](https://nodejs.org/) 20.19 or newer (or 22.12 or newer), which Vite 8 needs. The processed
data file is committed, so Python is not needed to run the app.

```bash
git clone https://github.com/hyao8/706_prototype.git
cd 706_prototype
git checkout v1.0   # optional: the final release
npm ci              # installs the exact versions pinned in package-lock.json
npm run dev         # dev server on http://localhost:5173
```

`npm run build` writes the static site to `dist/`, and `npm run preview` serves that build on
http://localhost:4173. The build uses relative paths, so `dist/` works from any sub-path.

## Data: how to obtain and prepare it

The app reads one file, `public/data/orphadata.json` (4.6 MB, 1.1 MB gzipped), which is committed. It is built from
the Orphadata XML files, which are not committed: `data/raw/` is git-ignored and a script downloads them. To rebuild
the JSON you need Python 3.10 or newer; the one dependency, lxml, is pinned in `requirements.txt`.

```bash
python -m venv .venv
.venv/Scripts/python -m pip install -r requirements.txt   # macOS/Linux: .venv/bin/python
.venv/Scripts/python scripts/download_data.py             # about 200 MB of XML into data/raw/; --force re-downloads
.venv/Scripts/python scripts/build_data.py                # writes public/data/orphadata.json
```

`download_data.py` fetches 41 files from `https://www.orphadata.com/data/xml/`: nomenclature (product 1), HPO
clinical signs (product 4), genes (product 6), linearisation (product 7), prevalence and natural history
(product 9), and the 35 classification hierarchies (product 3). These addresses always serve the current Orphadata
release, which is published each July and December, so a rebuild after December 2026 gives slightly different
counts from the ones below.

The committed file is the July 2026 release (source files extracted 2026-06-23), with no sampling: 10,101 active
entities (6,659 disorders, 2,264 groups, 1,178 subtypes), 4,623 genes with 8,503 disease–gene links, 8,758 HPO signs
with 116,664 disease–sign annotations, 35 specialty classifications and 17,108 prevalence records. Inactive entities
are dropped.

## Architecture

```
Build time (Python, once per Orphadata release)
  Orphadata XML (6 products + 35 classification files)
     |  scripts/download_data.py      download into data/raw/ (git-ignored)
     v
  scripts/build_data.py               parse with lxml, keep the fields the tasks need, join on the ORPHAcode
     v
  public/data/orphadata.json          one compact file: diseases, genes, signs, specialties, vocabularies

Run time (in the browser, no server)
  src/data.js                         load the file once, build indices; filtering, sign score, search
  src/state.js                        one shared state, with update() and subscribe()
  src/url.js                          mirrors the state in the address (#page?key=value) and reads it back
  src/main.js                         shell (header, search, selection bar, guide); redraws the current page
  src/filters.js                      left filter panel
  src/views/overview.js               summary, jump bar, specialty panel with details card, overlap panel, candidate list
  src/views/disease.js                disease profile, sign comparison matrix
  src/views/gene.js                   ranked genes, gene–disease graph or matrix, specialty bars
  src/util.js                         DOM helper, icons, tooltip, autocomplete, colour scales, scrolling
  src/style.css                       all styles
```

- **Data flow.** The pipeline only selects fields and joins the Orphadata products on the ORPHAcode. All aggregation
  happens in the browser: `data.js` loads the JSON once, builds indices for genes, signs and specialties, and
  answers the views' queries (filtering, the candidate score, search).
- **How the views are linked.** There is one shared state object (`src/state.js`) holding the filters (signs,
  minimum frequency, classification level, onset, inheritance, prevalence class, data completeness) and the
  selection (specialty or exact combination of specialties, focused disease, comparison set, focused gene). A view
  never calls another view. It calls `update()`, and `main.js` redraws the current page from the new state. A view
  can also ask the shell to scroll to a section after the next redraw (`requestScroll()`), which is how
  "Compare N diseases" lands on the comparison matrix. `url.js` writes the state to the address, so Back undoes the
  last step and a copied link reopens the same view.
- **Full dataset.** A filter change re-filters all 10,101 entities, re-scores the candidates and redraws the page
  within two animation frames, so nothing is sampled or pre-aggregated for speed. Some lists are cut for reading,
  never for speed, and each cut is labelled with a way to see the rest: the 15 largest specialties (all 35 on
  request), the 12 largest of 1,092 specialty combinations (with the share of disorders they cover), 50 candidates
  at a time, the 40 most-linked genes as an entry list (any gene can be searched), the focused gene and the 14 genes
  that share the most diseases with it in the gene graph, and as many of the most telling signs as fit the width of
  the comparison matrix.
- **Deployment.** `.github/workflows/deploy.yml` builds the site and publishes it to GitHub Pages on every push to
  `main`. Pushing a `v*` tag runs `.github/workflows/release.yml`, which builds the site and publishes a GitHub
  Release with the built site attached, using `docs/releases/<tag>.md` as the notes when that file exists.

## Design decisions

- **Overlapping specialties.** 89.8% of disorders belong to more than one of the 35 classifications. By default each
  disorder is counted once, under its main (preferential) specialty from the Orphanet linearisation. A toggle on the
  Overview counts it in every specialty it belongs to, and the overlap panel counts disorders in exactly one
  combination of specialties.
- **Missing is not zero.** Prevalence has two explicit grey states: *Unknown* (records exist, none gives a class) and
  *No record*. A mean value of 0 in the source means "class only" and is never plotted as zero. In the comparison
  matrix, "not annotated" (empty) is distinct from "excluded" (×).
- **Representative prevalence class.** One class per disease: point prevalence first, then prevalence at birth, then
  lifetime prevalence; Worldwide before Europe before other regions; validated records first. The basis and all
  source records are shown on the disease profile.
- **Sign score.** Score = sum of the frequency weights of the matched signs ÷ number of signs asked for. Weights are
  the midpoints of the HPO frequency classes (Obligate 1, Very frequent 0.9, Frequent 0.55, Occasional 0.17,
  Very rare 0.025). The formula is printed above the candidate list, and each candidate shows its matched count and
  one shaded square per sign.
- **Colour.** 35 specialties are too many for colour, so colour is used only for selection (orange), sign frequency
  (one blue ramp) and prevalence class (viridis, ordered and colour-blind safe). Missing data is grey. Specialties are
  told apart by position and labels.
- **Encodings.** Bars on a common scale starting at zero, dots and matrices; no pies or radial layouts.

## Changes after the user study

Four participants (P1–P4) did six tasks on `v0.1.1` in think-aloud sessions. Problems were ranked by the number of
participants who hit them times their severity; the full study, the findings per task and before/after screenshots
are in the process book.

| Problem (participants) | Change in `v1.0` |
| --- | --- |
| Minimum-frequency control not found or hard to use (P1, P3, P4) | The dropdown became an always-visible list of the five levels with their percentages, repeated as buttons above the candidate list |
| Search boxes not found or too small (P1, P2, P3) | Larger white header search; labelled sign search in the filter panel; search boxes on the empty Disease and Gene pages and in the gene list; guide links that focus them |
| Compare button at the bottom of the window not found (P2, P3) | "Compare N diseases" button in the candidate list header and a "Compare" column; the button opens the Disease page scrolled to the matrix |
| Share of missing prevalence not found; Disease page tried first (P1, P2) | "Missing prevalence" column; a details card per specialty; specialty chips on other pages lead back to it |
| Content below the fold missed (P1, P3) | "On this page" jump bar; candidate list first when signs are selected; 15 largest specialties by default |
| Overlap matrix hard to find and read (P1, P4) | A separate "Which specialties overlap?" panel: one labelled row per combination, a "How to read" line and one bar scale |
| Overview too dense (P1) | Split into three titled panels |
| Prevalence classes unclear (P1); icons too small (P3) | "1–5 in 10,000 people" with a help tooltip and the basis of the class; larger icons |

## Known limitations

- Grouping clinical signs by body system (planned in Step 3) is not implemented.
- Functional consequences (activity limitations and severity) are not used, and prevalence geography is only listed
  in the profile's source records.
- Designed for desktop screens 1280 px and wider. Narrower screens get a stacked layout that works but was not tuned,
  and the charts have no text alternatives for screen readers yet.

## Repository layout

```
.github/workflows/   deploy.yml (GitHub Pages), release.yml (GitHub Release on a v* tag)
docs/processbook/    process book: processbook.tex, figures/, processbook.pdf (build with latexmk -pdf)
docs/releases/       release notes per tag
docs/study_plan.md   study plan with the six tasks and their expected answers
public/data/         orphadata.json, the processed data the app loads
scripts/             download_data.py, build_data.py (data pipeline)
src/                 the application (see Architecture)
index.html           page shell and loading screen
```

## Third-party libraries

All are open source.

| Library | Version | License | Used for |
| --- | --- | --- | --- |
| [d3](https://github.com/d3/d3) | 7.9.2 | ISC | scales, SVG rendering |
| [@fontsource-variable/inter](https://github.com/fontsource/font-files) | 5.3.0 | OFL-1.1 | the Inter typeface, bundled with the app (no font CDN) |
| [vite](https://github.com/vitejs/vite) | 8.3.8 | MIT | dev server and build (dev dependency) |
| [lxml](https://github.com/lxml/lxml) | 6.1.3 | BSD-3-Clause | XML parsing in the data pipeline |

Exact versions of all transitive JavaScript dependencies are pinned in `package-lock.json`; the Python dependency is
pinned in `requirements.txt`.

## Data and attribution

Orphadata Science: Free access data from Orphanet. © INSERM 1999. Available on https://sciences.orphadata.com/.
Data version July 2026. Licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The processed file
in `public/data/` is a derived, reduced copy of that data.

## AI use statement

We used one AI tool, Claude Code (Anthropic), to help write the code: the application, the data pipeline and the
deployment workflows. Model Claude Fable 5.2 was used for the prototype (`v0.1`, `v0.1.1`) and Claude Opus 5.5 for
the final release (`v1.0`).

## License

Code: MIT (see `LICENSE`). Data: CC BY 4.0, see above.
