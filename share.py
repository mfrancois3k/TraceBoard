#!/usr/bin/env python3
"""Share build: same page, without the old host's script allow-list (the new host sets its own)."""
import re,pathlib,shutil
R=pathlib.Path(__file__).parent;s=(R/'next/index.html').read_text()
s,n=re.subn(r'<meta http-equiv="Content-Security-Policy"[^>]*>','',s,flags=re.I);assert n==1
s,n=re.subn(r'(<title>[^<]*</title>)',r'\1\n<meta name="claude:search" content="Traceboard: an interactive workbench for researchers and statisticians. A library of 34 live simulations and 54 formulas you can simulate and combine by subject, a study planner with exact power, a dependence test for your own data, sensitivity, saved runs and export to Python, R and LaTeX. Touch any number and the answer changes.">',s,count=1);assert n==1
(R/'share').mkdir(exist_ok=True);(R/'share/index.html').write_text(s);shutil.copytree(R/'next/assets',R/'share/assets',dirs_exist_ok=True);print(len(s))
