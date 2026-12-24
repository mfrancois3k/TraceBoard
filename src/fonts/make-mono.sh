#!/bin/sh
# mono.woff2 is a cut-down copy of JetBrains Mono 2.304 (SIL Open Font License, OFL-mono.txt), from github.com/JetBrains/JetBrainsMono, tag v2.304,
# fonts/variable/JetBrainsMono[wght].ttf: weights 400 to 700, for typed formulas and data, without its ligatures. Needs: pip install fonttools brotli.  sh make-mono.sh JetBrainsMono.ttf
set -e; D="$(dirname "$0")"; T="$(mktemp -d)"
fonttools varLib.instancer "$1" wght=400:700 -o "$T/m.ttf"
pyftsubset "$T/m.ttf" --unicodes="U+0020-007E,U+00A0-017F,U+0384-03CE,U+03D5,U+03F5,U+2013-2014,U+2018-201D,U+2026,U+2032,U+2070-2079,U+207A-207B,U+2080-2089,U+20AC,U+2190-2193,U+2212,U+2215,U+2217,U+2219,U+221A,U+221E,U+2248,U+2260,U+2264-2265,U+22C5" --layout-features=mark,mkmk,ccmp --no-hinting --desubroutinize --flavor=woff2 --output-file="$D/mono.woff2"
rm -r "$T"
