"""Called by make.sh. Three changes to the root: a smaller sign for a single letter, so that it does not hang far below the line, tall signs
in one piece, because Chromium leaves a gap between the bar and a sign made of parts, and a bar of 52 units instead of 68, because it draws the bar half its
thickness above the sign. python3 roots.py font.woff2"""
import sys,copy
from fontTools.ttLib import TTFont
from fontTools.pens.ttGlyphPen import TTGlyphPen
from fontTools.pens.transformPen import TransformPen
from fontTools.ttLib.tables.otTables import MathGlyphVariantRecord
t=TTFont(sys.argv[1]);g=t['glyf'];h=t['hmtx'];V=t['MATH'].table.MathVariants
con=V.VertGlyphConstruction[V.VertGlyphCoverage.glyphs.index('radical')];R=con.MathGlyphVariantRecord
g['radical'].expand(g);mid=copy.deepcopy(g['radical']);t.setGlyphOrder(t.getGlyphOrder()+['radical.mid']);g['radical.mid']=mid;h['radical.mid']=h['radical']
def scale(n,sx,sy):
    q=g[n];q.expand(g);assert q.numberOfContours>0;q.coordinates.transform(((sx,0),(0,sy)));q.coordinates.toInt();q.recalcBounds(g);h[n]=(round(h[n][0]*sx),q.xMin)
scale('radical',.86,.78);R[0].AdvanceMeasurement=round(1188*.78)
r=MathGlyphVariantRecord();r.VariantGlyph='radical.mid';r.AdvanceMeasurement=1188;R.insert(1,r);foot,stem,head=[p.glyph for p in con.GlyphAssembly.PartRecords];x0,x1=g[stem].xMin,g[stem].xMax
for tall in range(3300,9400,400):
    n='radical.%d'%tall;pen=TTGlyphPen(None);top=tall-265
    for part,dy in ((foot,-265-g[foot].yMin),(head,top-g[head].yMax)):g[part].draw(TransformPen(pen,(1,0,0,1,0,dy)),g)
    pen.moveTo((x0,1500));pen.lineTo((x0,top-300));pen.lineTo((x1,top-300));pen.lineTo((x1,1500));pen.closePath()
    t.setGlyphOrder(t.getGlyphOrder()+[n]);g[n]=pen.glyph();g[n].recalcBounds(g);h[n]=(h[foot][0],g[n].xMin)
    r=MathGlyphVariantRecord();r.VariantGlyph=n;r.AdvanceMeasurement=tall;R.append(r)
con.VariantCount=len(R)
t['MATH'].table.MathConstants.RadicalRuleThickness.Value=52
t.save(sys.argv[1])
