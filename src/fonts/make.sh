#!/bin/sh
# traceboard-math.woff2 is a cut-down copy of STIX Two Math 2.12 (SIL Open Font License, OFL-math.txt), from npm @expo-google-fonts/stix-two-math 0.4.0.
# It keeps the MATH table with every size of the root and the brackets. Needs: pip install fonttools brotli.  sh make.sh STIXTwoMath_400Regular.ttf
pyftsubset "$1" --unicodes="U+0020-0021,U+0028-0029,U+002B-003A,U+003D,U+0041-005A,U+005F,U+0061-007A,U+007C,U+00A0,U+00B0,U+00B5,U+00B7,U+00D7,U+0394,U+03A3,U+03A9,U+03B1-03C9,U+03F5,U+2009,U+200A,U+2061-2063,U+210E,U+2212,U+2215,U+221A,U+221E,U+1D434-1D467,U+1D6E2-1D71B" --layout-features="" --drop-tables+=GPOS,GDEF --no-hinting --desubroutinize --flavor=woff2 --output-file="$(dirname "$0")/traceboard-math.woff2"
python3 "$(dirname "$0")/roots.py" "$(dirname "$0")/traceboard-math.woff2"
