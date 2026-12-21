from playwright.sync_api import sync_playwright
from pathlib import Path
import base64,sys
root=Path(__file__).resolve().parents[1]/'public'; out=Path(sys.argv[1]) if len(sys.argv)>1 else Path('.')
html=(root/'index.html').read_text().split('<script>')[0]+'</body></html>'
html=html.replace('<link rel="stylesheet" href="/style.css"><link rel="stylesheet" href="/theme.css">','<style>'+ (root/'style.css').read_text()+(root/'theme.css').read_text()+'</style>')
s=(root/'client.js').read_text(); code=s[s.index('const voteMaps='):s.index("$('finaleLeave').onclick")]
import json
images={f.stem[5:]:'data:image/jpeg;base64,'+base64.b64encode(f.read_bytes()).decode() for f in root.glob('vote-*.jpg')}
code=s[s.index('function hsPercent('):s.index('function renderScore()')]+'const testImages='+json.dumps(images)+';'+code.replace("img.src='/vote-'+id+'.jpg'","img.src=testImages[id]")
with sync_playwright() as p:
 b=p.chromium.launch(executable_path='/usr/bin/chromium',headless=True,args=['--no-sandbox','--disable-dev-shm-usage']); page=b.new_page(viewport={'width':1366,'height':650}); errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
 page.set_content(html);page.add_script_tag(content="""const $=id=>document.getElementById(id),text=(id,t)=>$(id).textContent=t;let solo=true,myId='a',MAP={name:'pit'},me={id:'a',name:'Alpha',kills:8,headshots:3,deaths:3,assists:2,bestStreak:4};let state={phase:'match',endAt:performance.now()/1000+20,players:[me,{id:'b',name:'Beta',kills:5,deaths:8,assists:1,bestStreak:2}],score:{T:0,CT:0},votes:{pit:1,garden:1},myVote:'pit'},offset=0,lastSent=null;function send(v){lastSent=v;}"""+code+"$('join').hidden=true;$('matchEnd').hidden=false;renderFinale(state);")
 assert page.locator('#finaleTitle').inner_text()=='VICTOIRE'; assert '3 HS · 38%' in page.locator('#finaleStats').inner_text(); assert page.locator('#mapVotes button').count()==6; assert page.locator('#mapVotes button.selected').count()==1
 page.wait_for_function("[...document.querySelectorAll('#mapVotes img')].every(i=>i.complete&&i.naturalWidth>0)"); page.locator('[data-map=garden]').click(); assert page.evaluate('lastSent.map')=='garden';page.evaluate("state.myVote='garden';state.votes={garden:2};renderFinale(state)");assert page.locator('[data-map=garden]').get_attribute('aria-pressed')=='true'; assert page.locator('[data-map=garden] .vote-count').inner_text()=='2 votes';assert page.locator('.match-finale').bounding_box()['height']<650;page.screenshot(path=str(out/'LOCKDOWN-v21.3-results.png'))
 page.evaluate("state.players[1].kills=9;renderFinale(state)");assert page.locator('#finaleTitle').inner_text()=='DÉFAITE';page.evaluate("state.players[1].kills=8;renderFinale(state)");assert page.locator('#finaleTitle').inner_text()=='ÉGALITÉ'; assert not errors,errors
 print('Results UI: 5 loaded map images, vote selection and counts, victory/defeat/tie, fits 1366x650.');b.close()
