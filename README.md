# Orphadata Rare-Disease Explorer

Interactive, web-based explorer for [Orphadata](https://sciences.orphadata.com/), the open data release of the
Orphanet rare-disease knowledge base. It links diseases to their genes, clinical signs (HPO terms), medical
specialties, prevalence and age of onset.

BMI 706 visualization project, Group 7 (Haozhe Yao, Haolin Wan, Junhan Yang, Jerry Wan). **Final release v1.0.**

**Live app:** https://hyao8.github.io/706_prototype/ (served by GitHub Pages from `main`, which is the `v1.0` release)

## Releases

| Tag | What it is |
| --- | --- |
| [`v0.1`](https://github.com/hyao8/706_prototype/releases/tag/v0.1) | Step 4 prototype |
| [`v0.1.1`](https://github.com/hyao8/706_prototype/releases/tag/v0.1.1) | The prototype used in the user study (v0.1 with a summary bar strip and a bluer palette) |
| [`v1.0`](https://github.com/hyao8/706_prototype/releases/tag/v1.0) | Final version, revised after the user study |

Every release has the built site attached as a zip. The study tasks and their expected answers are in
[`docs/study_plan.md`](docs/study_plan.md); release notes are in [`docs/releases/`](docs/releases/).

## What it does

The header holds three page tabs (Overview, Disease, Gene), one search box for diseases, genes and clinical signs
(press `/` to jump to it) and a **Guide** button. The guide explains the pages, the colours and the scores, and has a
"Where to find…" table whose rows jump straight to the right view. A filter panel on the left is the same on every
page.

| Task (Step 2) | Where |
| --- | --- |
| T1 Specialties with the most disorders, and their overlap | Overview: specialty bars; "Which specialties overlap?" panel |
| T2 One disease's genes, signs, prevalence, age of onset | Disease: profile, with the source records behind the prevalence class |
| T3 A gene, all its diseases and their specialties | Gene: key facts, gene–disease graph (or matrix), specialty bars |
| T4 Filter diseases by clinical sign frequency | Filter panel: sign search and minimum frequency; Overview: ranked candidate list |
| T5 Compare the signs that distinguish related diseases | Disease: sign comparison matrix, opened with "Compare N diseases" |
| T6 Compare prevalence distributions across specialties | Overview: one 100% stacked bar per specialty, a "Missing prevalence" column and a details card per specialty |

Things that work the same way on every page:

- **Selection bar.** A bar under the header lists what is selected (specialty or exact combination of specialties,
  disease, comparison set, gene). Each item has a remove button, and the bar shows how many entries match the
  filters.
- **One selection for all views.** Clicking a specialty row opens its details card, scopes the summary and the
  candidate list, and fades the overlap rows that do not include it. Clicking an overlap row selects that exact
  combination. Ticking candidates fills the comparison matrix. Clicking a gene symbol anywhere opens the Gene page;
  clicking a disease opens its profile; clicking a specialty chip on the Disease or Gene page opens the Overview on
  that specialty's details.
- **Shareable address.** The page, the filters and the selection are written to the address bar. The browser's
  Back and Forward buttons step through the views, and a copied address reopens the same view.
- **Search everywhere.** Besides the header search, the filter panel has a labelled search for clinical signs, the
  empty Disease and Gene pages open with a search box, and the Gene page's gene list has its own search.
- **Keyboard.** Chart rows, overlap rows, graph nodes and list rows can be reached with Tab and activated with
  Enter or Space.

On the Overview, an **On this page** bar under the summary jumps to the three panels (specialties and prevalence,
overlaps, candidate list). When clinical signs are selected, the candidate list moves to the top of the page.

## Changes after the user study

Four participants (P1–P4) did the six study tasks on v0.1.1. The problems are ranked by how many participants
hit them and how much they slowed them down; the full analysis is in the process book.

| Problem (participants) | Change in v1.0 |
| --- | --- |
| Search boxes not found or too small (P1, P2, P3) | Larger white header search; labelled sign search in the filter panel; search boxes on the empty Disease and Gene pages and in the gene list; guide links that focus them |
| Minimum frequency control not found (P1, P3, P4) | The dropdown became an always-visible list of five levels with their percentages, repeated as buttons above the candidate list |
| Compare button at the bottom of the window not found (P2, P3) | "Compare N diseases" button in the candidate list header and a "Compare" column; the button opens the Disease page scrolled to the matrix |
| Parts of the Overview below the fold were missed (P1, P3) | "On this page" jump bar; candidate list first when signs are selected; 15 largest specialties by default instead of 35 |
| Share of missing prevalence hard to find, Disease tab tried first (P1, P2) | "Missing prevalence" column; a details card per specialty; specialty chips on other pages lead back to it |
| Overlap matrix hard to find and read (P1, P4) | A separate "Which specialties overlap?" panel: one labelled row per combination, a "How to read" line and one bar scale |
| Prevalence classes unclear (P1); icons small (P3) | "1–5 in 10,000 people" with a help tooltip and the basis of the class; larger icons |

## Run it locally

Requirements: [Node.js](https://nodejs.org/) 20 or newer. The processed data file is committed, so Python is not
needed just to run the app.

```bash
git clone https://github.com/hyao8/706_prototype.git
cd 706_prototype
git checkout v1.0   # optional: the final release (main currently points to the same version)
npm ci              # installs the exact versions in package-lock.json
npm run dev         # dev server on http://localhost:5173
```

`npm run build` writes the static site to `dist/`; `npm run preview` serves that build.

## Rebuild the data (optional)

`public/data/orphadata.json` is generated from the Orphadata XML files. The raw XML is not committed (`data/` is
git-ignored); the download script fetches it. To regenerate the JSON you need Python 3.10+.

```bash
python -m venv .venv
.venv/Scripts/python -m pip install -r requirements.txt    # macOS/Linux: .venv/bin/python
.venv/Scripts/python scripts/download_data.py              # about 200 MB of XML into data/raw/ (git-ignored)
.venv/Scripts/python scripts/build_data.py                 # writes public/data/orphadata.json (about 4.6 MB)
```

The pipeline uses the full dataset, with no sampling: 10,101 active entities (6,659 disorders, 2,264 groups,
1,178 subtypes), 4,623 genes with 8,503 disease–gene links, and 8,758 HPO signs with 116,664 disease–sign
annotations. Inactive entities are dropped.

## Architecture

```
Orphadata XML (6 products + 35 classification files)
   |  scripts/download_data.py      download into data/raw/
   v
scripts/build_data.py               parse with lxml, keep the needed fields, join on ORPHAcode
   v
public/data/orphadata.json          one compact file: diseases, genes, signs, specialties, vocabularies
   v
src/data.js                         load once, build indices; filtering, scoring, search
   v
src/state.js                        one shared state; views read it and write to it through update()
   v
src/url.js                          writes the state to the address (#page?key=value) and reads it back
src/main.js                         shell (header, search, selection bar, guide); redraws the current page
src/filters.js                      left filter panel
src/views/overview.js               summary, jump bar, specialty panel with details card, overlap panel, candidate list
src/views/disease.js                disease profile, sign comparison matrix
src/views/gene.js                   ranked genes, bipartite graph / matrix, specialty bars
src/util.js                         DOM helper, icons, tooltip, autocomplete, colour scales, scrolling
```

- **No server.** The processed data is about 1 MB gzipped, so the browser loads all of it once and filters in
  memory. A filter change re-filters all 10,101 entities and redraws the page within two animation frames.
- **How the views are linked.** There is one shared state object (`src/state.js`): filters (signs, minimum
  frequency, classification level, onset, inheritance, prevalence class, data completeness) and selections
  (specialty or exact specialty combination, focused disease, comparison set, focused gene). A view never talks to
  another view. It calls `update()`, and every visible view is redrawn from the new state. A view can also ask the
  shell to scroll to a section after the next redraw (`requestScroll()`), which is how "Compare N diseases" lands
  on the comparison matrix.
- **What is shown at once.** All counts, percentages and scores are computed on the full data. Some lists are cut
  for reading, never for speed, and each says so: the 15 largest specialties (all 35 on request), the 12 largest
  overlap combinations (with the share they cover), 50 candidates at a time, the 40 most-linked genes, the 14
  genes that share the most diseases in the gene graph, and as many of the most telling signs as fit the width of
  the comparison matrix (31 on a 1440 px window; all on request).
- **Stack.** Plain JavaScript (ES modules), [D3](https://d3js.org/) for scales and SVG, [Vite](https://vite.dev/)
  as the build tool. Deployed as a static site by `.github/workflows/deploy.yml` on every push to `main`.
  Pushing a `v*` tag runs `.github/workflows/release.yml`, which builds the site and publishes a GitHub Release
  with the built site attached.

## Design decisions worth knowing

- **Multi-specialty diseases.** By default each disease is counted once, under its preferential specialty
  (Orphanet linearisation). A toggle counts it in every specialty it belongs to, and the overlap panel counts the
  disorders in each exact combination of specialties. In this release 89.8% of disorders belong to more than one of
  the 35 classifications (the 67.7% quoted in Step 2 comes from the literature, on an earlier release).
- **Missing is not zero.** Prevalence has two explicit missing states: *Unknown* (records exist, none gives a
  class) and *No record*. A mean value of 0 in the source means "class only" and is never plotted as zero. A disease
  without sign annotations is labelled as missing data in the matrix, and an empty cell means "not annotated".
- **Representative prevalence class.** One class per disease: point prevalence first, then prevalence at birth,
  then lifetime prevalence; Worldwide before Europe before other regions; validated records first. The basis and
  all source records are shown on the disease profile.
- **Sign score.** Score = sum of frequency weights of the matched signs ÷ number of signs asked for. Weights are
  the midpoints of the HPO frequency classes (Obligate 1, Very frequent 0.9, Frequent 0.55, Occasional 0.17,
  Very rare 0.025). The score, the matched count and one shaded square per sign are shown next to every candidate.
- **Colour.** 35 specialties are too many for colour, so colour is used only for selection (orange), sign frequency
  (blue ramp) and prevalence class (viridis). Missing data is grey. The rest of the interface is neutral.
- **State in the address.** The address holds the state (`#gene?gene=FBN1&d=558&signs=...`), so a link reopens an
  exact view, and Back undoes the last navigation step.

## Known limitations

- Grouping clinical signs by body system (planned in Step 3) is not implemented.
- Functional consequences are not used, and prevalence geography is only listed in the profile's source records.
- Designed for desktop screens of 1280 px and wider. Narrower screens get a stacked layout that works but was
  not tuned.

## Third-party libraries

| Library | Version | License | Used for |
| --- | --- | --- | --- |
| [d3](https://github.com/d3/d3) | 7.9.2 | ISC | scales, SVG rendering |
| [@fontsource-variable/inter](https://github.com/fontsource/font-files) | 5.3.0 | OFL-1.1 | the Inter typeface, bundled with the app (no font CDN) |
| [vite](https://github.com/vitejs/vite) | 8.3.8 | MIT | dev server and build (dev dependency) |
| [lxml](https://github.com/lxml/lxml) | 6.1.3 | BSD-3-Clause | XML parsing in the data pipeline |

Exact versions of all transitive JavaScript dependencies are pinned in `package-lock.json`; the Python
dependency is pinned in `requirements.txt`.

## Data and attribution

Orphadata Science: Free access data from Orphanet. © INSERM 1999. Available on https://sciences.orphadata.com/.
Data version July 2026 (source files extracted 2026-06-23). Licensed under
[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The processed file in `public/data/` is a derived,
reduced copy of that data.

## AI use statement

Claude Code (Anthropic) was used to write and revise the code: model Claude Fable 5.2 for the prototype (v0.1,
v0.1.1) and Claude Opus 5.5 for the final release (v1.0). It also captured the screenshots and drafted the process
book from the team's sketches, study notes and earlier process book steps. The design decisions, the sketches and
the user study sessions are the team's own. No agent instruction files (`CLAUDE.md`, `AGENTS.md`) were used.

## License

Code: MIT (see `LICENSE`). Data: CC BY 4.0, see above.
