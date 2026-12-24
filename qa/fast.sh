#!/bin/bash
# every group: the animation-timing ones first and alone, then the rest three at a time
O=$1; rm -f "$O"/*.txt; mkdir -p "$O"; N=$(node qa/proof.cjs 99 | grep -o '[0-9]*$')
for g in 0 9 12 25; do timeout 170 node qa/proof.cjs $g > "$O/$g.txt" 2>&1; done
(echo 47; echo 50; echo 55; echo 43; seq 0 $N | grep -vx '0\|9\|12\|25\|43\|47\|50\|55') | xargs -P 3 -I{} sh -c "timeout 2400 node qa/proof.cjs {} > $O/{}.txt 2>&1"
cat "$O"/*.txt | grep -v ^PASS; for g in $(seq 0 $N); do grep -q ^PASS "$O/$g.txt" || echo "group $g gave no result"; done; echo "$(cat "$O"/*.txt | grep -c ^PASS) passed in $((N+1)) groups"
