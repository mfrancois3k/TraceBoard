"""Called by make.sh. The slanted letters of the maths font (U+1D434...) as an italic font of its own: a stands where a is typed. python3 italic.py in.ttf out.woff2"""
import sys
from fontTools import subset
from fontTools.ttLib import TTFont
t=TTFont(sys.argv[1]);c=t.getBestCmap();m={u:c[u] for u in [*range(0x20,0x7f),0xa0,0xd7,0x2212,0x2032] if u in c}
for a,b,n in ((0x41,0x1d434,26),(0x61,0x1d44e,26),(0x3b1,0x1d6fc,25)):
    for k in range(n):m[a+k]=c[0x210e if a+k==0x68 else b+k]
for k in t['cmap'].tables:k.cmap={u:g for u,g in m.items()} if k.isUnicode() and k.format in(4,12) else k.cmap
t['cmap'].tables=[k for k in t['cmap'].tables if k.isUnicode() and k.format in(4,12)]
o=subset.Options(layout_features=[],hinting=False,flavor='woff2',drop_tables=subset.Options().drop_tables+['MATH','GPOS','GSUB','GDEF'])
s=subset.Subsetter(o);s.populate(unicodes=list(m));s.subset(t);t.flavor='woff2';t.save(sys.argv[2])
