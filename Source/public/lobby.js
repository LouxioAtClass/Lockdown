'use strict';const stages38=['opera','relay'];const $=id=>document.getElementById(id),form=$('create');const maps={coast:'Costa',desert:'Dunes',harbor:'Harbor',garden:'Garden',pit:'The Pit',highlands:'Highlands',suburb:'Suburb',relay:'Relay · Zombies',opera:'Orphée · Zombies'},modes={zombies:'Zombies',bomb:'Bombe',elimination:'Élimination',tdm:'Deathmatch',ffa:'Free-for-all',gungame:'Gun Game',instagib:'One Shot',chamber:'One in the Chamber'},phase={waiting:'En attente',buy:'Achats',live:'En cours',post:'Intermanche',match:'Fin du match'};
function joinURL(id){return '/play?room='+encodeURIComponent(id)}
let cachedRooms=[],online=false,refreshing=false,roomPage=0; const pageSize=4;
const difficultyNames={easy:'Facile',normal:'Normale',hard:'Difficile',training:'Cibles statiques'};
function setView(name){if(name==="play")home39();const ids={play:'play',browse:'browse',create:'createView',identity:'identityView',help:'help'};for(const [key,id] of Object.entries(ids))$(id).hidden=key!==name;for(const nav of document.querySelectorAll('.nav')){nav.classList.toggle('active',nav.dataset.view===name);nav.setAttribute('aria-current',nav.dataset.view===name?'page':'false');}$('sectionName').textContent=({play:'JOUER',browse:'LOBBIES',create:'CRÉER',identity:'MON PROFIL',help:'COMMANDES'})[name];window.scrollTo(0,0);if(name==='browse')refresh();if(name==='identity')Identity.render($('identityLobby'),{preview:Arsenal.preview});}
for(const button of document.querySelectorAll('[data-view]'))button.addEventListener('click',()=>setView(button.dataset.view));
function renderRooms(){const host=$('rooms');host.replaceChildren();$('pagination').hidden=true;if(!online){host.textContent='Serveur inaccessible. Actualise pour réessayer.';return;}const q=$('search').value.trim().toLocaleLowerCase(),mode=$('filter').value;const list=cachedRooms.filter(r=>(!$('humanOnly').checked||r.bots===0)&&(!mode||r.mode===mode)&&(!q||[r.name,maps[r.map],modes[r.mode]].join(' ').toLocaleLowerCase().includes(q)));if(!list.length){host.textContent='Aucun lobby correspondant.';return;}roomPage=Math.max(0,Math.min(roomPage,Math.ceil(list.length/pageSize)-1));$('pagination').hidden=list.length<=pageSize;$('pageRooms').textContent=`${roomPage+1} / ${Math.ceil(list.length/pageSize)}`;$('prevRooms').disabled=roomPage===0;$('nextRooms').disabled=(roomPage+1)*pageSize>=list.length;for(const room of list.slice(roomPage*pageSize,(roomPage+1)*pageSize)){const card=document.createElement('article');card.className='room';const tile=document.createElement('div');tile.className='room-map '+room.map;tile.style.setProperty('--photo','url(/vote-'+room.map+'.jpg)');tile.textContent=maps[room.map].toUpperCase();const info=document.createElement('div'),title=document.createElement('h3'),meta=document.createElement('p'),stat=document.createElement('small'),actions=document.createElement('div'),join=document.createElement('a'),copy=document.createElement('button');title.textContent=(room.private?"🔒 ":"")+room.name;meta.textContent=maps[room.map]+' · '+modes[room.mode];stat.textContent=room.humans+'/12 humains · '+(phase[room.phase]||room.phase)+' · '+(room.mode==='zombies'?(room.remix?'Survie · Remix':'Survie · Classique'):room.bots?('Bots '+(difficultyNames[room.difficulty]||'')+' / '+room.bots+' par équipe'):'Sans bots');info.append(title,meta,stat);actions.className='actions';join.className='primary';join.textContent='Jouer';join.href=joinURL(room.id);if(room.humans>=12){join.removeAttribute('href');join.textContent='Complet'}copy.className='secondary';copy.textContent='Lien';copy.onclick=()=>{const link=location.origin+joinURL(room.id);if(navigator.clipboard&&window.isSecureContext){navigator.clipboard.writeText(link).then(()=>copy.textContent='Copié').catch(()=>prompt('Copie ce lien :',link));}else prompt('Copie ce lien :',link);};actions.append(join,copy);card.append(tile,info,actions);host.append(card);}}
async function refresh(){if(refreshing)return;refreshing=true;try{const r=await fetch('/api/lobbies',{cache:'no-store'});if(!r.ok)throw Error();cachedRooms=await r.json();cachedRooms.sort((a,b)=>a.id==='default'?-1:b.id==='default'?1:a.name.localeCompare(b.name));online=true;}catch{online=false;}finally{refreshing=false;}$('onlineDot').classList.toggle('ok',online);$('onlineStatus').textContent=online?'Serveur en ligne':'Serveur inaccessible';$('onlinePlayers').textContent=online?cachedRooms.reduce((sum,r)=>sum+r.humans,0)+' en ligne · LAN':'Connexion locale';$('navCount').textContent=online?cachedRooms.length:'—';const room=cachedRooms.find(r=>r.id==='default');if(room){
 $('quickMap').textContent=maps[room.map];$('quickMode').textContent=modes[room.mode];$('quickPop').textContent=room.humans+' / 12 joueurs';
}renderRooms();}
function resetRooms(){roomPage=0;renderRooms();} $('humanOnly').onchange=resetRooms;$('search').oninput=resetRooms;$('filter').onchange=resetRooms;$('prevRooms').onclick=()=>{roomPage--;renderRooms()};$('nextRooms').onclick=()=>{roomPage++;renderRooms()};
$('mode').onchange=()=>{const mode=$('mode').value;$('variant38').hidden=mode!=='zombies';const dm=['tdm','ffa','gungame','instagib','chamber'].includes(mode),gg=mode==='gungame';$('goal').min=gg?5:dm?10:1;$('goal').max=dm?100:16;$('goal').value=gg?8:dm?(mode==='tdm'?40:20):7;$('goal').readOnly=false;$('duration').min=dm?60:30;$('duration').max=dm?900:240;$('duration').value=dm?240:85;$('goalLabel').firstChild.nodeValue=gg?'Kills à atteindre':dm?'Kills à atteindre':'Manches à gagner';$('durationLabel').firstChild.nodeValue=dm?'Durée du match (s)':'Durée / manche (s)';$('arcadeLabel').hidden=mode!=='tdm';$('modeDesc').textContent=({zombies:'Survis à la horde. [E] pour acheter, ouvrir les sas et rétablir le courant. Maintiens [E] pour relever un ami.',tdm:'Réapparition rapide. Arsenal gratuit, victoire au score.',ffa:'Tout le monde est ton adversaire. Arsenal gratuit, +35 PV et chargeur plein par kill.',gungame:'Une arme aléatoire différente à chaque élimination. Le premier au score cible gagne.',chamber:'Desert Eagle, une balle. Chaque kill rend une balle. V : mêlée si tu rates.',instagib:'Sniper imposé, un seul impact suffit. Chacun pour soi, respawn rapide.',elimination:'Élimine l’autre équipe. Pas de bombe ni de respawn.',bomb:'Pose ou désamorce la charge. Achats et manches sans respawn.'})[mode];};
form.onsubmit=async e=>{e.preventDefault();const button=form.querySelector('button[type=submit]');button.disabled=true;$('error').textContent='';const data=Object.fromEntries(new FormData(form));for(const k of ['bots','goal','duration'])data[k]=Number(data[k]);data.bots=$('enableBots').checked?Number(form.elements.bots.value):0;data.remix=data.mode==='zombies'&&$('form38').value==='remix';data.arcade=!!form.elements.arcade.checked;data.difficulty=form.elements.difficulty.value;data.rules={spawnSeconds:Number(form.elements.spawnSeconds.value),headshotPercent:Number(form.elements.headshotPercent.value),knifeOnly:form.elements.knifeOnly.checked&&!form.elements.knifeOnly.disabled,speedPercent:Number(form.elements.speedPercent.value),gravityPercent:Number(form.elements.gravityPercent.value),instantReload:form.elements.instantReload.checked,friendlyFire:form.elements.friendlyFire.checked,damagePercent:Number(form.elements.damagePercent.value),headOnly:form.elements.headOnly.checked&&!form.elements.headOnly.disabled,infiniteReserve:form.elements.infiniteReserve.checked,randomLoadout:form.elements.randomLoadout.checked&&!form.elements.randomLoadout.disabled};try{const r=await fetch('/api/lobbies',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});if(!r.ok)throw Error(await r.text());const room=await r.json();location.href=joinURL(room.id);}catch(e){$('error').textContent=e.message;button.disabled=false;}};$('refresh').onclick=refresh;

let mapCatalog={};function previewMap(){const map=mapCatalog[form.elements.map.value];if(!map)return;const c=$('mapPreview').getContext('2d'),W=c.canvas.width,H=c.canvas.height,k=Math.min((W-14)/map.w,(H-14)/map.h),ox=(W-map.w*k)/2,oz=(H-map.h*k)/2;c.clearRect(0,0,W,H);c.fillStyle=['coast','harbor','garden'].includes(map.name)?'#1d5066':'#212934';c.fillRect(ox,oz,map.w*k,map.h*k);for(const [x,z,w,d,m] of (map.zones||[]).slice().sort((a,b)=>Number(['courtyard','cargo'].includes(a[4]))-Number(['courtyard','cargo'].includes(b[4])))){c.fillStyle=({grass:'#6c9867',stone:'#b9b9a9',path:'#d2c4a3',sand:'#cbb48b',asphalt:'#78848b',stripe:'#bbb16e',quay:'#abb7ba',deck:'#718891',grate:'#62727e',pier:'#bb9062',roof:'#9ca7b0',courtyard:'#bba487',cargo:'#56656b'})[m]||'#a4a898';c.fillRect(ox+(x-w/2)*k,oz+(z-d/2)*k,w*k,d*k);}for(const [x,z,w,d,h,m] of map.walls){if(m==='void'||m==='rim')continue;c.fillStyle=({bridge:'#f3ce78',step:'#d9ac63',glass:'#b0f2f7',door:'#0dc59c',cell:'#f35330',board:'#9b6c3c',containerRed:'#a64c3a',containerBlue:'#426f95',crate:'#82613d',hedge:'#355f3c',stone:'#727b75',blue:'#567b88',sandstone:'#98714c',bench:'#866445',planter:'#78724b'})[m]||'#5c6365';c.fillRect(ox+(x-w/2)*k,oz+(z-d/2)*k,w*k,d*k);}for(const s of map.sites){c.strokeStyle='#f1e0a1';c.lineWidth=1.5;c.beginPath();c.arc(ox+s.x*k,oz+s.z*k,s.r*k,0,Math.PI*2);c.stroke();c.fillStyle='#fff';c.font='bold 12px sans-serif';c.textAlign='center';c.fillText(s.id,ox+s.x*k,oz+s.z*k+4);}for(const [t,spots] of Object.entries(map.spawns))for(const p of spots){c.fillStyle=t==='T'?'#ffb259':'#6bd3ff';c.beginPath();c.arc(ox+p.X*k,oz+p.Z*k,2.4,0,Math.PI*2);c.fill();}$('mapDesc').textContent=map.description+' — '+map.w+' × '+map.h;}
function summary(){syncRules();
 const night=form.elements.mode.value==='zombies';
 for(const b of document.querySelectorAll('.map-choice'))b.hidden=stages38.includes(b.dataset.map)!==night;
 if(stages38.includes(form.elements.map.value)!==night){chooseMap(night?'opera':'coast');return}
 const map=form.elements.map.value,mode=form.elements.mode.value,bots=$('enableBots').checked?Number(form.elements.bots.value):0,difficulty=form.elements.difficulty.value;$('summary').textContent=maps[map]+' · '+modes[mode];$('summaryDetail').textContent=bots?'Difficulté : '+difficultyNames[difficulty].toLowerCase()+' · cible '+bots+' / équipe':'Humains uniquement';$('botDesc').textContent=({easy:'Réactions lentes, visée imparfaite et vision limitée. Idéal pour s’amuser.',normal:'Réactions intermédiaires, précision modérée.',hard:'Réactions plus rapides, sans visée instantanée ni vision à travers les murs.',training:'Cibles immobiles, sans tirs : idéal pour pratiquer.'})[difficulty];form.elements.difficulty.disabled=!bots;form.elements.bots.disabled=!bots;if(!bots)$('botDesc').textContent='Aucun bot. La partie commence lorsque deux humains sont présents.';const rules=[form.elements.headOnly,form.elements.infiniteReserve,form.elements.randomLoadout].filter(x=>x.checked&&!x.disabled).length;if(rules)$('summaryDetail').textContent+=' · '+rules+' modificateur(s)';document.body.classList.toggle('horde-form',mode==='zombies');document.querySelector('[data-create-tab=advanced]').textContent=mode==='zombies'?'03 · Accès':'04 · Avancé';document.querySelector('[data-create-page=advanced] h2').textContent=mode==='zombies'?'Accès au lobby':'Règles avancées';if(mode==='zombies'){$('botDesc').textContent='750 points au départ · 12 secondes entre les vagues · Un blindé toutes les 5 vagues.';$('summaryDetail').textContent='Survie sans limite · 1 à 12 joueurs';}}
function chooseMap(id){form.elements.map.value=id;for(const b of document.querySelectorAll('.map-choice'))b.setAttribute('aria-pressed',String(b.dataset.map===id));previewMap();summary();}
for(const [id,name] of Object.entries(maps)){const b=document.createElement('button');b.type='button';b.className='map-choice';b.textContent=name;b.dataset.map=id;b.style.setProperty('--photo','url(/vote-'+id+'.jpg)');b.onclick=()=>chooseMap(id);$('mapChoices').append(b);}
for(const btn of document.querySelectorAll('[data-preset]'))btn.onclick=()=>{const mode=btn.dataset.preset;$('form38').value=remixed?'remix':'classic';form.elements.mode.value=mode;form.elements.name.value=modes[mode]+' entre amis';form.elements.bots.value='2';$('enableBots').checked=false;form.elements.difficulty.value='easy';$('mode').onchange();chooseMap(({zombies:stage38(),gungame:'pit',ffa:'garden',instagib:'desert',chamber:'pit'})[mode]);setView('create');selectCreate('match');};
form.addEventListener('change',summary);$('mode').onchange();chooseMap('coast');fetch('/api/maps').then(r=>{if(!r.ok)throw Error();return r.json()}).then(x=>{mapCatalog=x;previewMap();}).catch(()=>{$('mapDesc').textContent='Plan indisponible.';});refresh();setInterval(refresh,5000);

function selectCreate(page){for(const b of document.querySelectorAll('[data-create-tab]'))b.setAttribute('aria-pressed',String(b.dataset.createTab===page));for(const el of document.querySelectorAll('[data-create-page]'))el.hidden=el.dataset.createPage!==page;}
for(const b of document.querySelectorAll('[data-create-tab]'))b.onclick=()=>selectCreate(b.dataset.createTab);
function syncRules(){const mode=form.elements.mode.value;for(const key of ['infiniteReserve','instantReload','damagePercent'])form.elements[key].disabled=mode==='chamber';form.elements.knifeOnly.disabled=['instagib','gungame','chamber'].includes(mode);const knife=form.elements.knifeOnly.checked&&!form.elements.knifeOnly.disabled;form.elements.headOnly.disabled=['instagib','chamber'].includes(mode)||knife;form.elements.randomLoadout.disabled=knife||!['ffa','tdm'].includes(mode);$('rulesDesc').textContent=mode==='chamber'?'Une balle, aucune réserve. Les éliminations rechargent le Desert Eagle.':mode==='instagib'?'One Shot conserve ses règles de dégâts.':!['ffa','tdm'].includes(mode)?'Armes aléatoires disponibles en FFA et Deathmatch uniquement.':'Les modificateurs s’appliquent à tous les joueurs, bots compris.';}
form.addEventListener('invalid',e=>{const page=e.target.closest('[data-create-page]');if(page)selectCreate(page.dataset.createPage);},true);
$('chaosPreset').onclick=()=>{form.elements.mode.value='ffa';$('mode').onchange();chooseMap(['pit','garden','harbor'][Math.floor(Math.random()*3)]);form.elements.headOnly.checked=Math.random()<.5;form.elements.infiniteReserve.checked=true;form.elements.randomLoadout.checked=true;summary();};

// Pure model geometry helpers for the workshop's actual weapon previews.
function vertex(a,p,c){a.push(...p,...c)}
function quad(a,p,q,r,s,c){for(const v of [p,q,r,p,r,s])vertex(a,v,c)}
function tint(c,k){return c.map(x=>Math.max(0,Math.min(1,x*k)))}

// Use the exact controls and preference keys from the game.
document.addEventListener('DOMContentLoaded',()=>{
 const dialog=$('options'),host=$('optionBody'),tabs=$('optionTabs');
 $('doneOptions').onclick=()=>dialog.close();
 $('openOptions').onclick=async()=>{
  dialog.showModal();
  if(tabs.children.length)return;
  host.textContent='Chargement…';
  try{
   const page=new DOMParser().parseFromString(await (await fetch('/play')).text(),'text/html');
   host.replaceChildren();
   for(const [id,title] of [['gameplay','Souris & son'],['video','Vidéo'],['effects','Effets']]){
    const panel=page.querySelector('[data-pause-page="'+id+'"]');
    panel.removeAttribute('data-pause-page');panel.querySelector('h3')?.remove();
    panel.querySelector('#fullscreen')?.remove();
    for(const el of panel.querySelectorAll('input,select')){
     const key='lockdown.'+el.id;
     try{const v=localStorage.getItem(key);if(v!==null){if(el.type==='checkbox')el.checked=v==='true';else el.value=v}}catch{}
     const display=()=>{const out=panel.querySelector('#'+el.id+'Value');if(out)out.textContent=el.value};
     display();el.oninput=()=>{display();try{localStorage.setItem(key,el.type==='checkbox'?String(el.checked):el.value);$('savedOptions').textContent='✓ Réglages enregistrés'}catch{$('savedOptions').textContent='Stockage indisponible'}};
    }
    host.append(panel);
    const b=document.createElement('button');b.textContent=title;
    b.onclick=()=>{for(const p of host.children)p.hidden=p!==panel;for(const btn of tabs.children)btn.classList.toggle('selected',btn===b);host.scrollTop=0};
    tabs.append(b)
   }
   tabs.firstChild.click()
  }catch{tabs.replaceChildren();host.textContent='Impossible de charger les réglages. Ferme et réessaie.'}
 };
});


let index38=0,remixed=false;
function stage38(){return stages38[index38]}
function pick38(delta=0){
 index38=(index38+delta+stages38.length)%stages38.length;
 const id=stage38();
 $('still38').src='/vote-'+id+'.jpg';
 $('map38').textContent=maps[id].split(' ·')[0];
 $('classic38').setAttribute('aria-pressed',!remixed);
 $('remix38').setAttribute('aria-pressed',remixed);
 $('pitch38').textContent=remixed?'Choisis des talents, relève les défis et vote pour une extraction toutes les cinq vagues.':'Survis le plus longtemps possible. Ouvre des passages, améliore tes armes et tiens face à la horde.';
 let high=0;try{high=Number(localStorage.getItem('ld38.'+id+'.'+remixed))||0}catch{}
 $('best38').textContent=high?'Record personnel  /  Vague '+high:'';
}
function feature38(mp){
 $('play').dataset.scene=mp?'multi':'zombies';
 $('root39').hidden=true;$('back39').hidden=false;
 $('play').classList.toggle('arena38',mp);
 $('zTab').setAttribute('aria-pressed',!mp);$('mTab').setAttribute('aria-pressed',mp);
 $('zFeature').hidden=mp;$('mFeature').hidden=!mp;$('best38').hidden=mp;
}
$('zTab').onclick=()=>feature38(false);$('mTab').onclick=()=>feature38(true);
$('prev38').onclick=()=>pick38(-1);$('next38').onclick=()=>pick38(1);
$('classic38').onclick=()=>{remixed=false;pick38()};
$('remix38').onclick=()=>{remixed=true;pick38()};
$('launch38').onclick=async()=>{
 $('launch38').disabled=true;$('msg38').textContent='';
 try{
 const r=await fetch('/api/lobbies',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({name:(remixed?'Remix':'Classique')+' · '+$('map38').textContent,mode:'zombies',map:stage38(),bots:0,remix:remixed})});
 if(!r.ok)throw Error(await r.text());location.href=joinURL((await r.json()).id);
 }catch(e){$('msg38').textContent=e.message;$('launch38').disabled=false}
};
pick38();
function home39(){
 $('root39').hidden=false;$('back39').hidden=true;
 $('mFeature').hidden=$('zFeature').hidden=$('best38').hidden=true;
 focus39(0,false)
}
const choices39=[...document.querySelectorAll('.stack39 button')];
let cursor39=0;
function focus39(i,keyboard){
 cursor39=(i+choices39.length)%choices39.length;
 choices39.forEach((b,j)=>b.classList.toggle('chosen',j===cursor39));
 $('play').classList.toggle('arena38',cursor39===1);
 $('play').dataset.scene=['zombies','multi','rooms','profile'][cursor39];
 $('desc39').textContent=['Survie en solo ou en coopération','Partie rapide et modes compétitifs','Trouver une partie sur le réseau local','Personnage, statistiques et équipement'][cursor39];
 if(keyboard)choices39[cursor39].focus();
}
choices39.forEach((b,i)=>{b.onmouseenter=b.onfocus=()=>focus39(i,false)});
$('back39').onclick=home39;
document.addEventListener('keydown',e=>{
 if(document.querySelector('dialog[open]')||e.target.matches('input,select,textarea'))return;
 if(e.code==='Escape'){setView('play');return}
 if($('play').hidden||$('root39').hidden)return;
 if(['ArrowDown','ArrowUp'].includes(e.code)){e.preventDefault();focus39(cursor39+(e.code==='ArrowDown'?1:-1),true)}
 if(e.code==='Enter'&&e.target===document.body)choices39[cursor39].click();
});
home39();
