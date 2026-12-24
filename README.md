# Traceboard

A workbench for planning studies, checking data and running simulations. Everything on a chart can be touched and changed, and the answer follows live. Data stays on the device.

- **Library**: 34 live simulations in 8 subjects, plus 20 gain CV charts.
- **Plan**: how many areas a study needs, for a treatment effect or for finding dependence. Exact power, checked live against simulated studies.
- **Your data**: paste a table to test whether records in the same area move together (ICC with interval, design effect).
- **Sensitivity**, **Runs** and **Export** (picture, methods text, Python, R, LaTeX, CSV).

## Files

- `next/` is the finished site. Serve the folder and open it, for example `python3 -m http.server 8792 -d next`.
- `src/` holds the source: the untouched original page and the parts that improve it.
- `build.py` builds the site: `python3 build.py next/index.html`. When charts or tiles change, copy `src/tiles/` into `next/assets/`.
- `qa/` holds the browser tests (Playwright): `bash qa/all.sh results` runs every group. `qa/truth.py` works out the reference answers with SciPy.
- `audit/` is the design audit, with before and after pictures.

## Fonts

`src/fonts/inter.woff2` is a cut-down, changed copy of Inter Variable 4.0, Copyright 2016-2018 The Inter Project Authors, under the SIL Open Font License 1.1 (`src/fonts/OFL-inter.txt`): weights 400 to 800, Latin with accents, Greek, Cyrillic, signs and arrows. `src/fonts/make-inter.sh` makes it from the original. Names in other scripts use the reader's own font.


`src/fonts/traceboard-math.woff2` is a cut-down, changed copy of STIX Two Math 2.12, Copyright 2001-2021 The STIX Fonts Project Authors, under the SIL Open Font License 1.1 (`src/fonts/OFL-math.txt`). `src/fonts/make.sh` makes it, and the italic font with its slanted letters (`traceboard-math-italic.woff2`), from the original. `src/fonts/mono.woff2`, for typed formulas and data, is a cut-down, changed copy of JetBrains Mono 2.304, Copyright 2020 The JetBrains Mono Project Authors, under the SIL Open Font License 1.1 (`src/fonts/OFL-mono.txt`); `src/fonts/make-mono.sh` makes it. All are part of the page, so nothing is loaded from elsewhere.
