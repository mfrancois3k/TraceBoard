#!/bin/sh
# inter.woff2 is a cut-down copy of Inter Variable 4.0 (SIL Open Font License, OFL-inter.txt), from npm inter-ui 4.0.0, variable/InterVariable.woff2.
# Weights 400 to 800 at the text size (opsz 14); widths equal those of the static Inter 4.0 files. Latin with accents (also Vietnamese), Greek, Cyrillic,
# super- and subscripts, signs, arrows. Needs: pip install fonttools brotli.  sh make-inter.sh InterVariable.woff2
set -e; D="$(dirname "$0")"; T="$(mktemp -d)"
fonttools varLib.instancer "$1" opsz=14 wght=400:800 -o "$T/i.ttf"
pyftsubset "$T/i.ttf" --unicodes="U+0020-007E,U+00A0-017F,U+018F,U+01A0-01A1,U+01AF-01B0,U+01CD-01DC,U+0218-021B,U+0259,U+02B0-02B8,U+02BC,U+02C6,U+02DA,U+02DC,U+02E3,U+0300-0304,U+0307-030C,U+031B,U+0323,U+0327-0328,U+0384-038A,U+038C,U+038E-03A1,U+03A3-03CE,U+03D1,U+03D5,U+03F5,U+0400-045F,U+0490-0491,U+1E00-1E99,U+1EA0-1EF9,U+2002-200A,U+2010-2015,U+2018-201E,U+2020-2022,U+2026,U+202F,U+2030,U+2032-2033,U+2039-203A,U+2044,U+2070-209C,U+20AC,U+2122,U+2126,U+212B,U+2150-215E,U+2190-2199,U+21D0-21D4,U+2202,U+2206,U+220F,U+2211-2212,U+2215-221A,U+221E,U+2223,U+222B,U+2248,U+2260-2261,U+2264-2265,U+22C5,U+2303-2304,U+25A1,U+25CF,U+2713" --layout-features=kern,mark,mkmk,ccmp,locl,calt,tnum,frac --no-hinting --desubroutinize --flavor=woff2 --output-file="$D/inter.woff2"
rm -r "$T"
