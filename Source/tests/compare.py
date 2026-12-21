"""Compare two running hosts using identical scenes in alternating order.
Usage: python tests/compare.py URL_A URL_B [path-to-chromium] [repetitions]
"""
from pathlib import Path
import sys
from statistics import median
from playwright.sync_api import sync_playwright

fixture=Path(__file__).with_name("frame_fixture.js").read_text(encoding="utf-8")
options={'executable_path':sys.argv[3]} if len(sys.argv)>3 else {}
reps=int(sys.argv[4]) if len(sys.argv)>4 else 2
errors=[]
with sync_playwright() as pw:
    b=pw.chromium.launch(**options,args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
    pages=[]
    for url in sys.argv[1:3]:
        page=b.new_page(viewport={'width':960,'height':540})
        page.on('pageerror',lambda e:errors.append(str(e)))
        page.set_default_timeout(60000)
        page.goto(url)
        page.click('#zTab')
        page.click('#launch38')
        page.wait_for_url('**/play?room=*')
        page.fill('#name','QA')
        page.click('#joinform button')
        page.wait_for_function('!!state?.horde')
        page.evaluate(fixture)
        page.evaluate("""()=>{
          window.measureBlock=name=>{
            bench(name);canvas.width=960;canvas.height=540;
            const rows=[];
            for(let i=0;i<11;i++){
             const r=measure(i);
             if(r.error||postFailed)throw Error('GPU or postprocess error');
             if(i>3)rows.push(r)
            }
            return rows
          }
        }""")
        print(url,page.evaluate("""[staticCount,terrain.removed,!!terrain.multi,terrain.indices?.BYTES_PER_ELEMENT,
              gl.getContextAttributes().antialias,typeof activeAA==='undefined'?'legacy':activeAA]"""))
        pages.append(page)
    for name in ['sweep','balcony','aisle']:
        values=[[],[]]
        for turn in range(reps):
            for j in ([0,1] if turn%2==0 else [1,0]):
                values[j]+=pages[j].evaluate('measureBlock',name)
        for label,rows in zip(['A','B'],values):
            print(name,label,{field:round(median(r[field] for r in rows),2) for field in ('submit','total','draw','vert','bytes')})
    assert not errors,errors
    b.close()
