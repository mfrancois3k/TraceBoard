#!/usr/bin/env python3
"""Share build: same page, without the old host's script allow-list (the new host sets its own)."""
import re,pathlib,shutil
R=pathlib.Path(__file__).parent;s=(R/'next/index.html').read_text()
s,n=re.subn(r'<meta http-equiv="Content-Security-Policy"[^>]*>','',s,flags=re.I);assert n==1
s,n=re.subn(r'(<title>[^<]*</title>)',r'\1\n<meta name="claude:search" content="Traceboard: an interactive statistics workspace about gain and matrices. Open seven views, tune each chart with small control tabs beside it, and watch the numbers and charts change live. Includes a chart gallery, a batch explorer and a scroll-driven stack of cards.">',s,count=1);assert n==1
(R/'share').mkdir(exist_ok=True);(R/'share/index.html').write_text(s);shutil.copytree(R/'next/assets',R/'share/assets',dirs_exist_ok=True);print(len(s))
