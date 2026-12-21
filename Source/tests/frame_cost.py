"""Launch against a local server. Python + Playwright Chromium only required for this QA script."""
from playwright.sync_api import sync_playwright
import sys
url=sys.argv[1]
err=[]
pw=sync_playwright().start()
options={'executable_path':sys.argv[2]} if len(sys.argv)>2 else {}
b=pw.chromium.launch(**options,args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
pg=b.new_page(viewport={'width':960,'height':540})
pg.set_default_timeout(65000)
pg.on('pageerror',lambda e:err.append(str(e)))
pg.on('console',lambda m:err.append(m.text) if m.type=='error' or 'Using CPU' in m.text or 'general terrain' in m.text else None)
ev=pg.evaluate
pg.goto(url)
pg.click('#zTab')
pg.click('#launch38')
pg.wait_for_url('**/play?room=*')
pg.fill('#name','QA')
pg.click('#joinform button')
pg.wait_for_function('!!state?.horde')
assert ev("MAP.name==='opera' && state.horde.wave.Shops[9].Y===7.2")
# Fixed fixtures isolate rendering from variable wave/spawn timing. GPU sync for timings only.
import base64
from statistics import median
from pathlib import Path
print(ev(Path(__file__).with_name('frame_fixture.js').read_text(encoding='utf-8')))
for label in ['foyer','empty','balcony','aisle','sweep']:
 ev('bench',label)
 rows=[ev('measure',i) for i in range(11)][4:]
 assert not any(r['error'] for r in rows)
 print(label,{k:round(median(r[k] for r in rows),2) for k in ('submit','total','draw','vert','bytes','marks')},rows[-1]['batches'][:20])
 if len(sys.argv)>3:
  png=ev("()=>{measure(11);return canvas.toDataURL()}")
  open(sys.argv[3]+label+'.png','wb').write(base64.b64decode(png.split(',')[1]))
print(err)
assert not err
b.close()
pw.stop()
