# Traceboard

An interactive lab for gain CV: matrices, simulations and charts you can change live.

- `next/` is the finished site. Serve the folder and open it, for example `python3 -m http.server 8792 -d next`.
- `src/` holds the source: the untouched original page and the parts that improve it.
- `build.py` builds the site: `python3 build.py next/index.html`. When charts or tiles change, copy `src/tiles/` into `next/assets/`.
- `qa/` holds the browser tests (Playwright): `node qa/proof.cjs 0`.
- `audit/` is the design audit, with before and after pictures.
