#!/bin/bash
# all groups, three at a time; prints failures and a count
O=$1; mkdir -p "$O"; shift; G=${@:-0 1 2 3 4 5 6 7 8 9 10 11 12 13 14 15 16 17 18 19 20 21 22 23 24 25 26 27 28 29 30 31 32 33 34 35 36 37 38 39 40 41 42 43 44 45 46 47 48 49 50 51 52 53 54 55 56 57}
echo $G | tr ' ' '\n' | xargs -P 3 -I{} sh -c "timeout 170 node qa/proof.cjs {} $O/{}.json > $O/{}.txt 2>&1"
cat $O/*.txt | grep -v ^PASS; echo "$(cat $O/*.txt | grep -c ^PASS) passed"
