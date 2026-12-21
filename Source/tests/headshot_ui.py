from pathlib import Path
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parents[1]/'public'
s=(root/'client.js').read_text()
score=s[s.index('function hsPercent('):s.index('function updateHUD()')]
profile=s[s.index('function readProfile()'):s.index("$('clearProfile').onclick")]
with sync_playwright() as p:
 b=p.chromium.launch(executable_path='/usr/bin/chromium',headless=True,args=['--no-sandbox','--disable-dev-shm-usage']);page=b.new_page();page.set_content('<div id="scoreRows"></div><div id="roundhistory"></div><p id="profileStats"></p>');page.evaluate("Object.defineProperty(window,'localStorage',{value:{data:{},getItem(k){return this.data[k]??null},setItem(k,v){this.data[k]=v},removeItem(k){delete this.data[k]}}})")
 page.add_script_tag(content="const $=id=>document.getElementById(id),text=(id,v)=>$(id).textContent=v;let solo=true,myId='a',roomId='test',me={id:'a',name:'Alpha',kills:8,headshots:3,deaths:3,assists:2,alive:true},state={epoch:1,endAt:20,players:[me,{id:'b',name:'Beta',kills:0,headshots:0,deaths:2,alive:false}]};"+score+profile+"renderScore();")
 assert page.locator('tr.me').inner_text().split()==['Alpha','(toi)','8','3','3','38%','0','Vivant']
 assert '—' in page.locator('tr.eliminated').inner_text()
 page.evaluate("localStorage.setItem('lockdown.profile.v13',JSON.stringify({matches:2,kills:20,deaths:10,assists:0,best:4,last:'old'}));recordProfile(state);recordProfile(state);")
 assert '28 kills' in page.locator('#profileStats').inner_text() and 'HS 3 (38%)' in page.locator('#profileStats').inner_text()
 print('Scoreboard, zero-kill display, old profile migration and duplicate recording passed.');b.close()
