'use strict';
// IDENTITY — local cosmetic progression. Only cosmetic IDs are shared.
const Identity=(()=>{
 const KEY='lockdown.identity.v27';
 const guns={pistol:'M1911',legacy:'LEGACY',swift:'SWIFT',warden:'WARDEN',deagle:'Desert Eagle',compact:'KITE',smg:'VX-9',rifle:'AR-47',carbine:'VANGUARD',breach:'BREACH',marksman:'SABLE',sniper:'LANCE',heavy:'ATLAS',launcher:'THUMPER',knife:'Couteau'};
 const hats={plain:'Classique',ducky:'Coin-coin',ears:'Ourson',sprout:'Pousse',crown:'Couronne',antenna:'Martien'};
 const skins={
  pop:{name:'Bubblegum',color:[1,.22,.61],level:1,pattern:2},
  soda:{name:'Limonade',color:[.42,.99,.22],level:1,pattern:1},
  stock:{name:'Standard',color:null,level:1},
  oxide:{name:'Oxide',color:[.86,.29,.19],level:2},
  arctic:{name:'Arctic',color:[.67,.83,.93],level:4,pattern:1},
  night:{name:'Night Ops',color:[.20,.42,.46],level:6,pattern:2},
  gold:{name:'Aurum',color:[.94,.69,.25],level:10},
  hazard:{name:'Hazard',color:[.97,.58,.12],kills:10,pattern:2},
  phantom:{name:'Phantom',color:[.55,.35,.89],kills:30,pattern:1},
  prestige:{name:'Prestige',color:[.94,.85,.66],kills:75,pattern:2}
 };
 const gloves={gum:{name:"Taffy",level:1,color:[1,.34,.7]},stock:{name:'Standard',level:1},olive:{name:'Recon',level:2,color:[.38,.48,.24]},slate:{name:'Slate',level:4,color:[.26,.48,.67]},crimson:{name:'Crimson',level:7,color:[.70,.20,.26]}};
 const medals=[
 ['debut','Première mission','Terminer 1 match',p=>p.matches>=1],
 ['victory','Victorieux','Remporter 1 match',p=>p.wins>=1],
 ['veteran','Vétéran','Terminer 10 matchs',p=>p.matches>=10],
 ['sharpshooter','Précision','25 headshots',p=>p.headshots>=25],
 ['streak','Inarrêtable','Série de 5 kills',p=>p.best>=5],
 ['century','Centurion','100 kills',p=>p.kills>=100],
 ['master','Spécialiste','75 kills avec une arme',p=>Object.values(p.mastery).some(n=>n>=75)],
 ['champion','Champion','10 victoires',p=>p.wins>=10]
 ];
 const ranks=['Recruit','Operator','Vanguard','Sentinel','Specialist','Veteran','Elite','Phantom','Commander','Legend'];
 const count=v=>typeof v==='number'&&Number.isFinite(v)?Math.max(0,Math.min(1e9,Math.floor(v))):0;
 const rgbHex=id=>typeof id==='string'&&/^#[a-f0-9]{6}$/i.test(id);
 function clean(raw){
  const p={xp:0,matches:0,kills:0,headshots:0,wins:0,best:0,mastery:{},equipped:{},hat:'plain',suit:'',glove:'stock',title:'',recent:[]};
  if(!raw||typeof raw!=='object')return p;
  for(const k of ['xp','matches','kills','headshots','wins','best'])p[k]=count(raw[k]);
  for(const w of Object.keys(guns)){p.mastery[w]=count(raw.mastery?.[w]);const id=raw.equipped?.[w];if(typeof id==='string'&&unlocked(p,w,id))p.equipped[w]=id;}
  if(rgbHex(raw.suit))p.suit=raw.suit;
  if(Object.hasOwn(hats,raw.hat))p.hat=raw.hat;
  if(Object.hasOwn(gloves,raw.glove)&&level(p)>=gloves[raw.glove].level)p.glove=raw.glove;
  if(medals.some(m=>m[0]===raw.title&&m[3](p)))p.title=raw.title;
  if(Array.isArray(raw.recent))p.recent=raw.recent.filter(x=>typeof x==='string'&&x.length<180).slice(-128);
  return p;
 }
 let memory=clean(null),storageOK=true,volatile=false;
 function read(){if(volatile)return memory;try{const raw=localStorage.getItem(KEY);memory=clean(raw?JSON.parse(raw):null);storageOK=true;}catch{storageOK=false;volatile=true;}return memory;}
 function save(p){memory=clean(p);try{localStorage.setItem(KEY,JSON.stringify(memory));storageOK=true;}catch{storageOK=false;volatile=true;}return memory;}
 function level(p){return 1+Math.floor(p.xp/400)}
 function rank(p){return ranks[Math.min(ranks.length-1,Math.floor((level(p)-1)/2))]}
 function unlocked(p,w,id){if(rgbHex(id))return Object.hasOwn(guns,w);if(!Object.hasOwn(skins,id)||!Object.hasOwn(guns,w))return false;const s=skins[id];return s.kills?count(p.mastery[w])>=s.kills:level(p)>=s.level;}
 function skin(p,w){const id=p.equipped[w]||'stock';return unlocked(p,w,id)?id:'stock'}
 function equip(w,id){const p=read();if(!unlocked(p,w,id))return false;p.equipped[w]=id;save(p);share();return true;}
 function equipGlove(id){const p=read();if(!Object.hasOwn(gloves,id)||level(p)<gloves[id].level)return false;p.glove=id;save(p);share();return true;}
 function equipTitle(id){const p=read();if(id&&!medals.some(m=>m[0]===id&&m[3](p)))return false;p.title=id;save(p);share();return true;}
 function earned(p){return medals.filter(m=>m[3](p)).map(m=>m[0])}
 function award(id,stats,weaponKills,won){
  const p=read();if(p.recent.includes(id))return null;
  const before=earned(p),oldLevel=level(p),k=count(stats.kills),hs=Math.min(k,count(stats.headshots)),a=count(stats.assists);
  const xp=100+k*15+hs*10+a*8+(won?75:0);
  p.xp=count(p.xp+xp);p.matches++;p.kills+=k;p.headshots+=hs;p.wins+=Number(won);p.best=Math.max(p.best,count(stats.bestStreak));
  let remaining=k;
  for(const w of Object.keys(guns)){const n=Math.min(remaining,count(weaponKills[w]));p.mastery[w]=count(count(p.mastery[w])+n);remaining-=n;}
  p.recent.push(id);const saved=save(p);
  return {xp,level:level(saved),levelUp:level(saved)>oldLevel,medals:earned(saved).filter(m=>!before.includes(m)).map(id=>medals.find(m=>m[0]===id)[1]),saved:storageOK};
 }
 let tracked=null,lastAward=null;
 function observe(s,me,room,solo){
  const key=room+':'+me.id+':'+s.epoch;
  if(!tracked||tracked.key!==key){tracked={key,active:false,kills:{}};lastAward=null;}
  if(s.phase==='buy'||s.phase==='live'||s.phase==='post')tracked.active=true;
  for(const e of Array.isArray(s.events)?s.events:[])if(e.type==='kill'&&e.killerId===me.id&&e.victimId!==me.id&&Object.hasOwn(guns,e.weapon))tracked.kills[e.weapon]=(tracked.kills[e.weapon]||0)+1;
  if(s.phase!=='match'||!tracked.active)return;
  tracked.active=false;
  if(s.difficulty==='training'&&s.botTarget>0){lastAward={training:true};return;}
  const won=solo?!s.players.some(q=>q.id!==me.id&&q.kills>=me.kills):me.team==='T'?s.score.T>s.score.CT:s.score.CT>s.score.T;
  lastAward=award(room+':'+s.epoch+':'+s.endAt,me,tracked.kills,won);
 }
 // Pure material transform: geometry and normals remain identical. Dark details are retained.
 function paint(data,id,kind='weapon'){
  const item=rgbHex(id)?{color:id.slice(1).match(/../g).map(v=>parseInt(v,16)/255)}:(kind==='glove'?gloves:skins)[id];if(!item?.color)return data;
  const out=data.slice(),target=item.color;
  for(let i=0;i<out.length;i+=6){
   const y=out[i+1],z=out[i+2],r=out[i+3],g=out[i+4],b=out[i+5],l=(r+g+b)/3;
   if(l<.075||kind==='weapon'&&(l<.145||l>.49||Math.max(r,g,b)-Math.min(r,g,b)>.15||r>b*1.18))continue;
   const camo=item.pattern===1?(Math.sin(z*24+y*15)+Math.cos(z*9-y*30)>0?1:.46):item.pattern===2?(Math.sin(z*25+y*19)>0?.94:.30):1;
   const weight=kind==='glove'?.75:.82,shade=Math.min(1.30,.42+l*1.5)*camo;
   for(let j=0;j<3;j++)out[i+3+j]=Math.max(0,Math.min(1,out[i+3+j]*(1-weight)+target[j]*shade*weight));
  }
  return out;
 }
 function share(){if(typeof window!=='undefined'&&window.dispatchEvent)window.dispatchEvent(new Event('hat-change'))}
 function outfit(){const p=memory;return {hat:p.hat,suit:p.suit,glove:p.glove,title:p.title,styles:p.equipped}}
 function titleName(id){return medals.find(m=>m[0]===id)?.[1]||''}
 function render(host,{preview}={}){
  if(!host)return;
  const p=read(),l=level(p),w=Object.hasOwn(guns,host.dataset.weapon)?host.dataset.weapon:'rifle';
  host.dataset.weapon=w;host.replaceChildren();
  const el=(tag,cls,txt)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(txt!==undefined)n.textContent=txt;return n};
  const title=el('section','identity-banner'),mark=el('div','identity-level',String(l)),info=el('div','identity-info'),chosen=medals.find(m=>m[0]===p.title);
  let name='';try{name=localStorage.getItem('lockdown.name')||''}catch{}
  info.append(el('small','identity-label',name?'DOSSIER / '+name:'DOSSIER LOCAL'),el('h2','',rank(p)+(chosen?' · '+chosen[1]:'')),el('p','',p.xp+' XP · '+(400-p.xp%400)+' XP avant le niveau suivant'));
  const bar=el('progress','identity-xp');bar.max=400;bar.value=p.xp%400;info.append(bar);title.append(mark,info);host.append(title);
  const stats=el('div','identity-stats');
  for(const [label,n] of [['MATCHS',p.matches],['VICTOIRES',p.wins],['KILLS',p.kills],['HEADSHOTS',p.headshots]]){const card=el('div','identity-stat');card.append(el('small','',label),el('strong','',String(n)));stats.append(card)}host.append(stats);
  const work=el('section','identity-work'),header=el('div','identity-header'),select=el('select','');select.setAttribute('aria-label','Arme');
  for(const [id,name] of Object.entries(guns)){const o=el('option','',name);o.value=id;select.append(o)}select.value=w;select.onchange=()=>{host.dataset.weapon=select.value;render(host,{preview})};header.append(el('h3','','Atelier'),select);work.append(header);
  const mw=count(p.mastery[w]);work.append(el('p','identity-muted','Maîtrise '+(1+Math.floor(mw/10))+' · '+mw+' kills avec '+guns[w]));
  if(preview){const c=el('canvas','identity-preview');c.width=640;c.height=200;work.append(c);preview(w,c,skin(p,w))}
  const cards=el('div','identity-options');
  for(const [id,s] of Object.entries(skins)){const b=el('button','identity-option'),ok=unlocked(p,w,id),selected=skin(p,w)===id;b.type='button';b.disabled=!ok;b.setAttribute('aria-pressed',String(selected));const sw=el('span','identity-swatch');sw.style.background=s.color?'rgb('+s.color.map(n=>Math.round(n*255)).join(',')+')':'#606975';b.append(sw,el('strong','',s.name),el('small','',selected?'Équipé':ok?'Équiper':s.kills?s.kills+' kills avec cette arme':'Niveau '+s.level));b.onclick=()=>{if(equip(w,id))render(host,{preview})};cards.append(b)}
  function palette(parent,label,value,apply){
   const row=el('div','dye-row'),custom=el('input','');
   custom.type='color';custom.value=rgbHex(value)?value:'#578ca4';custom.title='Couleur libre';custom.setAttribute('aria-label',label);
   custom.onchange=()=>apply(custom.value);
   row.append(el('strong','',label));
   for(const hex of ['#923741','#d57836','#dfb659','#6e8f4a','#36988c','#5486be','#8c6ac2','#bd5b91','#c1c7cf','#454b54']){
    const btn=el('button','');btn.type='button';btn.style.background=hex;btn.title=hex;btn.setAttribute('aria-label',label+' '+hex);btn.setAttribute('aria-pressed',String(value===hex));btn.onclick=()=>apply(hex);row.append(btn)
   }
   row.append(custom);parent.append(row);return row
  }
  palette(work,'Finition',skin(p,w),hex=>{if(equip(w,hex))render(host,{preview})});
  work.append(cards,el('h3','','Gants / manches'));
  const gc=el('div','identity-options');for(const [id,g] of Object.entries(gloves)){const b=el('button','identity-option');b.type='button';b.disabled=l<g.level;b.setAttribute('aria-pressed',String(p.glove===id));const sw=el('span','identity-swatch');sw.style.background=g.color?'rgb('+g.color.map(n=>Math.round(n*255)).join(',')+')':'#353e42';b.append(sw,el('strong','',g.name),el('small','',p.glove===id?'Équipé':b.disabled?'Niveau '+g.level:'Équiper'));b.onclick=()=>{if(equipGlove(id))render(host,{preview})};gc.append(b)}work.append(gc);host.append(work);
  const awards=el('section','identity-work');
  if(typeof Arsenal!=='undefined'&&Arsenal.portrait&&typeof Characters!=='undefined'){
   const stage=el('div','avatar-stage'),model=el('canvas','avatar-model'),controls=el('div','avatar-controls');
   model.width=400;model.height=380;model.setAttribute('aria-label','Aperçu du personnage');
   host.dataset.angle??='-2.22';host.dataset.team??='T';
   const draw=()=>Arsenal.portrait(w,model,{...p,team:host.dataset.team,skin:skin(p,w)},Number(host.dataset.angle));
   for(const [txt,step] of [['↶',-.55],['Orange',0],['Bleu',0],['↷',.55]]){
    const b=el('button','',txt);b.type='button';b.setAttribute('aria-label',step?(step<0?'Tourner à gauche':'Tourner à droite'):'Aperçu '+txt);
    if(!step){b.dataset.team=txt==='Orange'?'T':'CT';b.setAttribute('aria-pressed',String(host.dataset.team===b.dataset.team))}
    b.onclick=()=>{if(step)host.dataset.angle=Number(host.dataset.angle)+step;else{host.dataset.team=b.dataset.team;for(const btn of controls.querySelectorAll('[data-team]'))btn.setAttribute('aria-pressed',String(btn===b))}draw()};
    controls.append(b);
   }
   stage.append(model,controls);awards.append(el('h3','','Personnage'),stage);draw();
  }
  awards.append(el('h3','','Accessoires'),el('p','identity-muted','Visible par tes amis en partie'));
  const opts=el('div','party-options');
  for(const [id,label] of Object.entries(hats)){
   const item=el('button','');item.type='button';item.setAttribute('aria-pressed',String(id===p.hat));
   const icon=el('span','',{plain:'😎',ducky:'🐥',ears:'🐻',sprout:'🌱',crown:'👑',antenna:'👽'}[id]);
   item.append(icon,el('strong','',label));item.onclick=()=>{p.hat=id;save(p);share();render(host,{preview})};opts.append(item)
  }
  const setSuit=hex=>{p.suit=hex;save(p);share();render(host,{preview})};
  const reset=el('button','reset-dye','Équipe');reset.type='button';reset.onclick=()=>setSuit('');
  palette(awards,'Tenue',p.suit,setSuit).append(reset);
  awards.append(opts);awards.append(el('h3','','Médailles & titres'));const mc=el('div','identity-options');for(const m of medals){const b=el('button','identity-option'),ok=m[3](p);b.type='button';b.disabled=!ok;b.setAttribute('aria-pressed',String(p.title===m[0]));b.append(el('strong','',ok?'◆ '+m[1]:'◇ '+m[1]),el('small','',p.title===m[0]?'Titre actif':ok?'Choisir le titre':m[2]));b.onclick=()=>{equipTitle(p.title===m[0]?'':m[0]);render(host,{preview})};mc.append(b)}awards.append(mc);host.append(awards);
  host.append(el('p','identity-muted',storageOK?'Progression enregistrée dans ce navigateur. Récompenses à la fin des matchs, sauf entraînement statique. Tes amis voient ton équipement en jeu.':'Stockage indisponible : progression non garantie après fermeture.'));
 }
 read();
 if(typeof window!=="undefined")window.addEventListener("storage",e=>{if(e.key===KEY||e.key===null){read();share()}});
 return {outfit,titleName,guns,skins,gloves,clean,read,save,current:()=>memory,level,rank,unlocked,skin,equip,equipGlove,equipTitle,award,observe,paint,render,lastAward:()=>lastAward};
})();
