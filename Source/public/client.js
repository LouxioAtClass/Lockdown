'use strict';
const $=id=>document.getElementById(id),G=window.Game,{MAP,WEAPONS,EYE,clamp,dist,move,siteAt}=G;
let postFX=null,postFailed=false,postStatus="",postMaxTexture=0;
let dynamicScratch={
 length:0,
 reserve(n){
  this.length+=n;
  if(this.length>dynamicUpload.length){
   const grown=new Float32Array(Math.max(this.length,dynamicUpload.length*2));
   grown.set(dynamicUpload);dynamicUpload=grown;
  }
  return dynamicUpload;
 },
 push(x,y,z,r,g,b) {
  const i=this.length;
  if(i+6>dynamicUpload.length){
   const grown=new Float32Array(dynamicUpload.length*2);
   grown.set(dynamicUpload);dynamicUpload=grown;
  }
  dynamicUpload[i]=x;dynamicUpload[i+1]=y;dynamicUpload[i+2]=z;
  dynamicUpload[i+3]=r;dynamicUpload[i+4]=g;dynamicUpload[i+5]=b;
  this.length=i+6;
 }
},dynamicUpload=new Float32Array(32768),dynamicCapacity=0;
function uploadDynamic(a){gl.bindBuffer(gl.ARRAY_BUFFER,buffer);if(dynamicCapacity<dynamicUpload.byteLength){dynamicCapacity=dynamicUpload.byteLength;gl.bufferData(gl.ARRAY_BUFFER,dynamicCapacity,gl.DYNAMIC_DRAW);}gl.bufferSubData(gl.ARRAY_BUFFER,0,dynamicUpload.subarray(0,a.length));}
const propRanges=new Map();
let originalWalls=MAP.walls.slice(),doorPanels=originalWalls.filter(w=>w[5]==='door'),brokenKey="",debris=[],scorch=[];
const zombieMode=MAP.mode==='zombies';const roomId=MAP.room||'default',roomQuery='?room='+encodeURIComponent(roomId),gameMode=MAP.mode||'bomb',solo=['ffa','gungame','instagib','chamber'].includes(gameMode),deathmatch=gameMode==='tdm'||solo,forcedGun=['gungame','instagib','chamber'].includes(gameMode),arcade=solo||MAP.arcade,modeTitle=({zombies:'Zombies',bomb:'Bombe',elimination:'Élimination',tdm:'Deathmatch',ffa:'Free-for-all',gungame:'Gun Game',instagib:'One Shot',chamber:'One in the Chamber'})[gameMode];
const canvas=$('world'),rad=$('radar').getContext('2d');
// Antialiasing is fixed at context creation. Apply the saved preference
// when entering a match, without tearing down a live WebGL context.
function antialiasMode(){
 try{
  const mode=localStorage.getItem('lockdown.antiAlias');
  if(['off','smooth','msaa'].includes(mode))return mode;
  const preset=localStorage.getItem('lockdown.graphics')||'1';
  return preset==='0'?'off':preset==='2'?'msaa':'smooth'
 }catch{return 'msaa'}
}
const activeAA=antialiasMode();
const gl=canvas.getContext('webgl',{antialias:activeAA==='msaa',alpha:false,powerPreference:'high-performance'});let state=null,me=null,myId=null,ws=null,joined=false,offset=0,cam={x:5,z:5,yaw:0,pitch:0},yaw=0,pitch=0,keys=new Set(),mouse=false,seq=0,shots=[],poses=new Map(),lastRound=0,lastAlive=false,lastHP=100,kick=0,flash=0,hit=0,damage=0,lastFrame=performance.now(),toastTimer=0,chatOpen=false,audio=null,mode='join',viewId=null,board=false,weaponBob=0;
let lastPredictionAt=performance.now();
let diag={frame:0,cpu:0,net:0,input:0,draw:0,correction:0,packets:0},diagSince=performance.now(),lastRAF=0;
const safeMode=()=>document.getElementById('safeMotion').checked;
const simpleActors=()=>document.getElementById('simpleActors').checked;
const diagMark=(k,v)=>{diag[k]=Math.max(diag[k],v)};

let predicted=null, predictionVersion=0, extrapolation=null, simAcc=0, pendingInputs=[], correction={x:0,y:0,z:0}, eyeOffset=1.62, particles=[], decals=[], casings=[];
let latency=null,chatScope="all",inspectAt=-10,roundMVP="",lastStep=0;
const SENS=()=>Number($('sens').value)*.0022*(aiming?Number($('zoomSens').value):1);
for(const id of ['sens','zoomSens'])$(id).oninput=()=>$(id+'Value').textContent=Number($(id).value).toFixed(2)+'×';
function show(id,v){const el=$(id),hidden=!v;if(el.hidden!==hidden)el.hidden=hidden;}
function text(id,t){const el=$(id),v=String(t);if(el.textContent!==v)el.textContent=v;}
function send(m){if(ws?.readyState===WebSocket.OPEN)ws.send(JSON.stringify(m));}
function toast(s){text('toast',s);$('toast').style.display='block';clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('toast').style.display='none',2500);}
function addChat(s){const e=document.createElement('div');e.textContent=s;$('chatlog').append(e);while($('chatlog').children.length>5)$('chatlog').firstChild.remove();setTimeout(()=>e.remove(),9000);}
function play(freq=150,dur=.08,volume=.06,type='triangle'){volume*=Number($('volume').value);if(!$('sound').checked||!audio||volume<=0)return;try{let o=audio.createOscillator(),g=audio.createGain();o.type=type;o.frequency.setValueAtTime(freq,audio.currentTime);o.frequency.exponentialRampToValueAtTime(Math.max(25,freq*.38),audio.currentTime+dur);g.gain.setValueAtTime(Math.max(.001,volume),audio.currentTime);g.gain.exponentialRampToValueAtTime(.001,audio.currentTime+dur);o.connect(g).connect(audio.destination);o.start();o.stop(audio.currentTime+dur);}catch{}}
function emitAudio(...args){try{if(typeof ImpactAudio!=='undefined')ImpactAudio.emit(...args);else if(!audioMissing){audioMissing=true;logDiag('AUDIO MODULE MISSING');}}catch(e){logDiag('AUDIO ERROR '+e.message);}}
let audioMissing=false;
function shotSound(own,w,d,source){emitAudio(w==='twins'?'breach':w,own?.65:.58,own?null:source,true);}
function wallMaterialAt(p,r){
 if(!p)return 'stone';
 let material='stone';
 G.nearby(p[0],p[2],r,w=>{
  if(Math.abs(p[0]-w[0])>w[2]/2+r||Math.abs(p[2]-w[1])>w[3]/2+r||p[1]>w[4]+r||p[1]<G.underside(w)-r)return false;
  if(w[5]==='breach'&&p[1]>.78+r&&p[1]<3.15-r)return false;
  material=w[5];return true;
 });
 return material;
}
function impactMaterial(p){const m=wallMaterialAt(p,.15);return ['crate','seats','boxseats','stage'].includes(m)?'wood':MAP.name==='harbor'?'metal':'stone';}
let networkWorker=null, netGeneration=0, pullPending=false, workerStats={dropped:0,maxGap:0,maxQueue:0}, networkInbox=[];
function connect(){
 const generation=++netGeneration;
 if(networkWorker)networkWorker.terminate();
 networkInbox=[];pullPending=false;
 const endpoint=(location.protocol==='https:'?'wss:':'ws:')+'//'+location.host+'/ws'+roomQuery;
 networkWorker=new Worker('/net-worker.js');
 ws={readyState:0,bufferedAmount:0,send(payload){networkWorker.postMessage({op:'send',generation,payload});}};
 ws.onopen=()=>{text('joinstatus','Serveur connecté. Prêt à rejoindre.');$('joinform').querySelector('button').disabled=false;};ws.onmessage=m=>{if(m.type==='mapChange')changeMap(m.map);if(m.type==='welcome'){if(m.map)changeMap(m.map);myId=m.id;joined=true;show('join',false);show('hud',true);if(mode==='join')setMode('ready');}if(m.type==='error'){if(joined)toast(m.text);text('joinstatus',m.text);$('joinform').querySelector('button').disabled=false;}if(m.type==='state'){const start=performance.now();onState(m);diagMark('net',performance.now()-start);diag.packets++;}if(m.type==='pong'&&typeof m.nonce==='number'){latency=Math.max(0,Math.round(performance.now()-m.nonce));text('netstatus',latency+' ms · '+(state?.players.filter(p=>!p.bot).length||0)+' humains');}};ws.onclose=()=>{joined=false;latency=null;state=null;me=null;myId=null;$('feed').replaceChildren();poses.clear();shots=[];predicted=null;pendingInputs=[];particles=[];decals=[];casings=[];clearVisualFX();lastAlive=false;lastRound=0;lastHP=100;lastPacketAt=0;packetJitter=0;chatOpen=false;show('chatform',false);show('chatlog',true);show('scoreboard',false);show('hud',false);show('join',true);setMode('join');text('joinstatus','Connexion perdue. Reconnexion automatique…');$('joinform').querySelector('button').disabled=true;setTimeout(connect,1500);};
 networkWorker.onmessage=({data:m})=>{if(m.generation!==netGeneration)return;pullPending=false;ws.bufferedAmount=m.buffered;workerStats=m;networkInbox=m.batch;if(m.maxGap>350)logDiag('WORKER OBSERVED GAP '+m.maxGap.toFixed(1)+'ms · coalesced '+m.dropped);};
 networkWorker.onerror=e=>{logDiag('WORKER ERROR '+e.message);ws.readyState=3;networkWorker.terminate();networkWorker=null;networkInbox=[];pullPending=false;ws.onclose();};
 networkWorker.postMessage({op:'connect',generation,url:endpoint});
}
function drainNetwork(){
 const start=performance.now();let count=0;
 while(networkInbox.length&&count<8&&performance.now()-start<4){
  const m=networkInbox.shift();count++;
  if(m.type==='transportOpen'){ws.readyState=1;ws.onopen();}
  else if(m.type==='transportClose'){ws.readyState=3;networkWorker.terminate();networkWorker=null;ws.onclose();networkInbox=[];break;}
  else if(m.type==='transportError'){logDiag(m.text);}
  else {try{ws.onmessage(m);}catch(e){logDiag('STATE ERROR '+(e.stack||e));console.error(e);}}
 }
 if(networkWorker&&!pullPending&&!networkInbox.length){pullPending=true;networkWorker.postMessage({op:'pull',generation:netGeneration,wait:true});}
}

window.addEventListener('hat-change',()=>{if(joined)send({type:'hat',...Identity.outfit()})});
function setMode(next){if(joined&&next!==mode&&(next==='pause'||mode==='pause'))send({type:'pause',on:next==='pause'});if(next!=='game'&&chatOpen){chatOpen=false;$('chatinput').blur();show('chatform',false);show('chatlog',true)}if(next!=='game')$('doorHint').hidden=true;if(next!=='game'&&board){board=false;show('scoreboard',false);}show('ready',next==='ready');show('matchEnd',next==='results');if(next!=='game')lockPending=false;mode=next;keys.clear();mouse=false;aiming=false;show('pause',next==='pause');show('buy',next==='buy');if(next!=='game'&&document.pointerLockElement===canvas)document.exitPointerLock();if(next==='buy')renderBuy();if(next==='pause')selectPause('home');}
let recentUnlock=-1000,lockPending=false,rawAttempt=false;
function capture(){if(state?.phase==='match')return;if(!joined||chatOpen||lockPending||!document.hasFocus())return;if(document.pointerLockElement===canvas){setMode('game');return;}document.activeElement?.blur();try{audio??=new (window.AudioContext||window.webkitAudioContext)();audio.resume();}catch{}lockPending=true;setTimeout(()=>{if(lockPending&&document.pointerLockElement!==canvas)lockFailed()},1800);
 const normal=()=>{rawAttempt=false;if(!lockPending)return;try{canvas.requestPointerLock()?.catch(()=>{if(lockPending)lockFailed()})}catch{lockFailed()}};
 if(!$('rawMouse').checked){normal();return}
 rawAttempt=true;
 try{const promise=canvas.requestPointerLock({unadjustedMovement:true});if(promise)promise.catch(normal);else rawAttempt=false}catch{normal()}}
$('joinform').addEventListener('submit',e=>{e.preventDefault();let name=$('name').value.trim();if(!name)return;try{localStorage.setItem('lockdown.name',name);}catch{}send({type:'join',name,...Identity.outfit(),password:$('roomPassword').value,team:$('teamChoice').value});$('joinform').querySelector('button').disabled=true;});try{$('name').value=localStorage.getItem('lockdown.name')||'';}catch{}
$('debughud').onchange=()=>document.body.classList.toggle('show-stats',$('debughud').checked);$('resume').onclick=()=>{setMode('ready');capture()};$('closebuy').onclick=capture;$('buyArmor').onclick=()=>send({type:'buy',id:'armor'});canvas.addEventListener('click',()=>{if(joined&&mode==='ready')capture();});function lockFailed(){lockPending=false;if(joined&&!chatOpen&&mode!=='results'){setMode('ready');}}
$('readyBtn').onclick=capture;
$('menuBtn').onclick=()=>setMode('pause');
document.addEventListener('keydown',e=>{
 if(chatOpen&&e.code==='Escape'){e.preventDefault();endChat();return}if(!joined||chatOpen||mode==='results'||e.repeat||e.defaultPrevented)return;
 if(e.code==='Escape'||(e.code==='KeyP'&&!['INPUT','SELECT'].includes(e.target.tagName))){
  if(e.code==='Escape'&&performance.now()-recentUnlock<240)return;if(mode==='game'||mode==='ready')setMode('pause');
  else if(mode==='pause'||mode==='buy'){setMode('ready');capture()}
 }
});
document.addEventListener('pointerlockerror',()=>{if(lockPending&&!rawAttempt)setTimeout(()=>{if(lockPending&&document.pointerLockElement!==canvas)lockFailed()},300)});document.addEventListener('pointerlockchange',()=>{const requested=lockPending;lockPending=rawAttempt=false;if(document.pointerLockElement===canvas){if(joined&&!chatOpen&&requested&&document.hasFocus()){setMode('game');}else if(mode!=='game'){document.exitPointerLock();}}else if(mode==='game'&&!chatOpen){recentUnlock=performance.now();setMode(document.hasFocus()&&!document.hidden?'pause':'ready');sendInput();}});
function releaseControls(){lockPending=rawAttempt=false;keys.clear();mouse=false;aiming=false;board=false;show('scoreboard',false);if(joined&&mode==='game'&&!chatOpen)setMode('ready');sendInput();}
window.addEventListener('blur',releaseControls);document.addEventListener('visibilitychange',()=>{if(document.hidden)releaseControls();});document.addEventListener('mousemove',e=>{if(document.pointerLockElement===canvas&&mode==='game'&&!chatOpen&&document.hasFocus()&&Number.isFinite(e.movementX+e.movementY)){sway=clamp(sway+e.movementX*.016,-1,1);yaw+=e.movementX*SENS();pitch=clamp(pitch-e.movementY*SENS(),-1.35,1.35);}});
document.addEventListener('mousedown',e=>{if(!chatOpen&&document.pointerLockElement===canvas&&mode==='game'&&e.button===2&&me?.alive&&['sniper','marksman'].includes(me.weapon))aiming=!aiming;if(!chatOpen&&document.pointerLockElement===canvas&&mode==='game'&&e.button===0){mouse=true;sendInput();if(me&&!me.alive){const candidates=spectators();const i=candidates.findIndex(p=>p.id===viewId);viewId=candidates[(i+1)%candidates.length]?.id||null;}}});document.addEventListener('mouseup',e=>{if(e.button===0){mouse=false;sendInput();}});document.addEventListener('contextmenu',e=>e.preventDefault());
$('sens').oninput();$('zoomSens').oninput();
const keymap={KeyW:'forward',KeyS:'back',KeyA:'left',KeyD:'right',ShiftLeft:'walk',ShiftRight:'walk',KeyR:'reload',KeyE:'use',Space:'jump',KeyC:'crouch'};
document.addEventListener('keydown',e=>{if(!joined||chatOpen||mode==='results'||['INPUT','SELECT'].includes(e.target.tagName)||(e.target.tagName==='BUTTON'&&!(mode==='buy'&&e.code==='KeyB')))return;if(e.code==='Tab'){if(mode!=='game')return;e.preventDefault();board=true;show('scoreboard',true);renderScore();return;}if(e.repeat)return;if(e.code==='KeyB'){e.preventDefault();if(zombieMode){toast('Approche-toi des bornes numérotées et appuie sur [E].');return;}if(forcedGun||state?.rules?.knifeOnly){toast('Arme imposée dans ce mode.');return;}if(mode==='buy'){capture();}else if((state?.phase==='buy'||deathmatch&&state?.phase==='live')&&me?.alive)setMode('buy');else toast('Achats indisponibles hors phase d’achat.');return;}if(mode!=='game')return;if(zombieMode&&!board&&me?.alive&&state.horde?.wave.Remix){
 const pick=state.horde.run.Offer?.[['Digit6','Digit7','Digit8'].indexOf(e.code)],id=pick||(e.code==='KeyQ'?'pulse':e.code==='KeyN'?'vote':'');
 if(id){e.preventDefault();send({type:'zaction',id});return}
}if(e.code==='KeyU'){send({type:'door'});return;}if(['Digit3','Digit4','Digit5','KeyV'].includes(e.code)){send({type:'utility',kind:({Digit3:'frag',Digit4:'smoke',Digit5:'flash',KeyV:'melee'})[e.code]});return;}if(e.code==='KeyX'){aiming=false;send({type:'select',id:'knife'});return;}if(e.code==='KeyG'){send({type:'drop'});return;}if(e.code==='KeyF'){if(me?.alive&&!(state.you.reloadAt>performance.now()/1000-offset))inspectAt=performance.now()/1000;return;}if(e.code==='KeyH'){send({type:'pickup'});return;}if(e.code==='KeyT'||e.code==='KeyY'){e.preventDefault();chatScope=e.code==='KeyY'&&!solo?'team':'all';$('chatinput').placeholder=chatScope==='team'?'Message à ton équipe…':'Message à tous…';chatOpen=true;keys.clear();mouse=false;show('chatform',true);show('chatlog',false);$('chatinput').focus();$('chatinput').placeholder='Entrée · envoyer     Échap · annuler';return;}if(e.code==='Digit1'||e.code==='Digit2')aiming=false;if(e.code==='Digit1')send({type:'select',id:state?.you.primary||state?.you.secondary||'pistol'});if(e.code==='Digit2')send({type:'select',id:state?.you.secondary||(forcedGun?state?.you.primary:'pistol')});if(keymap[e.code]){e.preventDefault();keys.add(keymap[e.code]);if(e.code==="KeyR"||(zombieMode&&e.code==="KeyE"))sendInput();}});
document.addEventListener('keyup',e=>{if(e.code==='Tab'){board=false;show('scoreboard',false);}if(keymap[e.code])keys.delete(keymap[e.code]);if(e.code==="KeyR"||(zombieMode&&e.code==="KeyE"))sendInput();});$('chatform').onsubmit=e=>{e.preventDefault();let value=$('chatinput').value.trim();if(value)send({type:'chat',text:value,scope:chatScope});endChat();};$('chatinput').addEventListener('keydown',e=>{if(e.key==='Escape'){e.stopPropagation();endChat()};});document.addEventListener('pointerdown',e=>{if(chatOpen&&!$('chatform').contains(e.target)){e.preventDefault();e.stopImmediatePropagation();endChat()}},true);function endChat(){if(!chatOpen)return;chatOpen=false;$('chatinput').value='';$('chatinput').blur();show('chatform',false);show('chatlog',true);if(mode==='results')return;if(document.pointerLockElement===canvas){setMode('game');return}setMode('ready');capture();}
function currentInput(){const active=mode==='game'&&!chatOpen&&document.pointerLockElement===canvas&&document.hasFocus()&&!document.hidden;let m={yaw,pitch,active,fire:mouse&&active};for(const k of Object.values(keymap))m[k]=active&&keys.has(k);if($('autoreload').checked&&active&&me?.alive&&state?.you.ammo===0&&state.you.reserve>0&&!state.you.reloadAt)m.emptyReload=me.weapon;return m;}
function sendInput(){if(!joined||!me||!me.alive)return;let m={type:'input',...currentInput()};send(m);}
// Transmit and predict together at a fixed timestep; immediate mouse messages only update fire.
function inputTick(){if(!joined||!me?.alive||ws?.readyState!==WebSocket.OPEN||ws.bufferedAmount>8192)return;let m={type:'input',seq:++seq,...currentInput()};send(m);if(state.phase==='live'&&predicted&&!safeMode()){const start=performance.now();pendingInputs.push(m);if(pendingInputs.length>12)pendingInputs.shift();predicted.yaw=m.yaw;G.physics(predicted,m,!!state.you.action);lastPredictionAt=performance.now();predictionVersion++;diagMark('input',performance.now()-start);}}
setInterval(inputTick,25);
setInterval(()=>{if(joined)send({type:'ping',nonce:performance.now()});},2000);
for(const id of ['sens','zoomSens','rawMouse','sound','ambience','volume','blood','gore','impactfx','hitmarkers','crosscolor','quality','graphics','fpslimit','showfps','fov','autoreload','casings','debughud','diagOverlay','safeMotion','simpleActors','antiAlias','lightWash','sceneryShadows','combatVFX','feedHighlights','blastDetail','motionFX','colorGrade','muzzleSmoke','impactDust','postBloom','postHeat','postTone','ambientMotion','ambientWeather']){const el=$(id);try{let saved=localStorage.getItem('lockdown.'+id);if(saved!==null){if(el.type==='checkbox')el.checked=saved==='true';else el.value=saved;}}catch{}el.addEventListener('change',()=>{try{localStorage.setItem('lockdown.'+id,el.type==='checkbox'?String(el.checked):el.value);}catch{}document.documentElement.style.setProperty('--cross-color',$('crosscolor').value);if(['postBloom','postHeat','postTone'].includes(id))postFailed=false;applyVideo();});}
document.documentElement.style.setProperty('--cross-color',$('crosscolor').value);
function applyVideo(){$('sens').oninput();$('zoomSens').oninput();document.body.classList.toggle('show-stats',$('debughud').checked);document.body.classList.toggle('show-fps',$('showfps').checked);document.body.classList.toggle('low-graphics',Number($('graphics').value)===0);show('fpscounter',$('showfps').checked);}
applyVideo();
$('fullscreen').onclick=async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen();}catch{toast('Plein écran indisponible.');}};
document.addEventListener('wheel',e=>{if(mode!=='game'||!me?.alive||!state?.you.primary)return;e.preventDefault();aiming=false;send({type:'select',id:me.weapon===(state.you.secondary||'pistol')?state.you.primary:(state.you.secondary||'pistol')});},{passive:false});
async function serverStatus(){if(joined)return;try{let res=await fetch('/health'+roomQuery,{cache:'no-store'});if(!res.ok)return;let info=await res.json();text('serverstatus',zombieMode?info.humans+'/12 survivants · Vagues infinies':info.humans+'/12 joueurs · '+(info.bots?info.bots+' cible / équipe':'Sans bots')+' · '+info.goal+(deathmatch?' kills':' manches'));}catch{}}
serverStatus();setInterval(serverStatus,4000);
let serverDiagPending=false;setInterval(async()=>{if(!joined||serverDiagPending)return;serverDiagPending=true;try{const r=await fetch('/health'+roomQuery,{cache:'no-store',signal:AbortSignal.timeout(4000)});if(r.ok){const h=await r.json();logDiag('SERVER TICKS '+h.tickCount+' MAX TICK '+h.tickMaxMs+'ms HUMANS '+h.humans);}}catch(e){logDiag('SERVER HEALTH '+e.message);}finally{serverDiagPending=false;}},5000);
function spectators(){return state?.players.filter(p=>p.alive&&(solo||p.team===me?.team))||[];}
let lastPacketAt=0,packetGap=50,packetJitter=0,lastPanelUpdate=0,lastScoreUpdate=0;
const fallen=[],seenActors=new Set();function onState(s){Presentation.hydrate(s);syncBroken(s.broken||[]);const arrival=performance.now();if(lastPacketAt){const gap=arrival-lastPacketAt;packetGap=packetGap*.9+gap*.1;packetJitter=packetJitter*.9+Math.abs(gap-50)*.1;}lastPacketAt=arrival;let oldPhase=state?.phase,oldEpoch=state?.epoch;state=s;MAP.rules=s.rules||{};predictionVersion++;text('pauseHeading',s.paused?'Partie en pause':s.players.filter(p=>!p.bot).length>1?'Partie en ligne · en cours':'Menu de partie');
const sample=arrival/1000-s.time;offset=s.paused||oldPhase==null||Math.abs(sample-offset)>.5?sample:offset*.9+sample*.1;me=s.players.find(p=>p.id===myId);if(!me)return;if(s.horde)Presentation.horde(s,me,G,originalWalls);Identity.observe(s,me,roomId,solo);if(s.phase==='match'){if(oldPhase!=='match'||mode!=='results'){if(oldPhase!=='match')recordProfile(s);chatOpen=false;show('chatform',false);show('chatlog',true);board=false;show('scoreboard',false);setMode('results');sendInput();}renderFinale(s);}else if(oldPhase==='match'||mode==='results'){setMode('ready');}if(arrival-lastPanelUpdate>=250||oldPhase!==s.phase||oldEpoch!==s.epoch){lastPanelUpdate=arrival;updateLobbyTools(s);}seenActors.clear();for(const p of s.players){seenActors.add(p.id);let v=poses.get(p.id);if(!v||(!v.alive&&p.alive)||Math.hypot(v.x-p.x,v.z-p.z)>8){v={...p,tx:p.x,tz:p.z,ty:p.y,stance:p.crouch?1:0};poses.set(p.id,v);}else{v.tx=p.x;v.tz=p.z;v.ty=p.y;v.crouch=p.crouch;v.targetYaw=p.yaw;v.targetPitch=p.pitch;if(v.alive&&!p.alive)v.deadAt=performance.now()/1000;v.dual=p.dual;v.pairReload=p.pairReload;v.hat=p.hat;v.suit=p.suit;v.skin=p.skin;v.glove=p.glove;v.title=p.title;v.down=p.down;v.alive=p.alive;v.team=p.team;v.name=p.name;v.weapon=p.weapon;v.vx=p.vx;v.vz=p.vz;v.vy=p.vy;v.grounded=p.grounded;v.protected=p.protected;}}for(const [id,v] of poses)if(!seenActors.has(id)){
 if(zombieMode&&v.bot&&oldEpoch===s.epoch&&s.phase==='live'&&s.events.some(e=>e.type==='kill'&&e.victimId===id)){
  v.alive=false;v.deathFloor=Math.max(0,v.y);
 if($('blood').checked&&v.y>=0&&v.y<.1&&G.wallRay([v.x,.4,v.z],[0,-1,0],.8)<.5){
 decalAt([v.x,0,v.z],[0,-1,0],true);decals[decals.length-1].r=.28+Math.random()*.13;
 }v.expires=arrival+6500;
  const hit=s.events.find(e=>e.type==='hit'&&e.victim===id&&e.fatal);if(hit)Characters.mark(v,hit);
  fallen.push(v);if(fallen.length>10)retireBody();
 }
 poses.delete(id)
}
if(oldEpoch!==s.epoch||s.phase==='match')while(fallen.length)retireBody();
const resetPose=(oldEpoch!==s.epoch)||(oldPhase==='match'&&s.phase!=='match')||(!zombieMode&&s.round!==lastRound)||(!lastAlive&&me.alive)||(s.phase==='buy'&&oldPhase!=='buy');if(resetPose){if(oldEpoch!==s.epoch||s.round!==lastRound)for(const p of poses.values()){p.rag=null;p.lastRig=null;p.wounds=null;p.lastHitDir=null;p.fatalHead=false;p.blastDeath=false;}if(oldEpoch!==s.epoch)$('feed').replaceChildren();deathcam=null;$('streakflash').classList.remove('pop');roundMVP="";particles=[];if(!zombieMode||oldEpoch!==s.epoch)decals=[];casings=[];if(oldEpoch!==s.epoch||s.round!==lastRound)clearVisualFX();shots=[];pendingInputs=[];predicted=null;correction={x:0,y:0,z:0};if(me.alive){cam.x=me.x;cam.z=me.z;yaw=me.yaw;pitch=me.pitch;cam.yaw=yaw;cam.pitch=pitch;}viewId=null;aiming=false;lastRound=s.round;}if(lastAlive&&!me.alive){aiming=false;viewId=spectators()[0]?.id||null;mouse=false;play(80,.3,.08,'sawtooth');}if(me.hp<lastHP&&me.alive){damage=.24;play(75,.1,.045);}lastHP=me.hp;lastAlive=me.alive;
if(me.alive){let old=predicted;pendingInputs=pendingInputs.filter(m=>m.seq>s.you.seq).slice(-12);predicted={...me};if(s.phase==='live'&&!safeMode())for(const m of pendingInputs){predicted.yaw=m.yaw;G.physics(predicted,m,!!s.you.action);}else pendingInputs=[];if(resetPose)lastPredictionAt=performance.now();if(old&&!resetPose&&!safeMode()){let dx=old.x-predicted.x,dy=old.y-predicted.y,dz=old.z-predicted.z;diagMark('correction',Math.hypot(dx,dy,dz));if(Math.hypot(dx,dy,dz)<1.5){correction.x=clamp(correction.x+dx,-.35,.35);correction.y=clamp(correction.y+dy,-.25,.25);correction.z=clamp(correction.z+dz,-.35,.35);}else correction={x:0,y:0,z:0};}}else{predicted=null;pendingInputs=[];}

for(const e of s.events){if(e.type==='deathcam'&&e.id===myId&&deathmatch){deathcam={...e,start:performance.now()/1000};}if(e.type==='utilityUse'&&e.id===myId){
 const now=performance.now()/1000;inspectAt=-10;
 if(e.kind==='melee'&&me?.weapon==='knife'){bladeAt=now;emitAudio('knife',.29)}
 else{utilityAnim=now;play(190,.12,.05)}
}if(e.type==='chain'){bolts38.push({at:performance.now(),path:e.path});play(358,.16,.06,'sawtooth')}if(e.type==='plank')emitAudio('wood',.3,e.pos);
if(e.type==='nova'){rings38.push({at:performance.now(),p:e.pos,bad:e.danger});play(e.danger?61:185,.45,.11)}
if(e.type==='plunge'){
 if(e.victim===myId)toast(e.kind==='splash'?'Plongeon parfait. 10/10.':'La gravité gagne encore.');
 emitAudio(e.kind==='splash'?'wood':'hit',.45,e.pos);
 if($('combatVFX').checked)for(let i=0;i<18&&burstFX.length<150;i++)burstFX.push({p:e.pos.slice(),v:[Math.sin(i*2.4)*3,3+i%5,Math.cos(i*2.4)*3],life:.54,max:.54,size:.12,c:i%2?[.29,.87,1]:[1,1,1]});
}if(e.type==='door')emitAudio('metal',.45,e.pos,true);if(e.type==='propBreak'){propDebris(e);emitAudio(['glass','lamp','cell'].includes(e.material)?'metal':'wood',.5,e.pos,true);}if(e.type==='utilityBurst'){emitAudio(['launcher','cell'].includes(e.kind)?'frag':e.kind,.85,e.pos,true);burstVisual(e);}if(e.type==='shot'){
 const actor=poses.get(e.id);
 if(actor&&e.hand&&actor.dual&&actor.weapon===e.weapon){(actor.firedAt??={})[e.hand]=arrival;actor.lastHand=e.hand}
 if(e.impact)emitAudio(impactMaterial(e.to),.27,e.to);shots.push({...e,life:.17,age:0});if(shots.length>160)shots.shift();if(e.id===myId){inspectAt=-10;kick=Math.min(1.5,kick+({breach:1.48,legacy:.88,swift:.40,warden:1.15,deagle:1.35,pistol:.76,compact:.28,smg:.39,rifle:.82,carbine:.55,marksman:.95,sniper:1.25,heavy:.64}[e.weapon]||.65));const profile=gunFeel[e.weapon]||gunFeel.pistol;const ti=performance.now()/1000;recoilIndex=ti-recoilLast>.35?0:recoilIndex+1;recoilLast=ti;recoilRoll=profile[1]*[1,-.5,-1,.35,.8][recoilIndex%5];recoilPitch=Math.min(.17,recoilPitch+profile[0]);flash=.07;shotSound(true,e.weapon,0);}else{shotSound(false,e.weapon,Math.hypot(cam.x-e.from[0],cam.z-e.from[2]),e.from);}}if(e.type==='hit'){Characters.mark(poses.get(e.victim),e);
 bloodBurst(e);emitAudio('hit',.25,e.pos);}if(e.type==='hit'&&e.id===myId){hit=$('hitmarkers').checked?.18:0;$('hit').classList.toggle('head-hit',!!e.head);$('hit').classList.remove('kill-hit');play(e.head?850:530,.07,.055);}if(e.type==='level'&&e.id===myId){toast('NOUVELLE ARME · '+WEAPONS[e.weapon].name);play(960,.18,.09);aiming=false;}if(e.type==='streak'){if(e.count>=2){text('streakflash',e.count+' KILL STREAK');$('streakflash').classList.remove('pop');void $('streakflash').offsetWidth;$('streakflash').classList.add('pop');play(600+Math.min(6,e.count)*90,.13,.055);}}if(e.type==='kill'){if(e.killerId===myId){emitAudio('kill',.24);if($('hitmarkers').checked){hit=.24;$('hit').classList.add('kill-hit');}};if(!zombieMode||s.players.some(p=>p.id===e.victimId&&!p.bot))KillFeed.push($('feed'),e,myId,solo,$('feedHighlights').checked,WEAPONS);}if(e.type==='receipt'&&e.id===myId){toast(zName(e.item)+(e.cost?' · −'+e.cost+' pts':' · Équipé'));play(760,.13,.08);}if(e.type==='notice'){addChat('› '+e.text);if(e.text.includes('Charge posée'))play(480,.2,.07);}if(e.type==='chat')addChat('['+(e.scope==='team'?'ÉQUIPE':e.team)+'] '+e.name+' : '+e.text);if(e.type==='pickup'){toast(WEAPONS[e.weapon].name+' récupéré');play(530,.08,.035);}if(e.type==='result'){roundMVP=e.mvp||'';play(320,.4,.07);}}
if(mode==='buy'&&s.phase!=='buy'&&!(deathmatch&&s.phase==='live')){setMode('ready');toast('Phase d’achat terminée.');}if(mode==='buy')renderBuy();if(board&&arrival-lastScoreUpdate>=200){lastScoreUpdate=arrival;renderScore();}updateHUD();}
const shopInfo={launcher:["Explosif","Grenade arcade à retardement"],legacy:["Secondaire","Modèle classique"],swift:["Secondaire","Rapide et légère"],warden:["Secondaire","Puissante et lente"],breach:["Shotgun","Six projectiles arcade"],pistol:['Secondaire','Arme de départ'],compact:['PM','Compacte et rapide'],smg:['PM','Combat rapproché'],carbine:['Fusil','Polyvalent et mobile'],rifle:['Fusil','Puissance et précision'],marksman:['Précision','Semi-auto à lunette'],sniper:['Précision','Tirs à longue distance'],heavy:['Soutien','Grand chargeur']};
function renderBuy(){if(!state)return;text('buyMoney','$'+state.you.money);let host=$('items');if(!host.children.length){for(const id of Object.keys(shopInfo)){const w=WEAPONS[id],card=document.createElement('article'),preview=document.createElement('canvas'),head=document.createElement('div'),name=document.createElement('strong'),cat=document.createElement('small'),info=document.createElement('div'),button=document.createElement('button');card.className='weapon-card';card.dataset.weapon=id;preview.width=320;preview.height=130;preview.setAttribute('aria-label','Aperçu '+w.name);head.className='weapon-title';name.textContent=w.name;cat.textContent=shopInfo[id][0];head.append(name,cat);info.className='weapon-info';info.textContent=(id==='breach'?'6×'+w.damage:w.damage)+' DGT · '+w.mag+' MUN · '+(w.auto?'AUTO':'SEMI');button.dataset.id=id;button.type='button';button.onclick=()=>send({type:'buy',id});card.append(head,preview,info,button);host.append(card);Arsenal.preview(id,preview);}}for(const button of host.querySelectorAll('button')){let id=button.dataset.id,w=WEAPONS[id],equipped=(state.you.secondary||'pistol')===id||state.you.primary===id,poor=!deathmatch&&state.you.money<w.cost;button.disabled=equipped||poor||!me?.alive||forcedGun||(id==='launcher'&&state.rules?.headOnly);button.textContent=equipped?(id==='pistol'?'INCLUS':'ÉQUIPÉ'):deathmatch||w.cost===0?'GRATUIT':'$'+w.cost;button.closest('.weapon-card').classList.toggle('equipped',equipped);button.title=poor?'Crédits insuffisants':shopInfo[id][1];}let armor=$('buyArmor');armor.disabled=state.you.armor>=100||state.you.money<650||!me?.alive||forcedGun;armor.textContent=state.you.armor>=100?'ARMURE COMPLÈTE':'ARMURE · $650';text('shopPhase',deathmatch?'Arsenal gratuit':'Phase d’achat');}

function hsPercent(headshots,kills){return kills>0?Math.round(100*(headshots||0)/kills)+'%':'—';}
function renderScore(){if(!state)return;let host=$('scoreRows');host.replaceChildren();if(zombieMode&&state.horde){
 const guide=document.createElement('div');guide.className='z-guide';
 const heading=document.createElement('h3');heading.textContent='Bornes du radar  /  '+state.you.money+' pts';host.append(heading);
 state.horde.wave.Shops.forEach((s,i)=>{
  const row=document.createElement('div'),info=zItems[s.ID],color=info?.[2]||[.24,.93,1];
  row.style.setProperty('--station','rgb('+color.map(v=>Math.round(v*255)).join(',')+')');
  const num=document.createElement('b'),label=document.createElement('span'),price=document.createElement('strong');
  const refill=[state.you.primary,state.you.secondary].includes(s.ID),cost=refill?250:price38(s),owned=zOwned(s.ID);
  num.textContent=i+1;label.textContent=zName(s.ID)+(s.Y>5?' · Étage 2':s.Y>1?' · Balcon':'')+(refill?' · Munitions':info?' · '+info[1]:'');
  price.textContent=s.ID==='grid'?(state.horde.wave.Power?'En ligne':'Activer'):zOffline(s.ID)?'Hors tension':owned?'✓ Acquis':cost+' pts';
  price.classList.toggle('affordable',owned||state.you.money>=cost);
  row.classList.toggle('near',i===state.horde.near);row.append(num,label,price);
  guide.append(row);
  });host.append(guide);
 const notes=document.createElement('p'),run=state.horde.run;
 notes.textContent='E · Achat / réparation / secours   —   V · Mêlée   —   3 · Grenade'+(state.horde.wave.Remix?'   —   Q · Onde   —   '+Object.entries(run.Build||{}).map(([k,v])=>talents38[k][0]+' ×'+v).join(' · '):'');
 host.append(notes);
}let rh=$('roundhistory');rh.replaceChildren();for(const r of state.history||[]){let el=document.createElement('span');el.className='roundpip '+(r.winner==='T'?'t':'ct');el.textContent=r.round;el.title=r.why+(r.mvp?' · MVP '+r.mvp:'');rh.append(el);}for(const t of (zombieMode?['T']:solo?['FFA']:['T','CT'])){let h=document.createElement('h3');h.className=t;h.textContent=zombieMode?'SURVIVANTS  /  VAGUE '+state.round:solo?'CLASSEMENT INDIVIDUEL':(t==='T'?'ATTAQUANTS':'DÉFENSEURS')+'  /  '+state.score[t];let table=document.createElement('table');table.className='scoretable';for(const row of [['JOUEUR','K','D','A','HS','HS %','SÉRIE','ÉTAT'],...state.players.filter(p=>solo||p.team===t).sort((a,b)=>b.kills-a.kills).map(p=>[p.name+(p.id===myId?' (toi)':''),p.kills,p.deaths,p.assists||0,p.headshots||0,hsPercent(p.headshots,p.kills),p.bestStreak||0,p.alive?'Vivant':zombieMode?(p.down>state.time?'À terre':'En attente'):'Éliminé',p.id])]){let tr=document.createElement('tr');if(row[8]===myId)tr.classList.add('me');if(row[7]==='Éliminé')tr.classList.add('eliminated');for(const value of row.slice(0,8)){let td=document.createElement(row[0]==='JOUEUR'?'th':'td');td.textContent=value;tr.append(td);}table.append(tr);}host.append(h,table);}}
document.body.dataset.mode=gameMode;
function updateHUD(){if(!me||!state)return;const s=state,u=s.you;if(zombieMode){if(!s.horde)return;zombieHUD();}else{text("utilityHUD",gameMode==='chamber'?"[X] COUTEAU · Un kill = une balle":forcedGun||state.rules?.knifeOnly?"[X] COUTEAU":`[3] HE ${state.you.utility?.frag||0} · [4] SMOKE ${state.you.utility?.smoke||0} · [5] FLASH ${state.you.utility?.flash||0}`);if(deathmatch){
 const leading=solo?me.kills:Math.max(s.score.T,s.score.CT);
 document.querySelector('.top').style.setProperty('--race',Math.min(100,100*leading/s.goal)+'%');
 }
 text('ts',solo?me.kills:s.score.T);text('cts',solo?Math.max(0,...s.players.map(p=>p.kills)):s.score.CT);for(const t of ['T','CT'])text(t==='T'?'ta':'cta',solo?'':s.players.filter(p=>p.team===t&&p.alive).length+' vivants');text('streakhud',me.streak>=2?me.streak+' × SÉRIE':'');text('phase',deathmatch?modeTitle.toUpperCase()+' · '+s.goal+' kills':(gameMode==='elimination'?'Élimination · ':'Manche ')+s.round+' / '+s.goal+' à gagner');text('netstatus',(latency===null?'—':latency+' ms')+' · '+s.players.filter(p=>!p.bot).length+' humains');text('roundinfo',gameMode==='gungame'?me.kills+'/'+s.goal+' kills · ARME ALÉATOIRE':gameMode==='chamber'?'Une balle · élimination = recharge':gameMode==='instagib'?'Un tir, un kill':deathmatch?'Respawn · [B] Arsenal':gameMode==='elimination'?'Éliminer l’équipe adverse':s.bomb.state==='planted'?'CHARGE ACTIVE / '+s.bomb.site:me.team==='T'?'Attaquer':'Défendre');$('hp').parentElement.style.setProperty('--level',me.hp+'%');text('money','$'+u.money);}text('hp',me.hp);$('armor').parentElement.style.setProperty('--level',u.armor+'%');$('hp').classList.toggle('low',me.hp<=25);$('ammo').classList.toggle('low',me.weapon!=='knife'&&u.ammo<=3);text('armor',u.armor);text('gunname',(me.dual&&me.weapon!=='twins'?'2× ':'')+(zombieMode?zName(me.weapon):WEAPONS[me.weapon].name)+(state.horde?.forged?.[me.weapon]?' ◆'+state.horde.tiers[me.weapon]:''));text('ammo',me.weapon==='knife'?'—':u.ammo);text('reserve',me.weapon==='knife'?'':'/ '+u.reserve);let slots=$('slots'),slotKey=[u.primary,u.secondary,me.weapon,s.bomb.carrier===myId,s.rules?.knifeOnly].join('|');if(slots.dataset.key===slotKey)return;slots.dataset.key=slotKey;slots.replaceChildren();for(const [key,id] of (s.rules?.knifeOnly?[['X','knife']]:forcedGun?[['1',u.primary||u.secondary],['X','knife']]:[['1',u.primary],['2',u.secondary||'pistol'],['X','knife']]))if(id){let e=document.createElement('span');e.className=id===me.weapon?'active':'';e.textContent=(key?key+' · ':'')+WEAPONS[id].name;slots.append(e);}if(s.bomb.carrier===myId){let e=document.createElement('span');e.textContent='◆ CHARGE';slots.append(e);}}
function updateDoorHint(){
 const el=$('doorHint');
 const door=mode==='game'&&!chatOpen&&state?.phase==='live'&&me?.alive&&me.y<=1.9&&doorPanels.find(([x,z,w,d,h,m])=>{
  if(m!=='door'||board||zombieMode&&state.horde.gate>=0)return false;
  const dx=clamp(me.x,x-w*.5,x+w*.5)-me.x,dz=clamp(me.z,z-d*.5,z+d*.5)-me.z,eye=me.y+(me.crouch?1.04:1.62),dy=1.2-eye,l=Math.hypot(dx,dy,dz);
  return dx*Math.sin(yaw)+dz*Math.cos(yaw)>l*.54&&Math.hypot(dx,dz)<1.75&&(l<.1||G.wallRay([me.x,eye,me.z],[dx/l,dy/l,dz/l],l)>=l-.08);
 });
 el.hidden=!door;if(door)el.textContent=MAP.walls.includes(door)?'[ U ]   OUVRIR LA PORTE':'[ U ]   FERMER LA PORTE';
}
function clockHUD(){updateDoorHint();if(!state||!me)return;if(zombieMode)return;let t=performance.now()/1000-offset,s=state,u=s.you,remaining=Math.max(0,Math.ceil((s.phase==='live'&&s.bomb.state==='planted'?s.bomb.explodeAt:s.endAt)-t));if(s.phase==='waiting')remaining=0;text('timer',String(Math.floor(remaining/60)).padStart(2,'0')+':'+String(remaining%60).padStart(2,'0'));let title='',hint='';if(s.phase==='waiting'){title='EN ATTENTE DE JOUEURS';hint='Sans bots · '+s.players.filter(p=>!p.bot).length+'/2 humains minimum. [Échap] Inviter un ami.';}else if(s.phase==='buy'){title='PHASE D’ACHAT';hint='[B] Choisir ton équipement · départ dans '+remaining+' s';}else if(s.phase==='post'||s.phase==='match'){title=s.phase==='match'?'FIN DU MATCH':s.roundText;hint=(s.phase==='match'?s.roundText+' · nouveau match bientôt':'Prochaine manche dans '+remaining+' s')+(roundMVP?' · MVP : '+roundMVP:'');}else if(!me.alive){title=deathmatch?'RÉAPPARITION…':'SPECTATEUR';hint=deathmatch?'Retour au combat dans '+Math.max(0,(u.respawnAt-t)).toFixed(1)+' s':(state.players.find(p=>p.id===viewId)?.name||'En attente de la prochaine manche')+' · clic pour changer de coéquipier';}else if(s.phase==='live'){if(me.protected&&me.protectedUntil>t)hint='PROTECTION · '+Math.max(0,me.protectedUntil-t).toFixed(1)+' s';if(u.reloadAt>t)hint=me.weapon==='breach'?'CARTOUCHES · '+u.ammo+' / '+WEAPONS.breach.mag+(u.ammo?' · Tir pour interrompre':''):'RECHARGEMENT…';if(s.bomb.state==='planted'){if(me.team==='CT'&&Math.abs(me.y-(s.bomb.y||0))<1.1&&dist(me,s.bomb)<1.55)hint='Maintiens [E] pour désamorcer';else hint='CHARGE ACTIVE — '+s.bomb.site;}else if(s.bomb.carrier===myId){hint=siteAt(me)?'Maintiens [E] pour poser la charge':'Tu portes la charge · rejoins A ou B';}else if(s.bomb.state==='dropped'&&me.team==='T')hint='Charge au sol · récupère-la';}let nearby=me.alive&&s.phase==='live'&&(s.drops||[]).find(d=>dist(me,d)<1.5&&Math.abs(me.y-d.y)<.6);text('pickupHint',nearby?'[H] Récupérer '+WEAPONS[nearby.weapon].name+' · '+nearby.ammo+' / '+nearby.reserve:'');text('banner',title);text('hint',hint);text('movement',me.alive?`${(Math.hypot(predicted?.vx||0,predicted?.vz||0)).toFixed(1)} u/s · ${predicted?.crouch?'CROUCH':predicted?.grounded===false?'AIR':'GROUND'}`:'');show('progress',u.action>0);$('progress').firstElementChild.style.width=clamp(u.action/(u.actionKind==='plant'?3:5)*100,0,100)+'%';show('cross',me.alive&&s.phase==='live'&&zoom<.65);}
// WebGL renderer: procedural meshes, no remote assets.
let program,buffer,staticBuffer,staticCount=0,loc={},skyProgram,skyBuffer,skyLoc={},shadowMesh=null,markBuffer=null,markCount=0,markDirty=true,impactMarks=[],burstFX=[],explosionFX=[];
const identity=new Float32Array([1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1]);
const focal=()=>1/Math.tan(Number($('fov').value)*Math.PI/360);
const qualityLevel=()=>Number($('graphics').value);
let worldGuns=[],windowMesh=null;
const modelScratch=new Float32Array(16);
function modelMatrix(xf,dx=0,dy=0,dz=0){
 const m=modelScratch,o=xf(dx,dy,dz),x=xf(dx+1,dy,dz),y=xf(dx,dy+1,dz),z=xf(dx,dy,dz+1);
 for(let i=0;i<3;i++){m[i]=x[i]-o[i];m[i+4]=y[i]-o[i];m[i+8]=z[i]-o[i];m[i+12]=o[i]}
 m[15]=1;return m
}
function drawMesh(mesh,xf,dx=0,dy=0,dz=0){if(!mesh.count)return;gl.uniformMatrix4fv(loc.uModel,false,modelMatrix(xf,dx,dy,dz));drawArray(mesh.buffer,mesh.count,mesh.first);}
function resetModel(){gl.uniformMatrix4fv(loc.uModel,false,identity);}
function staticMesh(data){const b=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,b);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(data),gl.STATIC_DRAW);return {buffer:b,count:data.length/6};}
const atmospheres={suburb:{horizon:[1,.865,.76],zenith:[.13,.57,.93],sun:[1,.92,.82],cloud:.59},coast:{horizon:[.80,.92,.96],zenith:[.12,.46,.80],sun:[1,.90,.73],cloud:.62},desert:{horizon:[.98,.83,.62],zenith:[.20,.49,.78],sun:[1,.79,.52],cloud:.22},harbor:{horizon:[.73,.87,.92],zenith:[.16,.39,.65],sun:[.93,.95,1],cloud:.76},garden:{horizon:[.83,.93,.85],zenith:[.20,.49,.76],sun:[1,.93,.75],cloud:.57},pit:{horizon:[.98,.72,.55],zenith:[.27,.39,.65],sun:[1,.70,.43],cloud:.42},highlands:{horizon:[.83,.94,.91],zenith:[.18,.52,.83],sun:[1,.94,.81],cloud:.42}};
let desert,harbor,garden,palette,atmosphere;function theme(){atmosphere=atmospheres[MAP.name]||atmospheres.coast;desert=MAP.name==='desert';harbor=MAP.name==='harbor';garden=MAP.name==='garden';palette=desert?{ground:[.81,.69,.49],plaster:[.80,.65,.45],blue:[.31,.58,.59],crate:[.61,.36,.18],sandstone:[.85,.65,.42],fog:[.83,.77,.64]}:{ground:[.76,.78,.70],plaster:[.91,.87,.74],blue:[.27,.56,.68],crate:[.56,.35,.19],sandstone:[.83,.70,.48],fog:[.70,.84,.87]};
if(harbor)Object.assign(palette,{ground:[.52,.60,.65],blue:[.19,.48,.65],crate:[.77,.36,.19],plaster:[.72,.77,.80],fog:[.68,.81,.87]});if(garden)Object.assign(palette,{ground:[.57,.69,.46],plaster:[.86,.81,.65],hedge:[.27,.51,.25],fog:[.75,.86,.79]});
if(MAP.name==='highlands')Object.assign(palette,{ground:[.55,.66,.42],plaster:[.72,.74,.63],sandstone:[.69,.66,.52],fog:[.79,.87,.84]});
if(MAP.name==='pit')Object.assign(palette,{ground:[.61,.59,.55],plaster:[.76,.70,.63],fog:[.82,.72,.67]});
Object.assign(palette,{crate:[.88,.49,.18],hedge:[.26,.7,.31]});
 if(MAP.name==='coast')Object.assign(palette,{plaster:[1,.79,.53],blue:[.17,.72,.83]});
if(MAP.mode==='zombies'){atmosphere={...atmosphere,horizon:[.17,.22,.26],zenith:[.013,.026,.055],sun:[.52,.61,.71]};palette.fog=[.075,.11,.145];}}theme();
text('maptitle',MAP.title);document.body.style.setProperty('--photo','url(/vote-'+MAP.name+'.jpg)');text('joinmode',modeTitle);if(solo){document.body.classList.add('solo-mode');document.querySelector('.team.t small').textContent='TES KILLS';document.querySelector('.team.ct small').textContent='LEADER';}if(deathmatch)document.body.classList.add('respawn-mode');$('leaveLobby').onclick=()=>location.href='/';text('mapradar',MAP.title.split(' / ')[0]);
function initSky(){skyProgram=gl.createProgram();gl.attachShader(skyProgram,shader(gl.VERTEX_SHADER,`attribute vec2 pos;varying vec2 uv;void main(){uv=pos;gl_Position=vec4(pos,1.0,1.0);}`));gl.attachShader(skyProgram,shader(gl.FRAGMENT_SHADER,`precision mediump float;varying vec2 uv;uniform vec3 right,up,forward,horizon,zenith,sunColor;uniform float aspect,focal,quality,cloudAmount,cloudTime;uniform sampler2D clouds;
 void main(){vec3 d=normalize(forward+right*uv.x*aspect/focal+up*uv.y/focal);float h=max(0.,d.y);vec3 c=mix(horizon,zenith,pow(h,.52));vec3 sun=normalize(vec3(-.55,.72,.42));float sd=max(0.,dot(d,sun));c+=sunColor*(pow(sd,13.)*.19+pow(sd,96.)*.17);c=mix(c,vec3(1.,.98,.88),smoothstep(.9987,.9995,sd));vec2 p=d.xz/(max(.075,d.y)+.16)*3.1+vec2(cloudTime*.035,cloudTime*.018);vec3 layer=texture2D(clouds,p*.125).rgb;
 float n=layer.r;
 if(quality>1.5)n+=.135*(texture2D(clouds,p*.35+vec2(cloudTime*.0012,0.)).b-.5);
 float mask=smoothstep(.465,.747,n)*smoothstep(.035,.18,h)*(1.-smoothstep(.78,1.,h));
 vec3 shade=mix(vec3(.57,.69,.81),mix(vec3(1.),sunColor,.28),smoothstep(.475,.72,n));
 shade+=sunColor*(.08+.3*sd*sd)*smoothstep(.3,.56,layer.g)*(1.-smoothstep(.52,.68,n));
 c=mix(c,shade,mask*cloudAmount);
 gl_FragColor=vec4(clamp(c,0.,1.),1.);}`));gl.linkProgram(skyProgram);if(!gl.getProgramParameter(skyProgram,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(skyProgram));skyLoc.pos=gl.getAttribLocation(skyProgram,'pos');for(let n of ['right','up','forward','aspect','focal','horizon','zenith','sunColor','cloudAmount','quality','cloudTime','clouds'])skyLoc[n]=gl.getUniformLocation(skyProgram,n);skyBuffer=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,skyBuffer);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),gl.STATIC_DRAW);}
function drawSky(right,up,forward){gl.disableVertexAttribArray(loc.aPos);gl.disableVertexAttribArray(loc.aColor);gl.depthFunc(gl.LEQUAL);gl.depthMask(false);gl.useProgram(skyProgram);gl.uniform1i(skyLoc.clouds,2);gl.bindBuffer(gl.ARRAY_BUFFER,skyBuffer);gl.enableVertexAttribArray(skyLoc.pos);gl.vertexAttribPointer(skyLoc.pos,2,gl.FLOAT,false,0,0);gl.uniform3fv(skyLoc.right,right);gl.uniform3fv(skyLoc.up,up);gl.uniform3fv(skyLoc.forward,forward);gl.uniform1f(skyLoc.aspect,canvas.width/canvas.height);gl.uniform1f(skyLoc.focal,focal()+zoom*((me?.weapon==='marksman')?1.3:2.5));gl.uniform3fv(skyLoc.horizon,atmosphere.horizon);gl.uniform3fv(skyLoc.zenith,atmosphere.zenith);gl.uniform3fv(skyLoc.sunColor,atmosphere.sun);gl.uniform1f(skyLoc.cloudAmount,atmosphere.cloud);gl.uniform1f(skyLoc.quality,qualityLevel());gl.uniform1f(skyLoc.cloudTime,$('ambientMotion').checked&&qualityLevel()>0?performance.now()/1000:0);gl.drawArrays(gl.TRIANGLES,0,3);gl.useProgram(program);gl.depthMask(true);gl.depthFunc(gl.LESS);}

function shader(type,source){let s=gl.createShader(type);gl.shaderSource(s,source);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s));return s;}
function initGL(){if(!gl){text('joinstatus','WebGL indisponible. Active l’accélération matérielle.');return false;}
 const prec=gl.getShaderPrecisionFormat?.(gl.FRAGMENT_SHADER,gl.HIGH_FLOAT)?.precision?'highp':'mediump';
 const deriv=prec==='highp'&&!!gl.getExtension('OES_standard_derivatives');
 program=gl.createProgram();
 // Shared projection keeps world, theatre and instanced positions in the
 // same clip space. Variant selection happens when the GPU program links.
 const vertexSource=`
 #ifdef RIG
 attribute vec4 unit,rowX,rowY,rowZ;
 attribute vec3 origin;
 #else
 attribute vec3 aPos,aColor;
 uniform mat4 uModel;
 #endif
 #ifdef HOUSE
 varying ${prec} float ember;
 #endif
 uniform ${prec} vec3 uEye;
 uniform ${prec} float uView;
 uniform vec3 uRight,uUp,uForward;
 uniform float uAspect,uFocal;
 varying ${prec} vec3 vColor,vPos,vLocal;
 varying ${prec} float vDepth;
 void main(){
  #ifdef RIG
  vec3 pos=origin+vec3(dot(rowX.xyz,unit.xyz),dot(rowY.xyz,unit.xyz),dot(rowZ.xyz,unit.xyz))*(1./8192.);
  vColor=clamp(vec3(rowX.w,rowY.w,rowZ.w)*(unit.w/8192.),0.,1.);
  vLocal=unit.xyz;
  #else
  vec3 pos=(uModel*vec4(aPos,1.)).xyz;
  vLocal=aPos;
  #ifdef HOUSE
  float l=dot(aColor,vec3(.29,.58,.13));
  vec3 c=mix(vec3(l),aColor,1.22)+vec3(.035,.03,.07)*(1.-l);
  vColor=aColor.r<-.5?aColor:mix(vec3(dot(c,vec3(.27,.61,.12))),c,.89);
  ember=aColor.r>.94&&aColor.g<.46?1.:0.;
  #else
  vColor=aColor;
  #endif
  #endif
  vec3 rel=pos-uEye;
  float z=dot(rel,uForward);
  float nearZ=mix(.16,.055,uView),farZ=mix(180.,20.,uView);
  float depthA=(farZ+nearZ)/(farZ-nearZ),depthB=2.*farZ*nearZ/(farZ-nearZ);
  gl_Position=vec4(dot(rel,uRight)*uFocal/uAspect,dot(rel,uUp)*uFocal,z*depthA-depthB,z);
  vPos=pos;vDepth=z;
 }`;
 gl.attachShader(program,shader(gl.VERTEX_SHADER,vertexSource));
 // Pixel footprints in projected surface coordinates suppress subpixel detail, particularly at grazing angles.
 const filterGLSL=deriv?`float bandLimit(float footprint){return 1.-smoothstep(.22,.85,footprint);}float stripe(float q,float footprint,float halfWidth){float d=abs(fract(q)-.5);float aa=clamp(footprint*.5,.002,.5);float line=1.-smoothstep(max(0.,halfWidth-aa),halfWidth+aa,d);return mix(2.*halfWidth,line,bandLimit(footprint));}float cellNoise(vec2 p,vec2 footprint){return (hash(vec3(floor(p),0.))-.5)*bandLimit(max(footprint.x,footprint.y));}`:'';
 const lighting=deriv?`vec3 raw=cross(dFdx(vPos),dFdy(vPos));vec3 n=raw/max(length(raw),1.e-12);if(dot(n,uEye-vPos)<0.)n=-n;vec3 sun=normalize(vec3(-.55,.72,.42));float lit=max(0.,dot(n,sun));if(uSurface<1.5)lit=.35*lit+.36*step(.26,lit)+.29*step(.65,lit);float skyFill=.70+.16*max(0.,n.y);if(uSurface<.5){c*=skyFill+uSunTint*.32*lit;vec3 p=vPos;float horizontal=abs(n.y);vec2 uv=horizontal>.65?p.xz:vec2(abs(n.x)>.65?p.z:p.x,p.y);
 #ifdef STREET
 // One filtered fetch replaces the procedural joints, grit and grain.
 vec4 mat=texture2D(uTile,uv/4.8);
 float wood=step(c.b*1.65,c.r)*step(c.g*1.35,c.r)*step(c.r,.70);
 float detail=(mat.r-.5)*.16+mix(-.115*mix(mat.g,mat.b,horizontal),.17*(mat.a-.5),wood);
 if(soil>.5){
  float meadow=texture2D(uTile,uv/12.).a-.5;
  detail=.22*(mat.r-.5)+meadow*.12;
  c+=vec3(.037,.021,-.006)*smoothstep(.03,.32,meadow);
 }
 c*=1.+detail*fade;
 if(uQuality>1.5)c*=1.+.13*fade*(texture2D(uTile,uv/19.).r-.5);
 #else
 vec2 pixel=fwidth(uv);float grit=cellNoise(uv*35.,pixel*35.);float patch=cellNoise(uv*3.2,pixel*3.2);c*=1.+(grit*.10+patch*.055)*fade;float brickY=uv.y*1.75;float row=stripe(brickY,pixel.y*1.75,.026);float column=stripe(uv.x*.78+floor(brickY)*.5,pixel.x*.78,.026);column=mix(.052,column,bandLimit(pixel.y*1.75));float joint=max(row,column);float tile=max(stripe(uv.x*.66,pixel.x*.66,.022),stripe(uv.y*.66,pixel.y*.66,.022));float wood=step(c.b*1.65,c.r)*step(c.g*1.35,c.r)*step(c.r,.70);c*=1.-mix(joint*.11,tile*.12,horizontal)*fade*(1.-wood)*(1.-soil);
 if(soil>.5){
  float meadow=sin(uv.x*1.24+sin(uv.y*1.6))*sin(uv.y*1.28+sin(uv.x));
  c*=1.+.059*meadow+.045*grit*fade+.08*patch*fade;
  c+=vec3(.055,.029,-.008)*smoothstep(.21,.82,meadow);
 }float grainPhase=uv.x*52.+sin(uv.y*7.)*2.;float grainMask=bandLimit((pixel.x*52.+pixel.y*14.)/6.2831853);c*=1.+wood*.08*sin(grainPhase)*fade*grainMask;if(uQuality>1.5){float weather=sin(uv.x*1.9+sin(uv.y*.9))*sin(uv.y*2.7);c*=1.+weather*.065*fade*bandLimit(max(pixel.x*1.9,pixel.y*3.6)/6.2831853);}
 #endif
 }else if(uSurface>1.5&&uSurface<2.5){vec3 eye=normalize(uEye-vPos);float spec=pow(max(0.,dot(n,normalize(sun+eye))),38.);float rim=pow(1.-max(0.,dot(n,eye)),3.);float metal=(1.-smoothstep(.065,.165,abs(vColor.r-vColor.b)))*smoothstep(.065,.20,vColor.g);
 vec3 reflection=reflect(-eye,n);
 float softbox=smoothstep(.15,.66,reflection.y);
 float edgeLine=pow(max(.0,1.-abs(reflection.y-.33)),13.);
 c=c*(.79+.29*lit)+vec3(.38,.42,.48)*(spec*.58+rim*.13+softbox*.16+edgeLine*.19)*metal;vec3 pixel=fwidth(vLocal);float pat=hash(floor(vLocal*180.))-.5;c*=1.+pat*.055*bandLimit(max(max(pixel.x,pixel.y),pixel.z)*180.);float grain=sin(vLocal.y*216.+sin(vLocal.z*21.)*2.5+sin(vLocal.x*56.)*3.);
 float wood=step(vColor.b*1.8,vColor.r)*(1.-smoothstep(.61,.84,vColor.r));
 c*=1.+wood*grain*.11*bandLimit((pixel.y*216.+pixel.z*53.+pixel.x*168.)/6.2831853);}else if(uSurface>.5&&uSurface<1.5){c*=.87+.21*lit;}`:'';
 const houseLight=`vec3 operaLight(vec3 vPos,float uNight){
   vec2 pos=vPos.xz;
   vec2 poolDist=mod(pos-vec2(0.,.5),vec2(8.,8.))-4.;
   float pool=1./(1.+dot(poolDist,poolDist)*.19);
   vec2 stage=vec2((pos.x-28.)*.12,(pos.y-16.)*.23);
   vec2 foyer=vec2((pos.x-28.)*.128,(pos.y-47.)*.19);
   float wash=1./(1.+dot(stage,stage))+1./(1.+dot(foyer,foyer));
   float on=step(4.5,uNight);

   vec3 night=vec3(.235,.29,.43)+vec3(.41,.20,.09)*pool+vec3(.60,.31,.115)*wash+on*vec3(.23,.24,.23);
   if(pos.x<11.||pos.x>45.||pos.y<11.)night=vec3(.18,.34,.43)+vec3(.17,.33,.4)*pool+on*.19;
   // The apron lamps and the follow spot are analytical. No light textures
   // or additional passes. Ledges above the stage stay in shadow.
   if(vPos.y<4.8&&pos.y<20.&&pos.y>11.&&abs(pos.x-28.)<10.){
    vec2 s=vec2(pos.x-28.,pos.y-15.6+vPos.y*.18);
    float spot=1.-smoothstep(3.,5.7,dot(s,s));
    float edge=abs(pos.y-18.3)+abs(vPos.y-1.);
    night+=vec3(.78,.58,.33)*spot*(.42+on*.58)+vec3(.68,.32,.11)/(1.+edge*edge*3.);
   }
   return night;
 }`;
 const fragmentSource=(deriv?'#extension GL_OES_standard_derivatives : enable\n':'')+`precision ${prec} float;varying ${prec} vec3 vColor,vPos,vLocal;varying ${prec} float vDepth;uniform float uNight;uniform vec3 uEye;uniform float uQuality;
 #ifdef STREET
 uniform sampler2D uTile,uAtlas;
 uniform vec2 uMapScale;
 uniform float uShadow,uWash;
 const float uSurface=0.;
 #elif defined(RIG)
 const float uSurface=1.;
 #else
 uniform float uSurface;
 #endif
 uniform ${prec} float uView;uniform vec3 uFog,uSunTint,uLightPos;uniform float uLightPower,uWave,uMarkClock;float hash(vec3 p){return fract(sin(dot(mod(p,127.),vec3(12.9898,78.233,37.719)))*4375.8545);}${filterGLSL}${houseLight}void main(){
 #ifndef RIG
 if(vColor.r< -4.5){gl_FragColor=vec4(vColor.gb,1.,1.);return;}
 if(vColor.r< -3.5){
  float edge=smoothstep(.48,1.,vColor.g);
  vec3 q=vPos*18.;
  float mottling=sin(q.x+q.y+sin(q.z))*sin(q.z+q.y*.6+sin(q.x*.8));
  float fresh=clamp(1.-(uMarkClock-vColor.b),.06,1.);
  float wet=fresh*(1.-edge)*(1.-smoothstep(6.,22.,vDepth));
  vec3 stain=mix(vec3(.125,.012,.018),vec3(.255,.016,.024),fresh);
  stain*=1.-edge*.36+mottling*.11;
  stain+=vec3(.028,.014,.013)*smoothstep(.62,.95,mottling)*wet;
  gl_FragColor=vec4(mix(stain,uFog,.68*smoothstep(24.,80.,vDepth)),1.);return;
 }
 if(vColor.r< -1.5){gl_FragColor=vec4(1.,.88,.47,1.);return;}
 if(vColor.r< -.5){
  vec2 p=vPos.xz;float t=uWave;
  #ifdef STREET
  float wake=texture2D(uTile,p*vec2(.045,.116)+vec2(t*.011,t*.027)).r;
  float a=texture2D(uTile,p*vec2(.078,.18)+vec2(-t*.023,t*.016)+wake*.038).a;
  float wave=(a+wake-1.)*2.35+sin(p.x*.57+p.y*1.52+t*1.13+wake*3.)*.46;
  #else
  float ripple=sin(p.y*2.2+t*.64+sin(p.x*1.2-t))+sin(p.x*1.75+p.y*.4+t);
  float wave=sin(p.x*.61+p.y*1.21+ripple*.5+t*1.2)+.42*sin(p.y*3.2+p.x*.34-t*1.68+ripple)+.24*sin(p.x*4.4+p.y*7.8+t*3.15+ripple*3.);
  #endif
  wave*=1.-.84*smoothstep(14.,70.,vDepth);
  float edge=pow(1.-clamp(normalize(uEye-vPos).y,0.,1.),3.);
  vec3 deep=mix(vec3(.035,.25,.27),vec3(.02,.44,.64),smoothstep(.46,.65,vColor.g));
  vec3 water=mix(deep,vec3(.13,.82,.84),clamp(wave*.18+.32,0.,1.));
  water=mix(water,uFog,edge*.66);
  float glint=smoothstep(1.29,1.72,wave);water+=vec3(.52,.56,.50)*glint*(1.-smoothstep(18.,68.,vDepth));
  #ifdef STREET
  vec2 uv=p*uMapScale;
  vec2 border=min(uv,1.-uv);
  float shore=texture2D(uAtlas,uv).g*smoothstep(0.,.019,min(border.x,border.y));
  float foam=shore*smoothstep(.61,1.28,shore+wave*.34);
  vec3 look=normalize(vPos-uEye);
  float path=max(0.,dot(look,normalize(vec3(-.55,-.72,.42))));
  water+=uWash*(vec3(.38,.35,.24)*pow(path,24.)*smoothstep(.0,.8,wave)+foam*vec3(.46,.38,.27));
  #endif
  gl_FragColor=vec4(mix(water,uFog,smoothstep(60.,130.,vDepth)),1.);return;
 }
 if(uSurface>3.5){float k=sin(vPos.y*3.+(vPos.x+vPos.z)*2.);gl_FragColor=vec4(.38,.77,.89,.23+.13*smoothstep(.7,.8,k));return;}
 #endif
 vec3 c=vColor;
 float soil=step(1.5,c.b);c.b-=soil*2.;
 float fade=1.-smoothstep(8.,36.,vDepth);if(uQuality>.5&&(uNight<3.5||uSurface>.5)){${lighting}if(uSurface<2.5&&uView<.5){vec3 dl=vPos-uLightPos;float glow=uLightPower/(1.+dot(dl,dl)*1.3);c+=c*vec3(1.,.59,.22)*glow;}}if(uSurface>2.5&&uSurface<3.5){gl_FragColor=vec4(c,.20);return;}if(uSurface<1.5){float l=dot(c,vec3(.29,.58,.13));c=mix(vec3(l),c,1.22);c+=vec3(.035,.03,.07)*(1.-l);}float fog=(1.-uView)*clamp((vDepth-28.)/100.,0.,.76);if(uNight>.5&&uView<.5){
  float luma=dot(c,vec3(.27,.61,.12));
  vec3 base=mix(vec3(luma),c,.61);
  vec3 night=vec3(.31,.425,.54);
  if(uNight>3.5){
   base=mix(vec3(luma),c,.89);
   night=operaLight(vPos,uNight);
  }else if(uNight>1.5){
   vec2 delta=mod(vPos.xz,vec2(8.,7.))-vec2(4.,3.5);
   float pool=1./(1.+dot(delta,delta)*.24);
   night=vec3(.18,.26,.34)+pool*(uNight>2.5?vec3(.54,.81,.93):vec3(.4,.29,.22));
   vec2 doorDist=min(abs(vPos.xz-vec2(14.5,7.5)),abs(vPos.xz-vec2(14.5,20.5)));
   vec2 doorB=min(abs(vPos.xz-vec2(6.5,13.5)),abs(vPos.xz-vec2(27.5,13.5)));
   night+=vec3(.83,.085,.013)/(1.+min(dot(doorDist,doorDist),dot(doorB,doorB))*.53);
  }
  vec3 rel=vPos-uEye;
  float beam=1./(1.+dot(rel,rel)*.15);
  c=base*(night+vec3(.59,.56,.48)*beam);
  if(uSurface>.5)c+=base*.36;
  if(vColor.r>.94&&vColor.g<.46)c+=vec3(.67,.14,.015);
  fog=uNight>3.5?smoothstep(9.,58.,vDepth)*.76:smoothstep(6.,44.,vDepth)*.87;
 }
 #ifdef STREET
 if(uShadow>.5&&vPos.y>=-.01&&vPos.y<.48){
  float shade=texture2D(uAtlas,vPos.xz*uMapScale).r;
  c*=1.-(vec3(.32,.28,.205)*shade)*(1.-smoothstep(.03,.48,vPos.y));
 }
 #endif
 c=mix(c,uFog,fog);gl_FragColor=vec4(clamp(c,0.,1.),1.);}`;gl.attachShader(program,shader(gl.FRAGMENT_SHADER,fragmentSource));
 gl.bindAttribLocation(program,0,'aPos');gl.bindAttribLocation(program,1,'aColor');
 gl.linkProgram(program);if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));gl.useProgram(program);for(const n of ['aPos','aColor'])loc[n]=gl.getAttribLocation(program,n);for(const n of ['uEye','uRight','uUp','uForward','uAspect','uFocal','uModel','uSurface','uQuality','uView','uFog','uSunTint','uLightPos','uNight','uLightPower','uWave','uMarkClock'])loc[n]=gl.getUniformLocation(program,n);buffer=gl.createBuffer();staticBuffer=gl.createBuffer();markBuffer=gl.createBuffer();gl.enable(gl.DEPTH_TEST);gl.clearColor(...palette.fog,1);initSky();SceneBatches.init(vertexSource,fragmentSource,prec);gl.useProgram(program);resetModel();const a=[];buildMap(a,propRanges);uploadTerrain(a);rebuildShadows();return true;}

function vertex(a,p,c){a.push(p[0],p[1],p[2],c[0],c[1],c[2]);}function quad(a,p,q,r,s,c){vertex(a,p,c);vertex(a,q,c);vertex(a,r,c);vertex(a,p,c);vertex(a,r,c);vertex(a,s,c);}const tint=(c,k)=>c.map(x=>clamp(x*k,0,1));
const boxFaces=[[0,1,2,3,.73],[5,4,7,6,.95],[4,0,3,7,.80],[1,5,6,2,.87],[3,2,6,7,1.13],[4,5,1,0,.50]];
const boxCorners=Array.from({length:8},()=>[0,0,0]),boxTint=[0,0,0];
function box(a,x,y,z,w,h,d,c,yaw=0){
 // Only closed, axis-aligned solids permit one-sided visibility rejection.
 // Sign denotes outward direction, 1/2/3 refer to the X/Y/Z planes.
 if(a.directions&&yaw===0&&w>0&&h>0&&d>0){
  const index=a.length,faces=a.directions;
  if(a.boxes)a.boxes.push({i:index,x:x-w/2,y:y-h/2,z:z-d/2,X:x+w/2,Y:y+h/2,Z:z+d/2});
  for(let i=0;i<6;i++){
   const normal=[-3,3,-1,1,2,-2][i];
   faces.set(index+i*36,normal);faces.set(index+i*36+18,normal)
  }
 }
 if(a.directions&&yaw!==0){
  for(const j of [0,18]){a.directions.set(a.length+144+j,2);a.directions.set(a.length+180+j,-2)}
 }
 const cs=Math.cos(yaw)*.5,sn=Math.sin(yaw)*.5;
 if(a.instances&&c[0]>=0&&w>0&&d>0&&h>0&&Math.max(w,d,h)<7.99){
  SceneBatches.put(a.instances.box,x,y,z,w*cs,0,d*sn,0,h*.5,0,-w*sn,0,d*cs,c);
  return
 }
 for(let i=0;i<8;i++){
  const p=boxCorners[i],u=(i+1)&2?w:-w,v=i&4?d:-d;
  p[0]=x+u*cs+v*sn;p[1]=y+(i&2?h:-h)*.5;p[2]=z-u*sn+v*cs
 }
 for(let i=0;i<6;i++){
  const f=boxFaces[i];
  if(c[0]>=0)for(let j=0;j<3;j++)boxTint[j]=clamp(c[j]*f[4],0,1);
  quad(a,boxCorners[f[0]],boxCorners[f[1]],boxCorners[f[2]],boxCorners[f[3]],c[0]<0?c:boxTint)
 }
}
function flat(a,x,z,w,d,c,y=.015){quad(a,[x-w/2,y,z-d/2],[x+w/2,y,z-d/2],[x+w/2,y,z+d/2],[x-w/2,y,z+d/2],c);}
function palm(a,x,z,h){box(a,x,h/2,z,.28,h,.28,[.55,.35,.20]);for(let j=.35;j<h;j+=1.4)box(a,x,j,z,.30,.055,.30,[.36,.24,.14]);for(let i=0;i<12;i++){let angle=i*Math.PI*2/12,dx=Math.cos(angle),dz=Math.sin(angle),r=1.9+(i%3)*.22;let base=[x,h,z],mid=[x+dx*r*.52,h+.45,z+dz*r*.52],tip=[x+dx*r,h-.45,z+dz*r];let l=[mid[0]-dz*.43,mid[1],mid[2]+dx*.43],q=[mid[0]+dz*.43,mid[1],mid[2]-dx*.43];for(let v of [base,l,mid,base,mid,q,mid,l,tip,mid,tip,q])vertex(a,v,i%2?[.25,.53,.29]:[.38,.64,.29]);}}
// V20: static architectural mesh. Details are shallow overlays on collision-backed walls.
// No per-frame geometry generation, no external assets, deterministic on every client.
function buildMap(a,parts){if(parts){a.directions=new Map();a.boxes=[]}if(MAP.name==='opera')return buildOpera(a,parts);if(MAP.name==="relay")return buildRelay(a,parts);
 const W=MAP.w,H=MAP.h,cx=W/2,cz=H/2,pit=MAP.name==='pit';
 const colors={lawn:[.53,.81,.32],street:[.36,.42,.51],stone:[.74,.73,.67],path:[.88,.82,.69],sand:[.86,.72,.50],asphalt:[.43,.49,.53],stripe:[.72,.65,.39],quay:[.63,.69,.71],grass:[.41,.58,.33],courtyard:desert?[.76,.59,.38]:[.73,.62,.49],cargo:[.35,.40,.43]};
 const b=(x,y,z,w,h,d,c,r=0)=>{if(w>0&&h>0&&d>0)box(a,x,y,z,w,h,d,c,r);};
 const f=(x,z,w,d,c,y)=>{if(w>0&&d>0)flat(a,x,z,w,d,c,y);};
 const rand=i=>{let n=Math.sin(i*73.17+1.31)*43758.5453;return n-Math.floor(n);};
 const ink=[.14,.20,.23], ivory=[.91,.88,.77];
 // One contiguous surface per island, matching the collision footprint.
 const deep=MAP.name==='highlands',sea=harbor||garden||MAP.name==='coast'||MAP.name==='suburb';
 const dark=[.13,.175,.21],gold=[.99,.68,.16],white=[.91,.95,.94],red=[.78,.17,.095];
 const seaY=garden?-.32:harbor?-1.24:-1.6;
 if(sea)f(cx,cz,270,260,[-1,garden?.45:.68,.75],seaY);
 else f(cx,cz,300,250,desert?[.67,.42,.26]:deep?[.21,.42,.39]:[.25,.31,.4],pit?-20:deep?-8:-5);
 Object.assign(colors,{deck:[.31,.42,.45],roof:[.42,.47,.50],grate:[.25,.32,.36],pier:[.59,.44,.32],quay:[.55,.59,.60],path:deep?[.50,.46,.37]:[.78,.72,.60]});
 const land=MAP.zones||[];
 const onLand=(x,z)=>land.some(([u,v,w,d])=>Math.abs(u-x)<w*.5&&Math.abs(v-z)<d*.5);
 for(const [x,z,w,d,m] of land){
  const c=colors[m]||palette.ground,depth=pit?19:deep?8:desert?5:m==='pier'?.35:1.65;
  // Replace the buried cap with the actual playing surface so only one
  // ground layer is shaded. Keep the sides and underside for falling views.
  const start=a.length;
  b(x,(.006-depth)/2,z,w,depth+.006,d,m==='deck'?[.14,.225,.265]:m==='pier'?[.24,.19,.14]:pit?[.25,.32,.36]:desert?[.62,.35,.20]:deep?[.41,.44,.35]:[.41,.44,.41]);
  const top=m==='grass'||m==='sand'?[c[0],c[1],2+c[2]]:c;
  for(let i=start+144;i<start+180;i+=6){
   a[i+1]=.006;a[i+3]=top[0];a[i+4]=top[1];a[i+5]=top[2]
  }
  if(m==='deck'){b(x,-.99,z,w+.022,.28,d+.022,red);
   for(let k=-d/2+.65;k<d/2;k+=1.3)f(x,z+k,w,.022,[.22,.31,.34],.012);}
  if(m==='quay')for(let i=-w/2+1;i<w/2;i+=2)f(x+i,z,.033,d,tint(c,.74),.012);
  if(m==='pier'||m==='grate'){
   for(let i=-d/2+.21;i<d/2;i+=.42)f(x,z+i,w-.08,.38,tint(c,.86+rand(i+w)*.25),.013);
   for(const s of [-1,1]){if(m==='pier')for(let h=-d/2+.3;h<d/2;h+=5.1)b(x+s*(w*.5-.28),-.58,z+h,.29,1.18,.29,dark);}
  }
  if(m==='grass'&&!deep){
   for(let i=0;i<Math.floor(w/1.4);i++){let px=x-w*.5+.8+i*1.35;f(px,z,1.24,1.7,tint(colors.path,.93+rand(i)*.09),.014);}
   f(x,z,1.75,d,[.77,.73,.61],.012);
  }
  if(!harbor&&!pit&&!deep&&m==='stone')for(let i=1;i<w;i+=2)f(x-w*.5+i,z,.032,d,[.58,.58,.54],.012);
  if(m==='sand'||deep){for(let i=0;i<w*d/8;i++){const u=x+(rand(i*9+z)-.5)*(w-1),v=z+(rand(i*5+x)-.5)*(d-1);f(u,v,.45+rand(i)*.45,.07,tint(c,.74+rand(i)*.39),.016);}}
  // Split the edge trim at every connection to avoid rails across an entrance.
  for(const axis of [0,1])for(const s of [-1,1]){
   const len=axis?w:d;
   let first=-1;
   const alternating=harbor||pit;
   for(let i=0;i<len;i++){
    const px=axis?x-w/2+i+.5:x+s*w/2,pz=axis?z+s*d/2:z-d/2+i+.5;
    if(onLand(px+(axis?0:s*.1),pz+(axis?s*.1:0)))continue;
    const X=px-(axis?0:s*.11),Z=pz-(axis?s*.11:0);
    if(alternating)f(X,Z,axis?1:.20,axis?.20:1,i%2?gold:dark,.022);
    else{
     if(first<0)first=i;
     if(i+1>=len||onLand(px+(axis?1:s*.1),pz+(axis?s*.1:1))){
      const n=i+1-first;
      f(X-(axis?(n-1)/2:0),Z-(axis?0:(n-1)/2),axis?n:.20,axis?.20:n,desert||deep?tint(c,.79):ivory,.022);
      first=-1
     }
    }
    if(harbor&&m==='pier'&&i%5===0){b(X,.39,Z,.09,.78,.09,ink);b(X,.75,Z,.15,.1,.15,gold);}
    if(harbor&&m==='deck'&&i%6===1)b(X,-.47,Z,axis?.54:.44,.58,axis?.44:.54,dark);
    if(pit&&i%3===1)for(let j=1;j<7;j++){
     const pt=(u,y)=>[px+(axis?u:s*.01),-j*2.6+y,pz+(axis?s*.01:u)];
     quad(a,pt(-.85,-.33),pt(.85,-.33),pt(.85,.33),pt(-.85,.33),[.16,.22,.29]);
    }
   }
  }
 }
 if(harbor){
  for(const x of [6,21,39,9,27,42]){const z=[6,21,39].includes(x)?11.8:52.2;for(let i=0;i<3;i++)f(x+3,z+(i-1)*.38,2,.13,white,.021);}
  for(const x of [5,14,33,44])for(const z of [6.2,57.7])f(x,z,4,.10,[.96,.81,.46],.018);
  // Moored ship, painted landing guides and a high gantry at the aft end.
  for(const z of [24,40])for(let x=5;x<47;x+=2)f(x,z,1.0,.105,white,.018);
  for(const x of [7.5,46])f(x,32,.115,13,gold,.018);
  for(let i=0;i<3;i++){const x=46.4+i;for(const s of [-1,1])quad(a,[x, .025,32],[x-.9,.025,32+s*.88],[x-.9,.025,32+s*1.15],[x+.27,.025,32],white)}
 }else if(pit){
  for(const z of [3,27])for(let i=0;i<18;i++){const q=i*Math.PI/9,Q=q+Math.PI/9,pt=(k,r)=>[16+r*Math.cos(k),.02,z+r*Math.sin(k)];quad(a,pt(q,2),pt(q,2.15),pt(Q,2.15),pt(Q,2),ivory)}
 }else if(garden){
  for(let i=0;i<85;i++){let x=1+rand(100+i)*44,z=1+rand(70+i)*44;if(onLand(x,z))continue;const c=[.31,.54,.31];for(let j=0;j<7;j++)for(const q of [[x,seaY+.04,z],[x+.31*Math.cos(j*.80),seaY+.04,z+.31*Math.sin(j*.80)],[x+.31*Math.cos((j+1)*.80),seaY+.04,z+.31*Math.sin((j+1)*.80)]])vertex(a,q,c);if(i%3===0)b(x,seaY+.11,z,.11,.11,.14,[.95,.55,.66]);}
 }
 // Map walls, including newly opened courtyard/cargo passages, remain the authoritative collision geometry.
 // Face coordinates u are tangential; v is height; the overlay depth is <= .04.
 const glyphs={A:['010','101','111','101','101'],B:['110','101','110','101','110'],C:['011','100','100','100','011'],D:['110','101','101','101','110'],E:['111','100','110','100','111'],F:['111','100','110','100','100'],G:['011','100','101','101','011'],H:['101','101','111','101','101'],I:['111','010','010','010','111'],K:['101','101','110','101','101'],L:['100','100','100','100','111'],N:['101','111','111','111','101'],O:['010','101','101','101','010'],P:['110','101','110','100','100'],R:['110','101','110','101','101'],S:['011','100','010','001','110'],T:['111','010','010','010','010'],U:['101','101','101','101','111'],W:['101','101','111','111','101'],Y:['101','101','010','010','010'],'0':['111','101','101','101','111'],'1':['010','110','010','010','111'],'2':['110','001','010','100','111'],'3':['110','001','010','001','110'],'4':['101','101','111','001','001'],'5':['111','100','110','001','110'],'6':['011','100','111','101','111'],'7':['111','001','010','010','010'],'8':['111','101','111','101','111'],'9':['111','101','111','001','110']};
 function sign(face,u,y,label,maxWidth,col=ivory){const cell=Math.min(.085,maxWidth/(label.length*4)),width=cell*(label.length*4-1);face(u,y,width+.20,cell*5+.17,ink,.035);for(let i=0;i<label.length;i++){let g=glyphs[label[i]];if(!g)continue;for(let row=0;row<5;row++)for(let k=0;k<3;k++)if(g[row][k]==='1')face(u-width/2+(i*4+k+.5)*cell,y+(2-row)*cell,cell*.91,cell*.91,col,.042);}}
 function facade(x,z,w,d,h,c,m,idx){
  const container=m.startsWith('container'),perimeter=x<=0||x>=W||z<=0||z>=H;
  for(let axis=0;axis<2;axis++)for(const side of [-1,1]){
   const span=axis===0?w:d;
   if(span<.65)continue;
   // Local facade u points to the viewer's right on every side for readable lettering.
   const face=(u,y,ww,hh,col,depth=.008)=>{let l=Math.max(-span/2,u-ww/2),r=Math.min(span/2,u+ww/2),lo=Math.max(0,y-hh/2),hi=Math.min(h,y+hh/2);if(r<=l||hi<=lo)return;if(a.directions){const n=axis===0?side*3:side;a.directions.set(a.length,n);a.directions.set(a.length+18,n)}
   const point=(v,Y)=>axis===0?[x-v*side,Y,z+side*(d/2+depth)]:[x+side*(w/2+depth),Y,z+v*side];quad(a,point(l,lo),point(r,lo),point(r,hi),point(l,hi),tint(col,axis===0?(side===1?.95:.78):.86));};
   face(0,.12,span,.24,tint(c,.74));face(0,h-.09,span,.13,tint(c,1.14));
   if(container){
    for(let y=2.8;y<h-.1;y+=2.8)face(0,y,span,.12,tint(c,.53),.020);
    if(span>=4){for(let u=-span/2+.22;u<span/2-.16;u+=.42)face(u,h/2,.075,h-.27,tint(c,.74),.014);if(side===1)sign(face,0,Math.min(h-.5,2.22),'C '+(Math.floor(x+z)%9+1),Math.min(1.4,span-.3));}
    else if(span>1.1){for(const u of [-span*.25,span*.25]){face(u,h/2,span*.44,h-.35,tint(c,.88),.016);face(u,h/2,.055,h-.45,[.58,.62,.60],.028);for(const y of [.36,h-.36])face(u,y,.22,.07,[.35,.39,.40],.034);}}
    continue;
   }
   if(m==='crate'){for(const u of [-span*.4,span*.4])face(u,h/2,.13,h,tint(c,.60),.020);for(const y of [.15,h-.15])face(0,y,span,.13,tint(c,.66),.024);continue;}
   if(m==='hedge'){for(let u=-span/2+.19;u<span/2-.08;u+=.38)face(u,h*.67,.32,h*.43,tint(c,.78+rand(idx*13+Math.round(u*9))*.4),.009);continue;}
   if(h<2.3){face(0,h-.14,span,.17,tint(c,1.1),.012);for(let u=-span/2+.45;u<span/2-.2;u+=.9)face(u,h*.48,.035,h*.73,tint(c,.83));continue;}
   // All windows and shutters are surface decoration, never holes in a solid wall.
   const accent=desert?[.66,.38,.23]:garden?[.41,.49,.37]:pit?[.47,.53,.54]:harbor?[.38,.50,.58]:[.22,.48,.58];
   if(perimeter){for(let u=-span/2+.6;u<span/2-.5;u+=3.3)face(u,h/2,.13,h-.3,tint(c,.82));face(0,h-.37,span,.14,accent);continue;}
   face(0,h-.34,span,.13,accent,.016);
   if(span>1.75){
    const n=Math.max(1,Math.min(7,Math.floor(span/2.2))),step=span/n;
    for(let k=0;k<n;k++){
     const u=(k+.5)*step-span/2,ww=Math.min(.91,step*.49),yy=h*.66,hh=Math.min(.91,h*.29);
     face(u,yy,ww+.14,hh+.16,tint(c,.73),.010);face(u,yy,ww,hh,desert?[.27,.23,.18]:[.20,.34,.41],.020);
     if(!desert){face(u,yy,.045,hh,ivory,.028);face(u,yy,ww,.045,ivory,.028);}
     for(const s of [-1,1]){face(u+s*(ww*.5+.13),yy,.20,hh+.04,accent,.022);for(let j=0;j<4;j++)face(u+s*(ww*.5+.13),yy-hh*.34+j*hh*.22,.16,.025,tint(accent,.68),.030);}
     face(u,yy-hh*.54,ww+.35,.07,tint(c,1.15),.030);
     if(desert){face(u,.54,Math.min(1.0,step*.6),.09,tint(c,.80));}
    }
   }
   if(span>3.5&&h>2.5&&!perimeter){
    const u=span*.22;face(u,.87,.95,1.65,tint(accent,.53),.013);face(u,.87,.80,1.51,accent,.020);face(u,.87,.035,1.51,tint(accent,.60),.028);face(u+.25,.84,.07,.07,[.76,.67,.38],.033);
    if(axis===0&&side===1)sign(face,-span*.20,Math.min(h-.45,1.96),desert?'OUTPOST':garden?'PARK':pit?'SECTOR':harbor?'DOCK':'COSTA',span*.42);
   }
  }
 }
 // Polygon rings keep rocks and tree crowns inexpensive even in the wide vistas.
 function ring(x,y,z,rx,rz,h,k,c,n=8,phase=0){
  const at=(i,t)=>{let q=i*6.283185/n+phase,r=t?k:1;return [x+Math.sin(q)*rx*r,y+t*h,z+Math.cos(q)*rz*r];};
  for(let i=0;i<n;i++){
   const A=at(i,0),B=at(i+1,0),C=at(i+1,1),D=at(i,1);
   const shade=tint(c,.86+.15*Math.sin(i*3.1+phase));
   if(k)quad(a,A,B,C,D,shade);else for(const v of [A,B,C])vertex(a,v,shade);
   if(k)for(const v of [D,C,[x,y+h,z]])vertex(a,v,tint(c,1.07));
  }
 }
 function conifer(x,z,h){
  b(x,h*.28,z,.48,h*.56,.48,[.35,.24,.17]);
  for(let i=0;i<3;i++)ring(x,h*(.44+i*.135),z,h*(.28-i*.045),h*(.28-i*.045),h*(.36-i*.03),0,[.12+i*.04,.31+i*.046,.25+i*.025],7,x+i);
 }
 if(deep){
  // Sloping, terraced riverbanks below the playable edges.
  for(const x of [-9,W+9])b(x,-4.05,cz,16,8,H+40,[.27,.42,.29]);
  for(const z of [-12,H+12])b(cx,-4.05,z,W+40,22*.36,22,[.27,.42,.29]);
  f(43,34,12,126,[-1,.60,.74],-7.92);
  for(let i=0;i<27;i++){
   let x=i%2?37.3:48.7,z=2+i*2.5;
   ring(x,-7.98,z,1+rand(i)*2,2.1,2+rand(i+9)*4.9,.64,[.38,.42,.36],6,i);
  }
  for(const z of [9.35,17.65,51.35,57.65])for(const x of [38,48])b(x,-4,z,.9,8,1,[.45,.43,.38]);
  for(const z of [31.18,36.82])for(let i=0;i<25;i++)b(28+i*1.25,3.118,z,.10,.32,.39,[.24,.29,.26]);
 }else if(garden){
  for(const x of [-9,W+9])b(x,-1.05,cz,15,2,H+50,[.37,.54,.30]);
  for(const z of [-9,H+10])b(cx,-1.05,z,W+6,15/7,14,[.40,.55,.30]);
  // Vermilion gate over the crossing. Crosspieces stay above a jumping player.
  for(const z of [16.85,29.15]){
   for(const x of [17,29]){b(x,5.7,z,.62,4.4,.62,[.62,.18,.095]);b(x,7.38,z,1.2,.3,1.2,dark);}
   for(const [y,l,d,c] of [[6.95,15,.46,red],[7.75,16,.82,[.56,.14,.075]],[8.06,17,1.42,dark],[8.32,16,.95,[.23,.40,.36]]])b(23,y,z,l,.32,d,c);
   b(23,7.33,z,1.15,1.42,.91,ink);b(23,7.32,z,.85,.91,.95,gold);
   for(const x of [16,30]){b(x,6.36,z,.055,1.2,.055,dark);ring(x,5.43,z,.36,.36,.8,.9,[1,.41,.13],7);b(x,5.34,z,.36,.13,.36,ink);}
  }
  for(let i=0;i<4;i++){
   const h=4.4+i*3,r=6-i*.85;
   b(23,h-1.55,H+14,r*1.24,i?3:5,r*1.24,[.62,.21,.12]);
   ring(23,h,H+14,r,r,1.45,.46,[.18,.35,.34],4,.785);
   ring(23,h-.24,H+14,r,r,.24,1,[.88,.57,.25],4,.785);
  }
 }else if(desert){
  for(const z of [-12,H+12])b(cx,-2.6,z,W+48,5.2,22,[.66,.39,.22]);
  for(const x of [-10,W+10])b(x,-2.52,cz,19,5,H+14,[.74,.45,.26]);
  for(let i=0;i<17;i++){
   let x=-6+i*5,z=i%2?-4:H+5,r=3+rand(i)*2.6;
   ring(x,-5,z,r,r,6+rand(i+11)*3,.82,[.72,.45,.28],7,i);
  }
  for(let i=0;i<4;i++)for(const x of [28,31])b(x,.28+i*.51,16.75,.79,.5,.70,tint([.73,.48,.30],.96+rand(i)*.17));
 }else if(harbor){
  for(const [x,z] of [[-4,10],[W+4,55]])b(x,-.76,z,6,1.78,12,[.28,.36,.39]);
  // Beveled hull and waterline at the bow, a raised rim around the aft windows.
  for(const side of [-1,1]){
   for(const [x,z,X,Z] of [[47,9,50,7],[50,7,52,4],[52,4,53.3,0]]){
    const at=(X,Z,t)=>[X+t*.04,t,32+Z*side];
    for(const [lo,hi,c] of [[-1.3,-.83,red],[-.83,-.18,[.11,.22,.26]],[-.18,-.07,white]])
     quad(a,at(x,z,lo),at(X,Z,lo),at(X,Z,hi),at(x,z,hi),c);
    for(const v of [[x,-.07,32],[x,-.07,32+z*side],[X,-.07,32+Z*side],[x,-.07,32],[X,-.07,32+Z*side],[X,-.07,32]])vertex(a,v,dark);
   }
   b(5.25,4.45,32+side*6.03,3.68,.15,.31,red);
  }
  for(const z of [26.6,37.4]){
   b(5.2,7.17,z,1.26,2.18,1.25,dark);
   b(5.2,7.53,z,1.29,.52,1.29,red);b(5.2,7.9,z,1.29,.19,1.29,ivory);
  }
 }else if(!pit){
  // Coast sits on a headland, with a marina to the west.
  for(const [x,z,w,d] of [[cx,-10,W+25,16],[W+9,cz,15,H+9],[-3,cz,3.2,H+1],[cx,H+4,W-8,4]])b(x,-1.07,z,w,2.1,d,[.78,.70,.52]);
  ring(-16,-2,H*.7,5,4,2.1,.72,[.53,.52,.43]);
  for(let j=0;j<3;j++){
   const x=-10-j*6,z=4+j*6;
   b(x,-1.44,z,1.89,.88,5.6,white);b(x,-.96,z,1.86,.20,5.5,j?ink:red);b(x,1.74,z,.07,5.3,.07,dark);
   for(const v of [[x,4.4,z],[x,-.71,z+2.5],[x,-.71,z+.12]])vertex(a,v,j%2?ivory:[.84,.32,.16]);
  }
  for(const [x,z,w,d,h,m] of MAP.walls){
   if(!['plaster','blue'].includes(m)||w<4||d<3)continue;
   roof(x,z,w+.12,d+.12,h,[.69,.30,.17]);
   for(let i=0;i<10;i++){
    const u=x+(i-5)*w/10,r=u+w/10,c=i%2?ivory:m==='blue'?[.17,.39,.48]:red;
    quad(a,[u,3,z+d/2],[r,3,z+d/2],[r,2.67,z+d/2+.67],[u,2.67,z+d/2+.67],c);
   }
  }
 }
 // Rubber mascots share a small faceted mesh vocabulary with the player costumes.
 function duck(x,y,z,k){
  const yolk=[1,.81,.07],orange=[1,.34,.04];
  const band=(u,v,r,d,h,t,c)=>ring(x,y+u*k,z+v*k,r*k,d*k,h*k,t,c,12,.26);
  band(0,0,.79,.84,.36,1.36,yolk);band(.36,0,1.07,1.14,.43,.63,yolk);
  band(.68,.35,.54,.51,.42,1.18,yolk);band(1.1,.35,.64,.6,.33,.81,yolk);band(1.43,.35,.52,.48,.15,.52,yolk);
  b(x,y+.99*k,z+1.03*k,.78*k,.20*k,.46*k,orange);
  for(const side of [-1,1]){
   b(x+side*.49*k,y+1.2*k,z+.64*k,.155*k,.22*k,.18*k,ink);
   b(x+side*.536*k,y+1.25*k,z+.69*k,.10*k,.07*k,.09*k,white);
   ring(x+side*.86*k,y+.27*k,z-.08*k,.32*k,.61*k,.31*k,.72,[1,.63,.04],8);
  }
 }
 if(MAP.name==='suburb'){
  for(let i=0;i<36;i+=2){
   if(i<15||i>21)f(cx,i+.45,.16,1.12,gold,.027);
   for(const s of [-1,1])f(cx+s*4.73,i+1,.22,1.95,i%4?white:red,.024);
  }
  for(const s of [-1,1]){
   for(let i=-3;i<=3;i++)f(cx+i*1.1,cz+s*10,.66,2,white,.026);
   for(let i=0;i<9;i++) {
    const X=-9+i*8,Z=s===1?H+10:-10;
    b(X,-1,Z,8,2,9,[.51,.77,.32]);house(X,Z,5,4,3+2*rand(i),[[.31,.78,.83],[1,.6,.34],[.91,.43,.63]][i%3],[.32,.27,.47]);
    tree(X+3,Z+1,3+rand(i)*2,[.25,.68,.31]);
   }
   for(let i=0;i<5;i++) {
    const X=s===1?W+11:-11,Z=i*9;
    b(X,-1,Z,12,2,9,[.53,.8,.32]);tree(X,Z,5+i%2,[.12,.6,.39]);tree(X+3,Z+3,4,[.57,.82,.26]);
   }
  }
  for(const [x,z] of [[11,13.5],[35,22.5]]){
   for(const side of [-1,1])b(x+side*4,3.14,z,.16,.3,9.24,[.17,.23,.34]);
  }
 }
 if(sea)for(const [x,z] of [[-4,H*.42],[W+4,H*.68],[W*.54,-4],[W*.6,H+4]])duck(x,seaY-.05,z,.85);
 // Strung pennants and floating balloons make the whole rotation a block party.
 for(const side of [-1,1]){
  const z=side<0?1:H-1;
  for(let i=0;i<20;i++){
   const X=(i+.5)*W/20,base=8.7+1.8*Math.pow(i/10-1,2);
   const col=[[1,.32,.19],[.24,.87,.84],[1,.83,.13],[1,.34,.65]][i%4];
   for(const v of [[X-.42,base,z],[X+.42,base,z],[X,base-.95,z]])vertex(a,v,col);
   const end=j=>8.7+1.8*Math.pow((j-.5)/10-1,2);
   quad(a,[X-W/40,end(i),z],[X+W/40,end(i+1),z],[X+W/40,end(i+1)+.045,z],[X-W/40,end(i)+.045,z],ink);
  }
  for(const X of [0,W]){
   b(X,5.25,z,.08,10.5,.08,ink);
   for(let j=0;j<3;j++){
    const u=X+j*.58-.6,Y=10.4+(j%2)*.7,c=[[.96,.13,.18],[.95,.74,.06],[.13,.76,.84]][j];
    ring(u,Y,z,.10,.10,.72,5,c);ring(u,Y+.72,z,.50,.50,.36,.81,c);ring(u,Y+1.08,z,.40,.40,.21,.23,c);
   }
  }
 }
 if(parts)parts.clear();
 for(const [idx,[x,z,w,d,h,m]] of MAP.walls.entries()){
  if(m==='door'){
   const hz=w>d;
   for(const dir of [-1,1])b(x+(hz?dir*(w/2-.034):0),h/2,z+(hz?0:dir*(d/2-.034)),hz?.075:w+.08,h,hz?d+.08:.075,ink);
   b(x,h+.105,z,w+.14,.21,d+.14,[.08,.22,.23]);
  }
  const track=parts&&['board','cell','lamp','crate','glass','door'].includes(m),start=a.length;
  try{
  if(m==='void'||m==='rim')continue;
  if(m==='duck'){
   // The parade float is built into a roundabout.
   b(x,.23,z,w,.46,d,[.1,.46,.6]);b(x,.51,z,w+.04,.14,d,white);
   ring(x,.58,z,1.9,1.9,.10,1,[.12,.82,.86],16);
   duck(x,.67,z,1.35);
   continue;
  }
  if(m==='mint'||m==='coral'||m==='shed'){
   const color=m==='mint'?[.12,.8,.67]:m==='coral'?[1,.38,.28]:[1,.74,.25];
   b(x,h/2,z,w,h,d,color);
   for(let j=1;j<h/.32;j++)b(x,j*.32,z,w+.012,.022,d+.012,tint(color,.77));
   for(const Y of [.16,h-.12])b(x,Y,z,w+.045,.21,d+.045,white);
   for(const s of [-1,1])for(const t of [-1,1])b(x+s*(w/2-.07),h*.5,z+t*(d/2-.07),.17,h,.17,ivory);
   if(m==='shed'){for(const side of [-1,1]){
    b(x,.95,z+side*d*.5,w*.65,1.9,.064,white);
    for(let i=1;i<7;i++)b(x,i*.26,z+side*d*.5,w*.65,.025,.075,[.54,.63,.65]);
    for(let j=-1;j<2;j++)b(x+j*.85,1.5,z+side*d*.5,.67,.26,.09,ink);
   }}else{
    for(const side of [-1,1]){
     const X=x+side*w*.5;
     const wide=w>d;
     for(const off of wide?[-2.15,2.15]:[0]){
      const pane=(y,W,H,D,C)=>b(wide?x+off:X,y,wide?z+side*d*.5:z+off,wide?W:D,H,wide?D:W,C);
      pane(1.61,1.75,1.37,.055,white);pane(1.61,1.54,1.14,.075,[.1,.29,.38]);pane(1.61,.09,1.2,.10,white);pane(1.62,1.55,.09,.11,white);
      pane(2.37,1.97,.13,.31,ivory);
     }
    }
   }
   continue;
  }
  if(m==='van'){
   const pink=[1,.37,.61],aqua=[.15,.76,.79];
   b(x,1.29,z,w-.1,1.84,d-.15,ivory);b(x,.78,z,w,.65,d,pink);
   b(x,2.19,z,w,.21,d,aqua);
   for(const s of [-1,1]){
    const X=x+s*w*.5,Z=z+s*d*.5;
    b(X,1.54,z,.06,.75,d-.59,ink);
    for(let j=0;j<9;j++)b(X,1.98,z+(j-4)*.39,.28,.22,.39,j%2?white:pink);
    b(x,1.55,Z,2,.86,.05,ink);
    for(const t of [-1,1]){
     b(X,.38,z+t*1.24,.16,.76,.76,ink);b(X,.38,z+t*1.24,.19,.42,.42,white);
     b(x+.7*t,.84,Z,.38,.27,.12,gold);
     b(x+.48*t,1.58,Z,.31,.37,.09,white);b(x+.48*t,1.51,Z,.17,.21,.12,ink);
    }
    b(x,.73,Z,.65,.09,.12,ink);
   }
   continue;
  }
  if(m==='step'||m==='bridge'){
   const stair=m==='step',alongZ=stair?w>d:d>w,thick=stair?h:.32;
   const c=harbor||pit?[.25,.33,.37]:garden?[.59,.36,.24]:desert?[.80,.52,.32]:deep?[.53,.52,.47]:[.76,.70,.58];
   b(x,h-thick/2,z,w,thick,d,c);
   if(stair){
    f(x,z,alongZ?w-.18:.085,alongZ?.085:d-.18,harbor||pit?gold:tint(c,1.22),h+.008);
   }else{
    for(const side of [-1,1]){
     const X=x+(alongZ?side*(w*.5-.12):0),Z=z+(alongZ?0:side*(d*.5-.12));
     f(X,Z,alongZ?.19:w,alongZ?d:.19,harbor||pit?gold:ivory,h+.007);
     b(X,h-.32,Z,alongZ?.25:w,.10,alongZ?d:.25,tint(c,.6));
    }
    for(let k=1;k<(alongZ?d:w);k+=1.25)f(x+(alongZ?0:k-w/2),z+(alongZ?k-d/2:0),alongZ?w-.5:.04,alongZ?.04:d-.5,tint(c,.64),h+.012);
   }
   continue;
  }
  if(m==='cell'){
   const point=(i,r,y)=>[x+Math.cos(i*Math.PI/6)*r,y,z+Math.sin(i*Math.PI/6)*r];
   for(let j=0;j<12;j++){const at=(r,y,R,Y,c)=>quad(a,point(j,r,y),point(j+1,r,y),point(j+1,R,Y),point(j,R,Y),tint(c,.78+.20*Math.sin(j*.524)));
    at(.42,0,.46,.09,dark);at(.448,.09,.448,h-.09,red);at(.46,h-.09,.42,h,dark);
    at(.459,.50,.459,.75,gold);for(const y of [.19,.96])at(.46,y,.46,y+.052,dark);
    for(const v of [[x,h,z],point(j,.42,h),point(j+1,.42,h)])vertex(a,v,dark);}
   b(x,h+.018,z,.18,.035,.18,gold);continue;
  }
  if(m==='lamp'){
   b(x,1.02,z,.14,2.04,.14,dark);b(x,.22,z,.31,.44,.31,ink);
   b(x,2.32,z,.31,.58,.31,[-2,.8,.3]);b(x,2.61,z,.35,.09,.35,dark);
   for(let i=0;i<4;i++)f(x,z,.56+i*.26,.56+i*.26,[.96-i*.055,.79-i*.04,.39],.020-i*.001);continue;
  }
  if(m==='board'||m==='glass'||m==='door'){
   const horiz=w>d,len=Math.max(w,d),wide=Math.min(w,d),face=(u,y,L,H,D,c)=>b(x+(horiz?u:0),y,z+(horiz?0:u),horiz?L:D,H,horiz?D:L,c);
   if(m==='glass'){
    // Frosted stripes and a transparent central pane, no solid backing.
    for(const s of [-1,1])face(s*(len/2-.047),h*.5,.095,h,wide,ink);
    for(const y of [.055,h-.055])face(0,y,len,.11,wide,ink);
    for(const y of [.26,1.18,1.29,h-.23])face(0,y,len-.13,.052,.035,[.66,.92,.94]);
    for(let j=0;j<4;j++)face(-len*.33+j*.09,h*.76,.038,.34,.025,[.73,.95,.96]);
   }else if(m==='board'){
    for(let k=0;k<7;k++)face(0,(k+.5)*h/7,len,h/7-.018,wide*.73,tint([.70,.43,.22],.82+rand(k)*.26));
    for(const s of [-1,1])face(s*len*.39,h*.5,.125,h,wide,[.40,.25,.14]);
    for(let j=0;j<6;j++)face((j-2.5)*len*.11,h*.56,len*.08,.065,wide+.012,ivory);
   }else{
    face(0,h/2,len,h,wide,[.14,.39,.40]);for(let k=1;k<=10;k++)face(0,k*h/11,len,.03,wide+.012,[.12,.26,.27]);
    for(const s of [-1,1])face(s*(len/2-.06),h*.5,.12,h,wide+.04,dark);
    face(0,1.14,len*.4,.24,wide+.06,[.47,.93,.68]);
   }
   continue;
  }
  if(m==='fir'){conifer(x,z,h);continue;}
  if(m==='blossom'){
   ring(x,0,z,.42,.42,2.9,.54,[.33,.19,.14],6);
   for(let i=0;i<7;i++){
    const u=x+Math.cos(i*2.4)*1.2,v=z+Math.sin(i*2.4)*1.2,y=2.55+(i%3)*.37;
    ring(u,y,v,1.51,1.45,1.09,.69,i%2?[.95,.59,.66]:[1,.72,.75],7,i);
   }
   continue;
  }
  if(m==='pierStone'){
   b(x,h/2,z,w,h,d,desert?[.85,.57,.34]:deep?[.42,.47,.44]:[.74,.61,.43]);
   for(const y of [.18,h-.18])b(x,y,z,w+.06,.34,d+.06,deep?ink:ivory);
   continue;
  }
  if(m==='rock'){
   const c=desert?[.72,.44,.27]:[.47,.49,.42];
   for(let k=0;k<5;k++){
    const y=k*h/5,u=.93+rand(k+x)*.07,v=.94+rand(k+z)*.06;
    const corner=(j,t)=>{const X=[-.38,.36,.5,.5,.35,-.33,-.5,-.5][j%8],Z=[-.5,-.5,-.35,.35,.5,.5,.37,-.35][j%8];const scaleX=t?u:k?.93+rand(k-1+x)*.07:1,scaleZ=t?v:k?.94+rand(k-1+z)*.06:1;
     return [x+X*w*scaleX,y+t*h/5,z+Z*d*scaleZ];};
    for(let j=0;j<8;j++){const A=corner(j,1),B=corner(j+1,1);quad(a,corner(j,0),corner(j+1,0),B,A,tint(c,.85+rand(k+z)*.22+rand(j)*.07));if(k===4)for(const pt of [A,B,[x,y+h/5,z]])vertex(a,pt,tint(c,1.03));}
   }
   b(x,h-.10,z,w*.93,.2,d*.92,desert?[.86,.61,.37]:[.55,.64,.39]);continue;
  }
  if(m==='wheelhouse'||m==='vent'||m==='column'){
   b(x,h/2,z,w,h,d,m==='column'?[.57,.26,.18]:m==='vent'?[.33,.41,.46]:[.87,.88,.79]);
   if(m==='wheelhouse'){for(const s of [-1,1]){for(let j=-4;j<=4;j++)b(x+s*(w/2+.012),h-1.1,z+j*1.17,.05,1.01,1.04,[.08,.21,.27]);b(x,h-1.1,z+s*(d/2+.012),w-.3,.99,.04,[.08,.21,.27]);}
    b(x,h-.10,z,w+.04,.20,d+.04,red);b(x,h+1.6,z,.11,3.2,.11,ivory);b(x,h+2.8,z,.12,.17,3,ink);b(x,h+3.35,z,.25,.22,.25,red);}
   if(m==='vent')for(let k=0;k<7;k++)b(x,.43+k*.21,z,w+.03,.095,d+.03,ink);
   if(m==='column')for(const y of [.15,h-.15])b(x,y,z,w+.02,.3,d+.02,dark);
   continue;
  }
  const c=({containerRed:[.95,.26,.15],containerBlue:[.14,.54,.82],stone:[.65,.67,.61],bench:[.47,.30,.17],planter:[.70,.56,.40]})[m]||palette[m]||palette.plaster;
  b(x,h/2,z,w,h,d,c);facade(x,z,w,d,h,c,m,idx);
  if(m==='crate'&&w>1){
   for(const side of [-1,1]){
    const Z=z+side*d*.5;
    b(x,h*.56,Z,.85,.47,.058,ivory);
    for(const t of [-1,1])b(x+t*.19,h*.59,Z,.085,.128,.072,ink);
    b(x,h*.47,Z,.22,.05,.08,ink);
   }
  }
  if(m==='bench'){for(let i=0;i<4;i++)f(x,z+((i+.5)/4-.5)*d,w-.04,d/4-.022,tint(c,1.09+(i%2)*.09),h+.006);}
  if(m==='planter'){f(x,z,w-.10,d-.10,[.30,.23,.16],h+.006);for(let i=0;i<6;i++){let px=x+((i%2)-.5)*w*.44,pz=z+(Math.floor(i/2)-1)*d*.28;f(px,pz,w*.30,d*.21,[.30,.49,.26],h+.012);}}
  if(m==='hedge'){for(let i=0;i<Math.min(10,Math.ceil(Math.max(w,d)));i++){const n=Math.min(10,Math.ceil(Math.max(w,d))),long=w>d;let xx=x+(long?((i+.5)/n-.5)*w:0),zz=z+(!long?((i+.5)/n-.5)*d:0);b(xx,h-.075,zz,long?w/n:d*.72,.15,long?d*.72:d/n,tint(c,.94+rand(i+idx)*.17));}}
  else if(w>1.7&&d>1.7&&h>2.2&&!m.startsWith('container')&&m!=='crate'){
   // Flat roof parapet coloring, entirely within the wall's top surface.
   f(x,z,w-.08,d-.08,tint(c,.86),h+.002);
   for(const s of [-1,1]){f(x+s*(w/2-.14),z,.24,d-.06,tint(c,1.08),h+.006);f(x,z+s*(d/2-.14),w-.06,.24,tint(c,1.08),h+.007);}
  }
  }finally{
   if(track){parts.set(idx,{offset:start*4,length:a.length-start,gone:false});}
  }
 }
 // Silhouette geometry is placed beyond the arena boundary: no invisible props in combat lanes.
 // The trees beyond the water have one closed, faceted canopy. Nested
 // rotated cubes were shading the same pixels several times per crown.
 function tree(x,z,h,shade){
  b(x,h*.31,z,.24,h*.62,.25,[.42,.31,.19]);
  const tiers=[[.54,.14],[.69,.30],[.94,.256],[1.06,.135]];
  const rings=tiers.map(([y,r],j)=>Array.from({length:6},(_,i)=>{
   const t=(i+j*.17)*Math.PI/3+x*.37;
   const R=h*r*(.88+.23*rand(19*i+x+z));
   return [x+Math.sin(t)*R,h*(y+.038*Math.sin(t*2+j)),z+Math.cos(t)*R]
  }));
  for(let i=0;i<6;i++){
   const k=(i+1)%6;
   for(let j=0;j<3;j++){
    const L=rings[j],H=rings[j+1];
    quad(a,L[i],L[k],H[k],H[i],tint(shade,.75+.132*j+.116*rand(i+z+j)))
   }
   for(const j of [0,3]){
    const row=rings[j],c=tint(shade,j?1.16:.69);
    for(const p of [row[i],row[k],[x,h*(j?1.11:.50),z]])vertex(a,p,c)
   }
  }
 }
 function roof(x,z,w,d,y,col){const ridge=y+Math.min(w,d)*.25;quad(a,[x-w/2,y,z-d/2],[x+w/2,y,z-d/2],[x+w/2,ridge,z],[x-w/2,ridge,z],col);quad(a,[x-w/2,ridge,z],[x+w/2,ridge,z],[x+w/2,y,z+d/2],[x-w/2,y,z+d/2],tint(col,.79));for(const s of [-1,1])for(const v of [[x+s*w/2,y,z-d/2],[x+s*w/2,y,z+d/2],[x+s*w/2,ridge,z]])vertex(a,v,tint(col,.88));}
 function house(x,z,w,d,h,col,roofCol){b(x,h/2,z,w,h,d,col);facade(x,z,w,d,h,col,'plaster',Math.round(x+z));roof(x,z,w+.28,d+.28,h,roofCol);b(x+w*.25,h+.7,z,.35,1.4,.35,tint(col,.82));}
 function ridge(x,z,w,d,h,col){if(desert){ring(x,-.5,z,w,d,h*.81,.63,col,7,x);ring(x,h*.81-.6,z,w*.64,d*.64,h*.2,.86,tint(col,1.09),7,x);return;}const p=[[x-w,0,z-d],[x+w,0,z-d],[x+w,0,z+d],[x-w,0,z+d]],top=[x+w*.12,h,z-d*.18];for(let i=0;i<4;i++)for(const v of [p[i],p[(i+1)%4],top])vertex(a,v,tint(col,.81+i*.09));}
 if(MAP.name==='highlands'){
  for(let i=0;i<18;i++){const x=-15+i*7,z=i%2?-18:H+18;ridge(x,z,9+rand(i)*6,10,9+rand(i+30)*15,[.34,.49,.42]);ridge(x,z+(i%2?-14:14),13,12,18+rand(i+60)*13,[.49,.61,.59]);}
  for(let i=0;i<12;i++){const z=4+i*5.3;conifer(i%2?-4:W+4,z,5+rand(i)*3);}
 }else if(MAP.name==='coast'){
  for(let i=0;i<8;i++){const x=2+i*7.1;house(x,-8-rand(i)*2,5.4,4.5,4.2+rand(i+14)*2.7,[[.89,.83,.68],[.95,.90,.78],[.79,.83,.78]][i%3],[.60,.29,.18]);}
  for(let i=0;i<6;i++)house(W+7,3+i*7,4.5,5.6,4+rand(i+45)*3,[.92,.85,.72],[.53,.29,.20]);
  for(const [x,z,h] of [[-3,5,6],[-3,19,7],[-4,H-5,6.2],[W+3,8,6],[W+3,H-10,6],[12,H+3,6],[W-12,-3,6]])palm(a,x,z,h);
  // A small distant lighthouse on the water.
  b(-16,3.5,H*.7,1.8,7,1.8,[.94,.90,.78]);b(-16,5.6,H*.7,1.84,.7,1.84,[.67,.26,.19]);b(-16,7.45,H*.7,2.2,.8,2.2,[.20,.37,.44]);roof(-16,H*.7,2.5,2.5,7.9,[.62,.29,.22]);
 }else if(MAP.name==='suburb'){
  // The street has its own horizon.
 }else if(desert){
  for(let i=0;i<20;i++){let x=-10+i*4.6,z=i%2?-10:H+10;ridge(x,z,5+rand(i)*3,6,8+rand(i+50)*8,[.70,.48,.28]);}
  for(const x of [-7,W+7])for(let i=0;i<3;i++){let z=5+i*10;b(x,2.5,z,4.4,5,5.4,[.75,.53,.32]);for(let y=1;y<5;y+=.9)b(x,y,z,4.42,.08,5.42,[.62,.42,.25]);b(x,5.2,z,4.7,.4,5.7,[.80,.58,.36]);}
  for(let i=0;i<5;i++)palm(a,3+i*13,H+3,5.7+rand(i)*1.2);
 }else if(harbor){
  function crane(cx,cz,flip){
   const iron=[.84,.41,.12],beam=(p,q,r,c)=>{const dx=q[0]-p[0],dy=q[1]-p[1];const L=Math.hypot(dx,dy);let u=dy/L*r,v=-dx/L*r;quad(a,[p[0]+u,p[1]+v,cz],[p[0]-u,p[1]-v,cz],[q[0]-u,q[1]-v,cz],[q[0]+u,q[1]+v,cz],c);};
   for(const side of [-1,1]){b(cx+side*1.4,7,cz,.45,14,.74,iron);b(cx+side*1.4,.1,cz,1.35,2,2.5,ink)}
   b(cx,7,cz,.48,22,.44,iron);b(cx+5*flip,14,cz,26,.5,.95,iron);
   for(let i=0;i<12;i++)beam([cx+(i%2?1.4:-1.4),i+1],[cx+(i%2?-1.4:1.4),i+2],.12,iron);
   for(const off of [-7,9,17])beam([cx,18],[cx+off*flip,14.2],.075,dark);
   b(cx-5*flip,13.35,cz,3,1.4,1.5,ink);b(cx+2*flip,13.1,cz,2,1.35,1.25,ivory);b(cx+2*flip,13.35,cz,2.04,.53,1.28,dark);
   for(const s of [-1,1])b(cx+12*flip+s*1.1,11.15,cz,.045,5.6,.045,dark);
   b(cx+12*flip,8.34,cz,3,.21,.32,gold);
  }
  crane(-4,10,1);crane(W+4,55,-1);
  for(const z of [-7,H+7]){b(cx,-.87,z,76,1.55,11,[.31,.36,.38]);for(let i=0;i<9;i++){let x=i*7;for(let y of [1.3,3.9])if(y<2||i%3)b(x,y,z,6.8,2.6,2.6,[[.68,.29,.19],[.22,.45,.63],[.61,.65,.61]][i%3]);}}
  for(let i=0;i<19;i++){let x=-33+i*6.8,z=i%2?-29:H+29,h=5+rand(i)*12;b(x,h*.5-1.5,z,5+rand(i+6)*4,h,6,[.38,.49,.54]);}
  const sx=W+19;b(sx,.6,cz,9,3.8,32,[.13,.24,.32]);b(sx,-.6,cz,9.05,1.08,32.05,red);b(sx,4.26,cz+11,7,5.4,6,ivory);b(sx,6.2,cz+11,7.1,1,6.1,ink);
  for(let i=0;i<7;i++)b(sx,3.6,cz-13+i*3,7,2.6,2.85,i%2?[.66,.31,.23]:[.15,.36,.49]);
 }else if(garden){
  for(let i=0;i<18;i++){let x=i%2?-3:W+3,z=2+Math.floor(i/2)*4;tree(x,z,5.2+rand(i+9)*1.7,[.29,.50,.26]);}
  for(let i=0;i<7;i++)tree(3+i*5.7,-4,5.5+rand(i)*2,[.34,.55,.30]);
  for(let i=0;i<5;i++){let x=4+i*8;house(x,H+8,5,4,4.8,[.85,.83,.70],[.37,.48,.38]);}
 }else{
  for(let i=0;i<40;i++){
   const side=i%4,offset=(i%10)*9-26,dist=13+rand(i)*24;
   const x=side<2?offset:side===2?-dist:W+dist,z=side>=2?offset:side===0?-dist:H+dist,h=13+rand(i+207)*34;
   b(x,h/2-20,z,6,h,7,[.32,.40,.48]);b(x,h-20,z,6.08,.39,7.08,i%4?ink:gold);
   for(let j=3;j<h-2;j+=2.3){const Y=j-20;
    for(const q of [0,1]){const u=q?x+Math.sign(cx-x)*3.01:x,v=q?z:z+Math.sign(cz-z)*3.51;
     const pt=(a,b)=>[u+(q?0:a),Y+b,v+(q?a:0)];
     if(a.directions){const n=q?Math.sign(cx-x):Math.sign(cz-z)*3;a.directions.set(a.length,n);a.directions.set(a.length+18,n)}
     quad(a,pt(-2.6,-.5),pt(2.6,-.5),pt(2.6,.5),pt(-2.6,.5),rand(i+j)>.85?[.87,.66,.34]:[.16,.25,.31]);}
   }
  }
  for(let i=0;i<19;i++){let x=3+i*3.7-22,z=i%2?-10-rand(i)*8:H+10+rand(i)*7;let h=6+rand(i+20)*13;b(x,h/2-10,z,4.4,h+20,4.5,[.46,.53,.57]);for(let y=1.3;y<h-1;y+=1.4)b(x,y,z,2.2,.28,4.52,[.23,.34,.40]);b(x,h+.15,z,3.3,.3,4.7,[.57,.62,.63]);}
  for(const x of [-4,W+4]){b(x,-5.8,cz,1.2,28.4,1.2,[.39,.44,.47]);b(x,8.6,cz,2,.40,2,[.56,.59,.60]);for(let i=0;i<3;i++)b(x,8.9+i*.32,cz,.12,.31,1.4,[.26,.31,.33]);}
 }
 // Bomb sites: readable painted boundaries and lettering. Preserve original radius/positions.
 for(const s of (gameMode==='bomb'?MAP.sites:[])){
  const c=[.94,.63,.24],r=s.r;f(s.x,s.z,r*1.65,r*1.65,desert?[.70,.53,.34]:[.61,.66,.64],.026);
  for(const i of [-1,1]){f(s.x+i*r,s.z,.14,r*2,c,.032);f(s.x,s.z+i*r,r*2,.14,c,.034);for(let j=-2;j<=2;j++){f(s.x+i*(r-.34),s.z+j*.6,.27,.15,c,.033);f(s.x+j*.6,s.z+i*(r-.34),.15,.27,c,.033);}}
  const g=glyphs[s.id];if(g)for(let y=0;y<5;y++)for(let x=0;x<3;x++)if(g[y][x]==='1')f(s.x+(x-1)*.34,s.z+(y-2)*.34,.31,.31,[1,.92,.69],.039);
 }
 for(const t of ['T','CT'])for(const p of MAP.spawns[t])f(p.X,p.Z,.50,.50,t==='T'?[.83,.48,.20]:[.20,.61,.74],.04);
}
// Static ground-only directional shadows. No shadow-map render pass.
function shadowHull(points){const p=points.slice().sort((a,b)=>a[0]-b[0]||a[1]-b[1]);const cross=(o,a,b)=>(a[0]-o[0])*(b[1]-o[1])-(a[1]-o[1])*(b[0]-o[0]);const half=list=>{const h=[];for(const v of list){while(h.length>1&&cross(h[h.length-2],h[h.length-1],v)<=0)h.pop();h.push(v);}return h;};return half(p).slice(0,-1).concat(half(p.slice().reverse()).slice(0,-1));}
function rebuildShadows(){
 if(MAP.name==='opera'){
  if(windowMesh)gl.deleteBuffer(windowMesh.buffer);
  if(shadowMesh)gl.deleteBuffer(shadowMesh.buffer);
  windowMesh=shadowMesh=null;return;
 }
 const panes=[];for(const [x,z,w,d,h,m] of MAP.walls)if(m==='glass'){
  const u=w>d?w/2:0,v=d>w?d/2:0;
  quad(panes,[x-u,0,z-v],[x+u,0,z+v],[x+u,h,z+v],[x-u,h,z-v],[.45,.84,.91]);
 }
 if(windowMesh)gl.deleteBuffer(windowMesh.buffer);windowMesh=panes.length?staticMesh(panes):null;
 if(typeof SceneBatches!=='undefined'&&SceneBatches.street){
  if(shadowMesh)gl.deleteBuffer(shadowMesh.buffer);shadowMesh=null;return
 }
 const a=[];
 function clip(poly,axis,bound,sign){
  const out=[];
  for(let j=0;j<poly.length;j++){
   const A=poly[j],B=poly[(j+1)%poly.length],aa=(A[axis]-bound)*sign,bb=(B[axis]-bound)*sign;
   if(aa>=0)out.push(A);
   if((aa>=0)!==(bb>=0)){
    const k=aa/(aa-bb);
    out.push([A[0]+(B[0]-A[0])*k,A[1]+(B[1]-A[1])*k]);
   }
  }
  return out;
 }
 for(const [x,z,w,d,h,m] of MAP.walls){
  if(['void','rim','glass'].includes(m))continue;
  const corners=[[-1,-1],[1,-1],[1,1],[-1,1]].map(([i,j])=>[x+i*w/2,z+j*d/2]);
  const top=corners.map(([x,z])=>[x+h*.55/.72,z-h*.42/.72]);
  const hull=m==='bridge'||m==='step'?top:shadowHull(corners.concat(top));
  for(const [u,v,W,D] of MAP.zones||[]){
   if(Math.abs(x-u)>(w+W)*.5+h||Math.abs(z-v)>(d+D)*.5+h)continue;
   const poly=clip(clip(clip(clip(hull,0,u-W/2,1),0,u+W/2,-1),1,v-D/2,1),1,v+D/2,-1);
   for(let i=1;i<poly.length-1;i++)for(const p of [poly[0],poly[i],poly[i+1]])vertex(a,[p[0],.024,p[1]],[.13,.17,.23]);
  }
 }
 if(shadowMesh)gl.deleteBuffer(shadowMesh.buffer);shadowMesh=staticMesh(a);}
function drawShadows(){if(!shadowMesh?.count||qualityLevel()===0||!$('sceneryShadows').checked)return;gl.uniform1f(loc.uSurface,3);gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);gl.depthMask(false);drawArray(shadowMesh.buffer,shadowMesh.count);gl.depthMask(true);gl.disable(gl.BLEND);}
function clearVisualFX(){debris=[];scorch=[];impactMarks=[];burstFX=[];explosionFX=[];markDirty=true;}
function surfaceHit(p){
 let near=.11,hit=null;
 function plane(axis,value,sign,material){
  const gap=Math.abs(p[axis]-value);
  if(gap<near){near=gap;hit={axis,value,sign,material}}
 }
 G.nearby(p[0],p[2],.11,wall=>{
  const [x,z,w,d,h,m]=wall;
  if(m==='void'||m==='rim'||Math.abs(p[0]-x)>w/2+.11||Math.abs(p[2]-z)>d/2+.11)return;
  let low=G.underside(wall),high=h;
  if(m==='breach'){if(p[1]<2)high=.78;else low=3.15}
  if(p[1]<low-.11||p[1]>high+.11)return;
  plane(0,x-w/2,-1,m);plane(0,x+w/2,1,m);plane(2,z-d/2,-1,m);plane(2,z+d/2,1,m);
  plane(1,high,1,m);if(low>0)plane(1,low,-1,m);
 });
 if(!hit&&p[1]<.08&&p[1]>=-.01)hit={axis:1,value:0,sign:1,material:'stone'};
 return hit;
}
function addImpactMark(p){if(!$('combatVFX').checked||qualityLevel()===0)return;const hit=surfaceHit(p);if(!hit)return;const q=p.slice();q[hit.axis]=hit.value+hit.sign*(hit.axis===1?.043:.041);impactMarks.push({p:q,axis:hit.axis,sign:hit.sign,r:.038+Math.random()*.028,angle:Math.random()*6.28,material:hit.material});if(impactMarks.length>120)impactMarks.shift();markDirty=true;}
function drawMarks(){if(!$('combatVFX').checked||qualityLevel()===0)return;if(markDirty){const a=[];for(const m of impactMarks){const axes=[0,1,2].filter(i=>i!==m.axis);for(const [r,c] of [[m.r,[.40,.37,.32]],[m.r*.54,[.105,.10,.09]]]){const center=m.p.slice();if(r<m.r)center[m.axis]+=m.sign*.003;const point=i=>{const q=center.slice(),an=m.angle+i*Math.PI/5;q[axes[0]]+=Math.cos(an)*r;q[axes[1]]+=Math.sin(an)*r;return q;};for(let i=0;i<10;i++)for(const p of [center,point(i),point(i+1)])vertex(a,p,c);}}gl.bindBuffer(gl.ARRAY_BUFFER,markBuffer);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(a),gl.DYNAMIC_DRAW);markCount=a.length/6;markDirty=false;}if(markCount){gl.uniform1f(loc.uSurface,1);gl.depthFunc(gl.LEQUAL);drawArray(markBuffer,markCount);gl.depthFunc(gl.LESS);}}
function burstVisual(e){if(e.pos&&['launcher','frag','cell','charge'].includes(e.kind)&&e.pos[1]>=0&&e.pos[1]<1.5){scorch.push([e.pos[0],e.pos[2]]);if(scorch.length>24)scorch.shift();}if(e.pos&&(e.kind==='launcher'||e.kind==='frag'||e.kind==='cell'||e.kind==='charge')){explosionFX.push({p:e.pos.slice(),life:.72,kind:e.kind,radius:e.radius||4});if(explosionFX.length>16)explosionFX.shift();if($('blastDetail').checked&&qualityLevel()>0&&$('combatVFX').checked){for(let j=0;j<3;j++)emitDetail(e.pos,'smoke');}}if(!$('combatVFX').checked||qualityLevel()===0||!e.pos||e.kind==='smoke')return;const frag=e.kind==='cell'||e.kind==='frag'||e.kind==='launcher';for(let i=0;i<(frag?18:8);i++){const an=i*2.39996,speed=2+Math.random()*5;burstFX.push({p:e.pos.slice(),v:[Math.cos(an)*speed,1+Math.random()*5,Math.sin(an)*speed],life:frag?.46:.18,max:frag?.46:.18,frag});}if(burstFX.length>72)burstFX.splice(0,burstFX.length-72);}
// Core explosion feedback is gameplay readability, not an optional particle effect.
function drawExplosionFX(a,dt){for(const e of explosionFX){e.life-=dt;if(e.life<=0)continue;const k=1-e.life/.72,r=.22+(e.radius-.22)*Math.min(1,k*2.1),p=e.p;const detail=$('blastDetail').checked&&qualityLevel()>0&&$('combatVFX').checked;for(let i=0;i<10;i++){const q=i*Math.PI/5,d=[Math.cos(q),Math.sin(q*2)*.38,Math.sin(q)];const A=p.map((v,j)=>v+d[j]*r*.30),B=p.map((v,j)=>v+d[j]*r);if(k<.65)limb(a,A,B,.12*(1-k)+.025,[1,.35+.45*(1-k),.10]);}if(k<.35){const size=.28+k*2.8;box(a,...p,size,size,size,[1,.85,.38]);if(detail)for(let i=0;i<5;i++){const q=i*2.39996;box(a,p[0]+Math.cos(q)*size*.48,p[1]+size*.18,p[2]+Math.sin(q)*size*.48,size*.65,size*.72,size*.65,[1,.42,.095],q);}}if(k<.92){const n=detail?28:14;for(let i=0;i<n;i++){const q=i*2*Math.PI/n,q2=(i+1)*2*Math.PI/n,y=p[1]+.04,A=[p[0]+Math.cos(q)*r,y,p[2]+Math.sin(q)*r],B=[p[0]+Math.cos(q2)*r,y,p[2]+Math.sin(q2)*r];limb(a,A,B,.035*(1-k)+.012,[.85*(1-k)+.10,.48*(1-k)+.09,.15]);}}}explosionFX=explosionFX.filter(e=>e.life>0);}
function emitDetail(p,kind){if(!$('combatVFX').checked||qualityLevel()===0)return;if(kind==='smoke'&&!$('muzzleSmoke').checked||kind==='dust'&&!$('impactDust').checked)return;const n=kind==='smoke'?3:5;for(let i=0;i<n;i++){const q=Math.random()*6.283,sp=kind==='smoke'?.35:1.1;burstFX.push({p:p.slice(),v:[Math.cos(q)*sp,.25+Math.random()*.6,Math.sin(q)*sp],life:.65,max:.65,kind});}if(burstFX.length>72)burstFX.splice(0,burstFX.length-72);}
function drawBurstFX(a,dt){if(!$('combatVFX').checked||qualityLevel()===0){burstFX=[];return;}for(const b of burstFX){b.life-=dt;if(b.life<=0)continue;if(b.kind){b.v[1]+=dt*.25;for(let i=0;i<3;i++)b.p[i]+=b.v[i]*dt;const f=b.life/b.max,r=(1-f)*.12+.035;box(a,...b.p,r,r,r,b.kind==='smoke'?[.43,.46,.48]:[.62,.56,.46],f*3);continue;}b.v[1]-=12*dt;for(let i=0;i<3;i++)b.p[i]+=b.v[i]*dt;if(b.c){box(a,...b.p,b.size,b.size*.55,b.size,b.c,b.life*12);continue}if(b.p[1]<.04){b.life=0;continue;}const f=b.life/b.max,tail=b.p.map((v,i)=>v-b.v[i]*.026);limb(a,b.p,tail,.022*f,b.frag?[1,.35+.5*f,.12]:[.90,.94,1]);}burstFX=burstFX.filter(b=>b.life>0);}
function updateLight(){let power=0,pos=[cam.x,cam.eye??EYE,cam.z];if($('combatVFX').checked&&qualityLevel()>0){for(const s of shots){if(s.age>.075)continue;const p=s.visualFrom||s.from,d=Math.hypot(p[0]-cam.x,p[1]-(cam.eye??EYE),p[2]-cam.z);const k=(1-s.age/.075)*.8/(1+d*.24);if(k>power){power=k;pos=p;}}}if($('blastDetail').checked&&$('combatVFX').checked&&qualityLevel()>0){for(const e of explosionFX){const k=Math.max(0,(e.life-.40)/.32)*3;if(k>power){power=k;pos=e.p;}}}SceneBatches.light(pos,power);gl.uniform3fv(loc.uLightPos,pos);gl.uniform1f(loc.uLightPower,power);gl.uniform3fv(loc.uSunTint,atmosphere.sun);}
// Oriented sleeve segments join shoulder, elbow and the grip positions.
function limb(out,A,B,w,col){let d=B.map((v,i)=>v-A[i]),l=Math.hypot(...d);if(l<.001)return;d=d.map(v=>v/l);let side=[d[2],0,-d[0]],sl=Math.hypot(...side);side=sl>.001?side.map(v=>v/sl):[1,0,0];let up=[d[1]*side[2]-d[2]*side[1],d[2]*side[0]-d[0]*side[2],d[0]*side[1]-d[1]*side[0]];let ring=P=>[[-1,-1],[1,-1],[1,1],[-1,1]].map(([x,y])=>P.map((v,i)=>v+w*.5*(x*side[i]+y*up[i]))),a=ring(A),b=ring(B);for(let i=0;i<4;i++)quad(out,a[i],a[(i+1)%4],b[(i+1)%4],b[i],tint(col,.76+i*.10));quad(out,...a,col);quad(out,...b,col);}
function character(a,p,t){if(zombieMode&&p.bot)return ghoulMesh(a,p,t);
 if(!p.alive&&p.y<-.16)return;
 const xf=Arsenal.worldPose(p),g=Arsenal.gripPoints(p.weapon),grips={right:xf(...g.right),left:xf(...g.left)};
 if(p.alive){if(p.protected)flat(a,p.x,p.z,.68,.57,[.70,.86,.98],p.y+.035);else SceneBatches.footprint(p);worldGuns.push({id:p.weapon,xf,skin:p.skin});
 if(p.dual){const second=Arsenal.worldPose(p,p.weapon,-1);grips.left=second(...Arsenal.pairGrip(p.weapon,-1));worldGuns.push({id:p.weapon,xf:second,skin:p.skin})}}
 if((simpleActors()&&p.bot)||((p.x-cam.x)**2+(p.z-cam.z)**2>38*38&&qualityLevel()<2)){const c=p.team==='CT'?[.11,.58,1]:[.95,.24,.12],h=1-.35*p.stance;if(p.alive){box(a,p.x,p.y+.85*h,p.z,.56,1.35*h,.35,c,p.yaw);box(a,p.x,p.y+1.65*h,p.z,.38,.38*h,.38,[.28,.31,.34],p.yaw);}else box(a,p.x,p.y+.13,p.z,.6,.25,1.5,c,p.yaw);return;}
 const detail=qualityLevel()>1&&(p.x-cam.x)**2+(p.z-cam.z)**2<144;
 if(!p.alive&&!p.rag){p.deathFloor=0;G.nearby(p.x,p.z,.34,([x,z,w,d,h])=>{if(p.y>=h-.08&&Math.abs(p.x-x)<w/2&&Math.abs(p.z-z)<d/2)p.deathFloor=Math.max(p.deathFloor,h)});}
 Characters.draw(a,p,t,grips,detail,$('blood').checked,$('gore').checked);
}
function bindGeometry(b){gl.bindBuffer(gl.ARRAY_BUFFER,b);gl.enableVertexAttribArray(loc.aPos);gl.enableVertexAttribArray(loc.aColor);gl.vertexAttribPointer(loc.aPos,3,gl.FLOAT,false,24,0);gl.vertexAttribPointer(loc.aColor,3,gl.FLOAT,false,24,12);}
function drawArray(b,count,first=0){bindGeometry(b);gl.drawArrays(gl.TRIANGLES,first,count)}
function bloodBurst(e){
 if(!$('blood').checked||!e.pos||!e.dir)return;
 const heavy=['frag','launcher','breach','twins','cell','charge'].includes(e.weapon);
 const gore=!!(e.fatal&&(zombieMode||e.head||heavy)&&$('gore').checked), enhanced=$('impactfx').checked;
 let count=gore?(enhanced?(heavy?112:84):36):enhanced?(heavy?48:e.head?42:28):(e.head?14:9);
 // Only a handful of droplets leave marks. Bound the horizontal travel
 // even when the server sends a strong blast impulse.
 if(zombieMode){
  count=Math.ceil(count*.72);
  const marks=gore?(heavy?7:5):2;
  const norm=Math.max(1,Math.hypot(...e.dir));
  for(let i=0;i<count;i++){
   const chunk=gore&&i<(heavy?5:3),speed=.35+Math.random()*.94;
   const v=e.dir.map(x=>x/norm*speed+(Math.random()-.5)*(gore?1.85:1.3));
   v[1]=v[1]*.52+Math.random()*1.55-.4;
   const life=.49+Math.random()*.36;
   const scale=Math.min(1,1.05/(life*Math.hypot(v[0],v[2])||1));
   v[0]*=scale;v[2]*=scale;
   particles.push({p:e.pos.slice(),v,life,chunk,gore,mark:i<marks,
    r:chunk?.051+Math.random()*.033:.016+Math.random()*(gore?.04:.029),
    c:chunk?[.145,.017,.016]:[.185+Math.random()*.068,.016,.02]});
  }
  if(particles.length>300)particles.splice(0,particles.length-300);
  return;
 }
 count=Math.ceil(count*1.1);
 for(let i=0;i<count;i++){
  const chunk=gore&&i<(heavy?14:8), power=1.4+Math.random()*(gore?5.8:3.8), scatter=gore?6:3;
  particles.push({p:e.pos.slice(),v:[e.dir[0]*power+(Math.random()-.5)*scatter,e.dir[1]*power+Math.random()*(gore?5:3)-.4,e.dir[2]*power+(Math.random()-.5)*scatter],life:.7+Math.random()*(gore?.75:.45),r:chunk?.07+Math.random()*.045:.018+Math.random()*(gore?.065:.04),c:chunk?[.20,.029,.025]:[.28+Math.random()*.13,.021,.021],chunk,gore});
 }
 if(particles.length>480)particles.splice(0,particles.length-480);
}
function decalAt(p,velocity,large=false){if(p[1]<-.01)return;let axis=1,sign=1,near=.075;G.nearby(p[0],p[2],.09,w=>{if(p[0]<w[0]-w[2]/2-.06||p[0]>w[0]+w[2]/2+.06||p[2]<w[1]-w[3]/2-.06||p[2]>w[1]+w[3]/2+.06||p[1]<G.underside(w)-.06||p[1]>w[4]+.06)return false;for(const [i,v,n] of [[0,w[0]-w[2]/2,-1],[0,w[0]+w[2]/2,1],[2,w[1]-w[3]/2,-1],[2,w[1]+w[3]/2,1],[1,w[4],1]]){let d=Math.abs(p[i]-v);if(d<near){near=d;axis=i;sign=n;}}return false});if(p[1]<.025){axis=1;sign=1;p[1]=.031;}else if(near===.075)return;let q=p.slice();q[axis]+=sign*.018;if(zombieMode&&!large&&Math.random()<.55)return;
 const born=performance.now();
 decals.push({born,large,p:q,axis,sign,r:(large?.09+Math.random()*.24:.04+Math.random()*.13)*(zombieMode?.66:1),shape:Array.from({length:9},()=>.48+Math.random()*.65),angle:Math.random()*Math.PI*2});if(decals.length>(zombieMode?650:280)){const small=zombieMode?decals.findIndex(m=>!m.large):-1;decals.splice(Math.max(0,small),1);}}
const dropletDir=[0,0,0];
function drawBlood(a,dt){
 if(!$('blood').checked){if(particles.length)particles=[];if(decals.length)decals=[];return}
 let kept=0;
 for(let i=0;i<particles.length;i++){
  const b=particles[i],p=b.p,v=b.v;b.life-=dt;if(b.life<=0)continue;
  v[1]-=8.5*dt;
  const speed=Math.sqrt(v[0]*v[0]+v[1]*v[1]+v[2]*v[2]),l=speed*dt;
  if(l>.00001){
   const dir=dropletDir;
   dir[0]=v[0]/speed;dir[1]=v[1]/speed;dir[2]=v[2]/speed;
   const d=G.wallRay(p,dir,l),hit=d<l-1e-5,travel=hit?d:l;
   p[0]+=dir[0]*travel;p[1]+=dir[1]*travel;p[2]+=dir[2]*travel;
   if(hit||p[1]<=.03){
    if(b.mark!==false)decalAt(p,v,b.gore);
    continue
   }
  }
  particles[kept++]=b;
  if(!inFrame(p[0],p[1],p[2],b.r*3,b.r*3,b.r*3))continue;
  if(b.chunk)box(a,p[0],p[1],p[2],b.r,b.r*.8,b.r,b.c,b.life*6);
  else box(a,p[0],p[1],p[2],b.r*.65,b.r*(1+Math.min(3,Math.abs(v[1])*.25)),b.r*.65,b.c)
 }
 particles.length=kept;
 SurfaceMarks.draw(decals,performance.now())
}
function cameraToWorld(v){let f=G.direction(cam.yaw,cam.pitch),r=[Math.cos(cam.yaw),0,-Math.sin(cam.yaw)],u=[-Math.sin(cam.yaw)*Math.sin(cam.pitch),Math.cos(cam.pitch),-Math.cos(cam.yaw)*Math.sin(cam.pitch)];return [cam.x,cam.eye??EYE,cam.z].map((n,i)=>n+r[i]*v[0]+u[i]*v[1]+f[i]*v[2]);}
function drawShot(a,s,dt){
 const first=s.age===0;s.age+=dt;s.life-=dt;if(s.life<=0)return;
 const own=s.id===myId&&me?.alive,remote=poses.get(s.id),visible=remote?.alive&&remote.weapon===s.weapon,viewed=own||(s.id===viewId&&!me?.alive);
 const fallback={x:s.from[0],y:s.from[1]-(s.crouch?1.04:1.62),z:s.from[2],yaw:s.yaw||0,pitch:s.pitch||0,crouch:s.crouch};
 const source=visible?remote:fallback,side=s.hand||1;
 const pose=viewed&&weaponFrame?.id===s.weapon?{...weaponFrame.anim,hand:side}:null;
 if(!s.visualFrom){s.visualFrom=pose?cameraToWorld(Arsenal.viewMuzzle(s.weapon,pose)):Arsenal.worldMuzzle(source,s.weapon,side);}
 if(!viewed&&visible&&s.age<.075)Arsenal.muzzleFlash(a,Arsenal.worldPose(remote,s.weapon,side),s.weapon,1-s.age*4);
 if(first&&$('casings').checked&&qualityLevel()>0){const xf=pose?((x,y,z)=>cameraToWorld(Arsenal.viewPoint(s.weapon,pose,x,y,z))):Arsenal.worldPose(source,s.weapon,side);const p=xf(.10,.065,.17),q=xf(.23,.08,.18);casings.push({p,v:[(q[0]-p[0])*18,1.9,(q[2]-p[2])*18],life:1.8,spin:Math.random()*6});if(casings.length>48)casings.shift();}
 const start=s.visualFrom;if(first)emitDetail(start,'smoke');for(const end of (s.pellets||[s.to]).slice(0,6)){const v=end.map((n,i)=>n-start[i]),len=Math.hypot(...v);
 // The authoritative hit remains on the server; this is only a short moving tracer.
 if(len>.025&&s.weapon!=='launcher'){let d=v.map(n=>n/len),travel=Math.min(.12,len/150),progress=first?0:Math.min(1,s.age/Math.max(.025,travel));let front=Math.min(len,progress*len+Math.min(1.9,len)),back=Math.max(0,front-1.9);if(first){back=0;front=Math.min(1.9,len);}if(s.age<=Math.max(.05,travel+.025)){let A=start.map((n,i)=>n+d[i]*back),B=start.map((n,i)=>n+d[i]*front);limb(a,A,B,s.weapon==='breach'?.010:.018,[1,.82,.37]);}}}
 if(s.impact&&s.to[1]<-.04){
  if(first&&['garden','harbor','coast','highlands'].includes(MAP.name)&&qualityLevel()>0&&$('combatVFX').checked){
   for(let i=0;i<7;i++){const t=i*2.4;debris.push({p:s.to.slice(),v:[Math.cos(t),1.3+Math.random()*2,Math.sin(t)],life:.38,r:.027,a:t,glass:true,liquid:true,col:[.73,.95,1]});}
   if(debris.length>128)debris.splice(0,debris.length-128);
  }
  return;
 }
 if(first&&s.impact){emitDetail(s.to,'dust');addImpactMark(s.to);const mat=wallMaterialAt(s.to,.08);s.material=mat;if(own)play(mat.startsWith('container')?820:mat==='crate'?220:380,.045,.018,'triangle');}if(s.impact&&$('casings').checked){let k=s.life/.17,pt=s.to;for(let i=0;i<(qualityLevel()===0?1:4);i++){let an=i*1.57+Number(s.id),r=(1-k)*.20;box(a,pt[0]+Math.cos(an)*r,pt[1]+Math.sin(an)*r,pt[2]+Math.sin(an)*r,.035*k,.035*k,.035*k,s.material?.startsWith('container')?[1,.73,.28]:s.material==='crate'?[.65,.43,.23]:[.73,.73,.68]);}}
}
function drawCasings(a,dt){if(!$('casings').checked||qualityLevel()===0){casings=[];return;}for(const c of casings){c.life-=dt;if(c.life<=0)continue;if(!c.rest){c.v[1]-=9.8*dt;const l=Math.hypot(...c.v)*dt;if(l>1e-5){const dir=c.v.map(v=>v*dt/l),d=G.wallRay(c.p,dir,l);if(d<l-1e-5){c.p=c.p.map((v,i)=>v+dir[i]*Math.max(0,d-.02));c.rest=true;}else c.p=c.p.map((v,i)=>v+dir[i]*l);}if(c.p[1]<.035){if(MAP.walls.some(([x,z,w,d,h,m])=>m==='void'&&Math.abs(c.p[0]-x)<w/2&&Math.abs(c.p[2]-z)<d/2)){c.life=0;continue;}c.p[1]=.035;c.v[1]=Math.abs(c.v[1])*.28;c.v[0]*=.6;c.v[2]*=.6;if(c.v[1]<.35)c.rest=true;}c.spin+=dt*14;}box(a,...c.p,.032,.032,.075,[.74,.53,.20],c.spin);}casings=casings.filter(c=>c.life>0);}
// Group opaque triangles once. Movable props keep contiguous storage so a door
// or broken wall can still be updated with a single bufferSubData call.
let terrain=null,stationCache=null;
const planeData=new Float32Array(24);
function cameraPlanes(f,right,up,hw,hh){
 for(let i=0;i<4;i++){
  const v=i<2?right:up,k=i<2?hw:hh,sign=i%2?-1:1,j=i*6;
  for(let n=0;n<3;n++){
   const value=f[n]*k+v[n]*sign;
   planeData[j+n]=value;planeData[j+3+n]=Math.abs(value)
  }
 }
}
// Project the extreme corners of each bounding box onto continuous opaque
// partitions. Drawing is skipped only when the entire box is occluded.
// Cache the spans until a purchase or restart replaces the wall array.
let houseWalls=null,curtains=[];
function updatePartitions(){
 if(houseWalls===MAP.walls)return;
 houseWalls=MAP.walls;curtains=[];
 // Only opaque cores. No foliage, rail gaps, shutters, glass or destructible
 // trim. A door purchase replaces MAP.walls, so closed rooms are never cached.
 const runs=new Map();
 function span(along,at,center,width,bottom,top){
  const key=[along,at,bottom,top].join('/');
  let line=runs.get(key);if(!line)runs.set(key,line=[]);
  line.push({along,at,lo:center-width/2,hi:center+width/2,bottom,top})
 }
 const house=MAP.name==='opera',station=MAP.name==='relay';
 const opaque=new Set(['plaster','blue','stone','mint','coral','shed','containerRed','containerBlue',
  'wheelhouse','sandstone','vent','hedge','column','rack','turbine','concrete','theatre','gate','rock']);
 for(const [x,z,w,d,h,m] of houseWalls){
  if(!opaque.has(m))continue;
  // Orphée gates have a permanent solid lintel directly above the panel.
  const top=house&&m==='gate'?13:h;
  const k=m==='rock'?.59:1;
  if(w>=d||w*k>=2)span(true,z,x,w*k,0,top);
  if(d>w||d*k>=2)span(false,x,z,d*k,0,top);
 }
 if(MAP.name==='pit'||MAP.name==='highlands'||MAP.name==='desert'){
  const base=MAP.name==='pit'?-19:MAP.name==='highlands'?-8:-5;
  for(const [x,z,w,d] of MAP.zones){
   span(true,z,x,w,base,0);span(false,x,z,d,base,0)
  }
 }
 for(const row of runs.values()){
  let last=null;
  for(const wall of row.sort((a,b)=>a.lo-b.lo)){
   if(last&&wall.lo<=last.hi)last.hi=Math.max(last.hi,wall.hi);
   else {curtains.push(wall);last=wall}
  }
 }
 curtains=curtains.filter(w=>w.hi-w.lo>=(house?5:station?3:2.2))
}
// A bounding box is hidden only if all eight corners project inside
// the actual height AND width of a single solid. Test projected intervals
// with the extreme depth of the box, including when the slope is negative.
let spanCount=0;
function prepareSpans(){
 const eye=cam.eye??EYE;
 spanCount=0;
 for(let i=0;i<curtains.length;i++){
  const c=curtains[i],s=c.along?cam.x:cam.z;
  const depth=c.at-(c.along?cam.z:cam.x);
  c.distance=Math.abs(depth);c.sign=depth<0?-1:1;
  if(c.distance<.1)continue;
  const middle=(c.lo+c.hi)*.5,half=(c.hi-c.lo)*.5;
  if(!insidePlanes(c.along?middle:c.at,(c.bottom+c.top)*.5,c.along?c.at:middle,
     c.along?half:0,(c.top-c.bottom)*.5,c.along?0:half))continue;
  c.left=(c.lo+.02-s)/c.distance;c.right=(c.hi-.02-s)/c.distance;
  c.low=(c.bottom+.01-eye)/c.distance;c.high=(c.top-.01-eye)/c.distance;
  c.absLeft=Math.abs(c.left);c.absRight=Math.abs(c.right);
  c.absLow=Math.abs(c.low);c.absHigh=Math.abs(c.high);
  if(spanCount!==i){curtains[i]=curtains[spanCount];curtains[spanCount]=c}
  spanCount++
 }
}
function behindPartition(x,y,z,w,h,d){
 const dx=x-cam.x,dy=y-(cam.eye??EYE),dz=z-cam.z;
 for(let i=0;i<spanCount;i++){
  const c=curtains[i],along=c.along;
  const a=(along?dz:dx)*c.sign,r=along?d:w;
  if(a-r<=c.distance)continue;
  const b=along?dx:dz,q=along?w:d;
  if(b-q>a*c.left+r*c.absLeft&&b+q<a*c.right-r*c.absRight&&
     dy-h>a*c.low+r*c.absLow&&dy+h<a*c.high-r*c.absHigh)return true
 }
 return false
}
function insidePlanes(x,y,z,w,h,d){
 const dx=x-cam.x,dy=y-(cam.eye??EYE),dz=z-cam.z,p=planeData;
 for(let j=0;j<24;j+=6){
  if(p[j]*dx+p[j+1]*dy+p[j+2]*dz+p[j+3]*w+p[j+4]*h+p[j+5]*d<-.03)return false
 }
 return true
}
function inFrame(x,y,z,w,h,d){
 return insidePlanes(x,y,z,w,h,d)&&(!spanCount||!behindPartition(x,y,z,w,h,d))
}
function partitionWorld(a,parts){
 const hidden=SceneMesh.buried(a.boxes,parts);
 const span=MAP.name==='relay'?3:MAP.name==='opera'?5:MAP.name==='highlands'?7:MAP.name==='suburb'?5:4;
 const storey=MAP.name==='opera'?3.6:MAP.name==='pit'?6:4;
 const bins=new Map(),moving=new Map(),packed=new Float32Array(a.length),groups=[];
 const wide=a.length/6>65535;
 const Index=wide?Uint32Array:Uint16Array;
 const indices=new Index(a.length/6);
 for(const p of parts.values())if(p.length)moving.set(p.offset/4,p);
 for(let i=0;i<a.length;){
  const part=moving.get(i);
  if(part){i+=part.length;continue}
  if(hidden.has(i)){i+=36;continue}
  // Keep both triangles of each quad together. Split tall city blocks
  // by height, and keep large backdrops out of the foreground ranges.
  const quadPair=i+36<=a.length&&a[i]===a[i+18]&&a[i+1]===a[i+19]&&a[i+2]===a[i+20]&&
    a[i+12]===a[i+24]&&a[i+13]===a[i+25]&&a[i+14]===a[i+26]&&
    a.directions.get(i)===a.directions.get(i+18)&&!moving.has(i+18)&&!hidden.has(i+18);
  const x=quadPair?(a[i]+a[i+12])*.5:(a[i]+a[i+6]+a[i+12])/3;
  const y=quadPair?(a[i+1]+a[i+13])*.5:(a[i+1]+a[i+7]+a[i+13])/3;
  const z=quadPair?(a[i+2]+a[i+14])*.5:(a[i+2]+a[i+8]+a[i+14])/3;
  const large=Math.max(Math.abs(a[i]-a[i+6]),Math.abs(a[i]-a[i+12]),Math.abs(a[i+2]-a[i+8]),Math.abs(a[i+2]-a[i+14]))>8;
  const normal=a.directions.get(i)||0;
  // Draw sky-facing backdrops and the expensive water surface last, so
  // depth rejection can skip pixels behind the arena and its islands.
  const pass=a[i+3]===-1?4:large?3:x<0||z<0||x>MAP.w||z>MAP.h?2:y<.045?1:0;
  const key=pass*1e10+(normal+3)*1e9+(Math.floor(x/span)+150)*1e6+
   (Math.floor(z/span)+150)*1000+Math.floor(y/storey);
  let bin=bins.get(key);
  if(!bin){bin={normal,offsets:[]};bins.set(key,bin)}
  bin.offsets.push(i);if(quadPair)bin.offsets.push(i+18);i+=quadPair?36:18
 }
 let end=0,used=0;
 function finish(start,first,normal,part){
  let x=Infinity,y=x,z=x,X=-x,Y=-x,Z=-x;
  for(let i=start;i<end;i+=6){
   x=Math.min(x,packed[i]);X=Math.max(X,packed[i]);
   y=Math.min(y,packed[i+1]);Y=Math.max(Y,packed[i+1]);
   z=Math.min(z,packed[i+2]);Z=Math.max(Z,packed[i+2])
  }
  groups.push({first,count:used-first,x:(X+x)/2,y:(Y+y)/2,z:(Z+z)/2,
   w:(X-x)/2,h:(Y-y)/2,d:(Z-z)/2,normal,part,shown:false})
 }
 function packTriangle(src,start){
   for(let t=src;t<src+18;t+=6){
    let dst=end;
    if(indices){
     // Recently emitted vertices cover adjacent triangles, rings, strips
     // and fans. A short search avoids creating string keys at loading.
     for(let q=end-6;q>=start&&q>=end-96;q-=6){
      if(packed[q]!==Math.fround(a[t])||packed[q+1]!==Math.fround(a[t+1])||packed[q+2]!==Math.fround(a[t+2])||
       packed[q+3]!==Math.fround(a[t+3])||packed[q+4]!==Math.fround(a[t+4])||packed[q+5]!==Math.fround(a[t+5]))continue;
      dst=q;break
     }
     indices[used]=dst/6
    }
    if(dst===end)for(let j=0;j<6;j++)packed[end++]=a[t+j];
    used++
   }
 }
 for(const key of [...bins.keys()].sort((a,b)=>a-b)){
  const start=end,first=used,{normal,offsets}=bins.get(key);
  for(let k=0;k<offsets.length;k++)packTriangle(offsets[k],start);
  finish(start,first,normal,null)
 }
 for(const part of moving.values()){
  const start=end,first=used,src=part.offset/4;
  for(let i=0;i<part.length;i+=18)packTriangle(src+i,start);
  finish(start,first,0,part)
 }
 if(used!==a.length/6-hidden.size*6)throw Error('Invalid terrain range');
 // Check the packed vertex count, not the much larger unindexed input.
 if(end/6>65535&&!gl.getExtension('OES_element_index_uint')){
  const flat=new Float32Array(used*6);
  for(let i=0;i<used;i++)for(let j=0;j<6;j++)flat[i*6+j]=packed[indices[i]*6+j];
  return {packed:flat,groups,indices:null,removed:a.length/6-used}
 }
 const finalIndices=indices&&(end/6<=65535&&wide?new Uint16Array(indices.subarray(0,used)):indices.subarray(0,used));
 return {packed:packed.subarray(0,end),groups,indices:finalIndices,removed:a.length/6-used}
}
function uploadTerrain(a){
 Lighting.load();SceneBatches.prepareMap();
 const {packed,groups,indices,removed}=partitionWorld(a,propRanges);
 if(terrain?.ebo)gl.deleteBuffer(terrain.ebo);
 terrain={groups,starts:new Int32Array(groups.length),counts:new Int32Array(groups.length),
  removed,indices,multi:gl.getExtension('WEBGL_multi_draw'),visibleCount:0};
 if(indices){
  if(!terrain.multi){
   terrain.visible=new indices.constructor(indices.length);
   terrain.prevStarts=new Int32Array(groups.length);
   terrain.prevCounts=new Int32Array(groups.length);terrain.prevLength=0
  }
  terrain.ebo=gl.createBuffer();terrain.type=indices.BYTES_PER_ELEMENT===2?gl.UNSIGNED_SHORT:gl.UNSIGNED_INT;
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,terrain.ebo);
  if(terrain.multi)gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,indices,gl.STATIC_DRAW);
  else gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,indices.byteLength,gl.DYNAMIC_DRAW);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,null)
 }
 gl.bindBuffer(gl.ARRAY_BUFFER,staticBuffer);gl.bufferData(gl.ARRAY_BUFFER,packed,gl.STATIC_DRAW);staticCount=packed.length/6;
 if(stationCache){gl.deleteBuffer(stationCache.mesh.buffer);stationCache=null}
}
function visibleGroup(g){
 if(g.part?.gone)return false;
 // Retain the entire group whenever ANY of its faces could face the eye.
 const axis=g.normal,eye=cam.eye??EYE;
 if(axis===1&&cam.x<g.x-g.w-.001||axis===-1&&cam.x>g.x+g.w+.001||
    axis===2&&eye<g.y-g.h-.001||axis===-2&&eye>g.y+g.h+.001||
    axis===3&&cam.z<g.z-g.d-.001||axis===-3&&cam.z>g.z+g.d+.001)return false;
 return inFrame(g.x,g.y,g.z,g.w,g.h,g.d)
}
function drawTerrain(){
 const {groups,starts,counts,multi,indices,visible}=terrain;
 let n=0,last=-1,changed=false;
 const t=terrain;
 // Rotating and moving invalidate ranges, actor motion and light changes do not.
 const cached=t.walls===MAP.walls&&t.x===cam.x&&t.y===cam.eye&&t.z===cam.z&&t.yaw===cam.yaw&&t.pitch===cam.pitch&&
  t.f0===planeData[0]&&t.f1===planeData[1]&&t.f2===planeData[2]&&t.f3===planeData[12]&&t.f4===planeData[13]&&t.f5===planeData[14]&&
  t.spans===curtains&&t.test===visibleGroup;
 if(cached)n=t.ranges;
 else{
  for(let i=0;i<groups.length;i++){
   const g=groups[i],shown=visibleGroup(g);
   if(g.shown!==shown){changed=true;g.shown=shown}
   if(!shown)continue;
   if(g.first===last)counts[n-1]+=g.count;
   else{starts[n]=g.first;counts[n++]=g.count}
   last=g.first+g.count
  }
  t.walls=MAP.walls;t.x=cam.x;t.y=cam.eye;t.z=cam.z;t.yaw=cam.yaw;t.pitch=cam.pitch;
  t.f0=planeData[0];t.f1=planeData[1];t.f2=planeData[2];t.f3=planeData[12];t.f4=planeData[13];t.f5=planeData[14];
  t.spans=curtains;t.test=visibleGroup;t.ranges=n
 }
 if(!n)return;
 const special=SceneBatches.bindTerrain();
 if(indices){
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,terrain.ebo);
  if(multi){
   // The extension takes byte offsets. No visible-index buffer is uploaded
   // as the camera moves. Adjacent ranges have already been coalesced.
   const stride=indices.BYTES_PER_ELEMENT;
   if(!cached)for(let i=0;i<n;i++)starts[i]*=stride;
   multi.multiDrawElementsWEBGL(gl.TRIANGLES,counts,0,terrain.type,starts,0,n)
  }else{
   if(changed){
    // Previous compacted ranges are still resident until the first
    // changed run. Only upload a new suffix on WebGL without multi-draw.
    let k=0,first=n;
    for(let i=0;i<n;i++){
     if(t.prevStarts[i]!==starts[i]||t.prevCounts[i]!==counts[i]||i>=t.prevLength){
      first=i;break
     }
     k+=counts[i]
    }
    const prefix=k;
    for(let i=first;i<n;i++){
     t.prevStarts[i]=starts[i];t.prevCounts[i]=counts[i];
     const end=starts[i]+counts[i];
     for(let j=starts[i];j<end;j++)visible[k++]=indices[j]
    }
    t.prevLength=n;t.visibleCount=k;
    if(k>prefix)gl.bufferSubData(gl.ELEMENT_ARRAY_BUFFER,prefix*visible.BYTES_PER_ELEMENT,visible.subarray(prefix,k))
   }
   gl.drawElements(gl.TRIANGLES,terrain.visibleCount,terrain.type,0);
  }
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,null)
 }else if(multi&&n>1)multi.multiDrawArraysWEBGL(gl.TRIANGLES,starts,0,counts,0,n);
 else for(let i=0;i<n;i++)gl.drawArrays(gl.TRIANGLES,starts[i],counts[i]);
 if(special)gl.useProgram(program)
}
function retireBody(){
 const p=fallen.shift();
 if(p?.frozen)gl.deleteBuffer(p.frozen.buffer)
}
function drawRemains(a,dt,t){
 const now=performance.now(),blood=$('blood').checked,gore=$('gore').checked;
 while(fallen.length&&fallen[0].expires<=now)retireBody();
 for(const p of fallen){
  Characters.tick(p,dt);
  const visible=inFrame(p.x,p.y+.9,p.z,2.3,2.8,2.3);
  if(!visible&&p.rag)continue;
  if(p.rag?.age>2.5){
   if(!p.frozen||blood!==p.cachedBlood||gore!==p.cachedGore){
    const data=[];ghoulMesh(data,p,t);
    if(p.frozen)gl.deleteBuffer(p.frozen.buffer);p.frozen=staticMesh(data);p.cachedBlood=blood;p.cachedGore=gore
   }
   drawArray(p.frozen.buffer,p.frozen.count)
  }else if(visible)ghoulMesh(a,p,t);
  else ghoulMesh([],p,t)
 }
}
function drawWorld(dt,t){if(!gl||!program)return;beginSceneTarget();let r=G.direction(cam.yaw,0),f=G.direction(cam.yaw,cam.pitch),right=[r[2],0,-r[0]],up=[-r[0]*Math.sin(cam.pitch),Math.cos(cam.pitch),-r[2]*Math.sin(cam.pitch)];gl.viewport(0,0,canvas.width,canvas.height);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);gl.uniform1f(loc.uNight,zombieMode?(MAP.name==='opera'?(state?.horde?.wave.Power?5:4):MAP.name==='relay'?(state?.horde?.wave.Power?3:2):1):0);gl.uniform3f(loc.uEye,cam.x,cam.eye??EYE,cam.z);gl.uniform3fv(loc.uRight,right);gl.uniform3fv(loc.uUp,up);gl.uniform3fv(loc.uForward,f);gl.uniform1f(loc.uAspect,canvas.width/canvas.height);const projection=focal()+zoom*((me?.weapon==='marksman')?1.3:2.5);
 gl.uniform1f(loc.uFocal,projection);SceneMesh.begin(projection);
 updatePartitions();cameraPlanes(f,right,up,canvas.width/(canvas.height*projection),1/projection);prepareSpans();resetModel();gl.uniform1f(loc.uView,0);gl.uniform1f(loc.uQuality,qualityLevel());gl.uniform1f(loc.uSurface,0);gl.uniform3fv(loc.uFog,palette.fog);gl.uniform1f(loc.uWave,t%4096);updateLight();Lighting.start();SceneBatches.begin(right,up,f,projection,t);drawTerrain();if(MAP.name!=="opera")drawSky(right,up,f);drawShadows();drawMarks();gl.uniform1f(loc.uSurface,1);const a=dynamicScratch;a.length=0;worldGuns.length=0;if(zombieMode&&state?.horde){drawOutlets(a);drawRemains(a,dt,t)}
 const visible=(p,r=2)=>inFrame(p.x,(p.y||0)+.9,p.z,r,r,r);
 for(const p of poses.values())if(p.id!==(me?.alive?myId:deathcam&&t-deathcam.start<.9?deathcam.killerId:viewId)&&visible(p))character(a,p,t);for(const d of state?.drops||[])if(visible(d))worldGuns.push({id:d.weapon,xf:Arsenal.dropPose(d)});if(state&&['dropped','planted'].includes(state.bomb.state)){let b=state.bomb,by=b.y||0;box(a,b.x,by+.15,b.z,.52,.27,.35,[.18,.20,.17]);box(a,b.x,by+.29,b.z,.28,.05,.19,[.58,.63,.39]);box(a,b.x+.15,by+.32,b.z,.07,.05,.07,state.bomb.state==='planted'&&Math.sin(t*12)>0?[1,.13,.06]:[.25,.15,.09]);}for(const s of shots){drawShot(a,s,dt);}shots=shots.filter(s=>s.life>0);drawBlood(a,dt);drawCasings(a,dt);drawDebris(a,dt);drawBurstFX(a,dt);drawExplosionFX(a,dt);drawUtility(a,t);drawAmbient(a,t);SceneBatches.drawFeet();SceneBatches.drawActors();if(a.length){uploadDynamic(a);drawArray(buffer,a.length/6);}gl.uniform1f(loc.uSurface,2);for(const w of worldGuns)Arsenal.drawWorldMesh(w.id,w.xf,w.skin);resetModel();
 SceneBatches.drawLights();
 if(windowMesh){gl.uniform1f(loc.uSurface,4);gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);gl.depthMask(false);drawArray(windowMesh.buffer,windowMesh.count);gl.depthMask(true);gl.disable(gl.BLEND);}
}
let sway=0,zoom=0,aiming=false,switchAt=0,previousGun='',lastBombBeep=0;
let weaponFrame=null,previousDual=false;
let utilityAnim=-10,bladeAt=-10,landingDip=0,viewGrounded=true,viewVertical=0;
const gunFeel={twins:[.13,.062,9],launcher:[.10,.04,8],pistol:[.04,.025,13],legacy:[.056,.032,12],swift:[.024,.014,18],warden:[.08,.045,9],deagle:[.095,.045,8],breach:[.11,.055,7],compact:[.02,.025,15],smg:[.026,.035,13],rifle:[.055,.05,10],carbine:[.035,.029,12],marksman:[.064,.03,9],sniper:[.095,.027,7],heavy:[.042,.058,9]};let recoilIndex=0,recoilLast=0,recoilPitch=0,recoilRoll=0;
// One normalized pose per frame. Server snapshots control the duration and
// cancellation. The same progress drives both the pose and the audible cues.
let reloadClock=null,lastTube=-9;
function reloadFrame(weapon,deadline,now,playSound){
 if(!deadline||deadline<=now||!WEAPONS[weapon]){reloadClock=null;return 0}
 const raw=clamp(1-(deadline-now)/(WEAPONS[weapon].reload*(me.dual&&weapon!=="twins"?1.28:1)),0,1);
 if(!reloadClock||reloadClock.id!==weapon||reloadClock.deadline!==deadline){
  const tube=weapon==='breach',chain=tube&&deadline>lastTube&&deadline-lastTube<.6;
  const last=!tube||state.you.ammo>=WEAPONS.breach.mag-1||state.you.reserve<=1;
  reloadClock={id:weapon,deadline,progress:0,index:0,chain,last,cues:Arsenal.reloadCues(weapon,me.dual).filter(c=>last||c[1]!=='lock')};
  lastTube=tube?deadline:-9;
 }
 const clock=reloadClock;
 clock.progress=Math.max(clock.progress,raw);
 while(clock.index<clock.cues.length&&clock.progress>=clock.cues[clock.index][0]){
  const [when,kind,level]=clock.cues[clock.index++];
  if(playSound&&clock.progress-when<.115)emitAudio(kind,level);
 }
 return clock.progress;
}
function prepareWeapon(dt,t){
 weaponFrame=null;
 const stamp=performance.now();
 for(const p of poses.values())if(p.dual){
  const elapsed=key=>Math.max(0,(stamp-(p.firedAt?.[key]??-1e6))/1000);
  p.pairShots={1:elapsed(1),[-1]:elapsed(-1)};
  const duration=WEAPONS[p.weapon].reload*(p.weapon==='twins'?1:1.28);
  const remaining=p.pairReload-stamp/1000+offset;
  p.pairPhase=remaining>0?clamp(1-remaining/duration,0,1):0
 }
 if(!state||!me){reloadClock=null;return}
 const viewed=me.alive?me:deathcam&&t-deathcam.start<.9?{weapon:deathcam.weapon}:state.players.find(p=>p.id===viewId&&p.alive);
 if(!viewed){reloadClock=null;return}
 const weapon=viewed.weapon;
 if(weapon!==previousGun||!!viewed.dual!==previousDual){
  previousDual=!!viewed.dual;
  previousGun=weapon;switchAt=t;inspectAt=bladeAt=-10;
  kick=flash=recoilPitch=recoilRoll=recoilIndex=0;reloadClock=null;
 }
 const feel=gunFeel[weapon]||gunFeel.pistol;
 recoilPitch*=Math.exp(-dt*feel[2]);recoilRoll*=Math.exp(-dt*feel[2]);
 const walking=me.alive&&mode==='game'&&state.phase==='live'&&['forward','back','left','right'].some(k=>keys.has(k));
 const own=predicted||me;
 if(me.alive){
  if(own.grounded&&!viewGrounded){
   landingDip=Math.min(1.1,Math.abs(viewVertical)*.11);
   if($('motionFX').checked&&Math.abs(viewVertical)>2)emitDetail([own.x,own.y+.05,own.z],'dust');
  }
  viewGrounded=own.grounded;viewVertical=own.vy||0;
 }else{landingDip=0;viewGrounded=true;viewVertical=0}
 landingDip*=Math.exp(-dt*9);
 weaponBob+=dt*(walking?Math.min(17,6+Math.hypot(own.vx||0,own.vz||0)*.9):2);
 sway*=Math.exp(-dt*9);
 const actor=poses.get(viewed.id);
 const reload=me.alive?reloadFrame(weapon,state.you.reloadAt,stamp/1000-offset,mode==='game'&&state.phase==='live'):actor?.pairPhase||0;
 if(reload>0)inspectAt=-10;
 const remoteFlash=!me.alive&&shots.some(s=>s.id===viewId&&s.age<.07)?.055:0;
 const hold=weapon==='breach'&&reloadClock?
  (!reloadClock.chain&&reload<.45?reload:reloadClock.last&&reload>.55?reload:.45+.018*Math.sin(reload*Math.PI*2)):reload;
 weaponFrame={id:weapon,anim:{hold,dual:viewed.dual,hand:actor?.lastHand||1,shots:actor?.pairShots,
  recoilPitch:me.alive?recoilPitch:0,recoilRoll:me.alive?recoilRoll:0,
  kick:me.alive?kick:remoteFlash*9,flash:me.alive?flash:remoteFlash,
  bob:Math.sin(weaponBob)*(walking?1.5:.22)+(predicted&&!predicted.grounded?clamp(predicted.vy*.12,-.8,.8):0),
  sway:me.alive?sway:0,landing:landingDip,reload,
  switching:clamp(Math.max(1-(t-switchAt)/.23,1-(t-utilityAnim)/.35),0,1),
  ads:0,inspect:me.alive?clamp(1-(t-inspectAt)/1.25,0,1):0,
  slash:me.alive?clamp((t-bladeAt)/.49,0,1):0
 }};
}
function drawWeapon(dt,t){if(weaponFrame)Arsenal.draw(weaponFrame.id,dt,t,{...weaponFrame.anim,identityOwn:!!me?.alive,remote:!me?.alive&&!deathcam?poses.get(viewId):null});}

let radarBase=null,radarWalls=null,radarFloor=-1;
function operaLevel(y){return y>5.7?2:y>1.95?1:0}
function houseLabel(){
 const y=me.y,x=me.x,z=me.z;
 if(operaLevel(y)===2)return z<19?'CINTRES':z<30?'PASSERELLE':'POULAILLER';
 if(operaLevel(y)===1)return z>38?'MEZZANINE':z<33?'LOGES':'BALCON';
 return z<11?'COULISSES':x<11?'COSTUMES':x>45?'ATELIER':z>38?'FOYER':z<20?'SCÈNE':'PARTERRE'
}
let radarShops=-1;
function drawRadar(){if(!state||!me)return;let c=rad,W=c.canvas.width,H=c.canvas.height,k=Math.min(W/MAP.w,H/MAP.h);const level=MAP.name==='opera'?operaLevel(me.y):0;
 if(MAP.name==='opera')text('mapradar',['RDC','01','02'][level]+' / '+houseLabel());
 const shopVersion=state.horde?.wave.Moves??-1;
 if(!radarBase||shopVersion!==radarShops||level!==radarFloor||radarWalls!==MAP.walls||radarBase.width!==W||radarBase.height!==H){
 radarBase??=document.createElement('canvas');
 radarBase.width=W;radarBase.height=H;
 radarFloor=level;radarWalls=MAP.walls;rad.canvas.parentElement.classList.toggle('storeys',MAP.name==='opera');c=radarBase.getContext('2d');
 c.setTransform(1,0,0,1,0,0);c.clearRect(0,0,W,H);c.fillStyle='#18252d';c.fillRect(0,0,W,H);c.translate((W-MAP.w*k)/2,(H-MAP.h*k)/2);c.fillStyle=['coast','garden','harbor','suburb'].includes(MAP.name)?'#133447':'#0d141b';c.fillRect(0,0,MAP.w*k,MAP.h*k);
 if(MAP.name!=='opera'||!level)for(const [x,z,w,d,m] of MAP.zones||[]){c.fillStyle=m==='pier'?'#83694d':m==='grass'||m==='lawn'?'#456443':'#3b4a53';c.fillRect((x-w*.5)*k,(z-d*.5)*k,w*k+.25,d*k+.25);}
 for(const w of MAP.walls){if(w[5]==='void'||w[5]==='rim')continue;
 if(MAP.name==='opera'){
   const m=w[5],base=w[6]||0;
   if(m==='bridge'?operaLevel(w[4])!==level:m==='step'?level>1||(level===1&&w[0]>=18.99&&w[0]<=37.01&&w[1]<20):m==='flight'?level===0:base>level*3.6+1.8||w[4]<level*3.6-.01)continue;
 }
 c.fillStyle=({crate:'#96734e',door:'#31cbaa',glass:'#8ccad8',board:'#ac8049',cell:'#fa7435',step:'#e5ad59',flight:'#e5ad59',bridge:'#89624c'})[w[5]]||'#687983';c.fillRect((w[0]-w[2]/2)*k,(w[1]-w[3]/2)*k,w[2]*k,w[3]*k);}for(const s of (gameMode==='bomb'?MAP.sites:[])){c.strokeStyle='#d6a854';c.strokeRect((s.x-s.r)*k,(s.z-s.r)*k,s.r*2*k,s.r*2*k);c.fillStyle='#eecb83';c.font='bold 13px monospace';c.fillText(s.id,s.x*k-4,s.z*k+4);}
 radarShops=shopVersion;if(zombieMode&&state.horde)drawShopSigns(c,k);
 }
 c=rad;c.setTransform(1,0,0,1,0,0);c.drawImage(radarBase,0,0);
 c.translate((W-MAP.w*k)/2,(H-MAP.h*k)/2);
 if(zombieMode&&state.horde)hordeRadar(c,k);for(const p of state.players){if(!p.alive||(solo?p.id!==myId:p.team!==me.team))continue;c.fillStyle=p.id===myId?'#fff':p.team==='T'?'#e8b769':'#6bcbdf';c.beginPath();c.arc(p.x*k,p.z*k,p.id===myId?4:3,0,Math.PI*2);c.fill();if(p.id===myId){c.strokeStyle='#fff';c.beginPath();c.moveTo(p.x*k,p.z*k);c.lineTo(p.x*k+Math.sin(yaw)*9,p.z*k+Math.cos(yaw)*9);c.stroke();}}let b=state.bomb;if(b.state==='planted'||b.state==='dropped'&&me.team==='T'){c.fillStyle='#ff6357';c.fillRect(b.x*k-3,b.z*k-3,6,6);}}
// Optional resolution control. Only the WebGL buffer changes size.
// Menus and background tabs do not count toward the performance target.
const scaler={scale:1,since:0,frames:0,stable:0};
function resize(){
 const setting=$('quality').value;
 const d=Math.min(setting==='adaptive'?scaler.scale:Number(setting)||1,Math.sqrt(5500000/(innerWidth*innerHeight)));
 const w=Math.max(1,innerWidth*d|0),h=Math.max(1,innerHeight*d|0);
 if(canvas.width!==w)canvas.width=w;
 if(canvas.height!==h)canvas.height=h
}
function adaptFrame(time,limit){
 if($('quality').value!=='adaptive'||mode!=='game'||state?.phase!=='live'){
  scaler.since=scaler.stable=0;return
 }
 if(!scaler.since||time-scaler.since>3500){scaler.since=time;scaler.frames=0;return}
 const elapsed=time-scaler.since;
 scaler.frames++;if(elapsed<1500)return;
 const rate=scaler.frames*1000/elapsed,goal=Math.min(60,limit||60),previous=scaler.scale;
 scaler.frames=0;scaler.since=time;
 if(rate<goal*.88){scaler.scale=Math.max(.65,previous-(rate<goal*.65?.15:.075));scaler.stable=0}
 else if(rate>goal*.97){
  if(++scaler.stable>=4){scaler.scale=Math.min(1,previous+.05);scaler.stable=0}
 }else scaler.stable=0;
 if(previous!==scaler.scale)resize()
}
window.addEventListener('resize',resize);$('quality').addEventListener('change',resize);resize();
let deathcam=null;function updateCamera(dt,t){const blend=Math.min(1,dt*18);for(const p of poses.values()){p.x+=(p.tx-p.x)*blend;p.z+=(p.tz-p.z)*blend;p.y+=(p.ty-p.y)*blend;p.stance+=(Number(p.crouch)-p.stance)*blend;if(Number.isFinite(p.targetYaw))p.yaw+=Math.atan2(Math.sin(p.targetYaw-p.yaw),Math.cos(p.targetYaw-p.yaw))*blend;if(Number.isFinite(p.targetPitch))p.pitch+=(p.targetPitch-p.pitch)*blend;if(!simpleActors()||zombieMode)Characters.tick(p,dt);}if(deathcam&&!me?.alive&&t-deathcam.start<.9&&deathcam.trail.length){const k=clamp((t-deathcam.start)/.9,0,1)*(deathcam.trail.length-1),i=Math.floor(k),a=deathcam.trail[i],b=deathcam.trail[Math.min(i+1,deathcam.trail.length-1)],f=k-i;cam.x=a.x+(b.x-a.x)*f;cam.z=a.z+(b.z-a.z)*f;cam.eye=a.y+(b.y-a.y)*f;cam.pitch=a.pitch+(b.pitch-a.pitch)*f;cam.yaw=a.yaw+Math.atan2(Math.sin(b.yaw-a.yaw),Math.cos(b.yaw-a.yaw))*f;show('deathcamLabel',true);text('deathcamLabel','ÉLIMINÉ PAR '+deathcam.killer);return;}show('deathcamLabel',false);if(me?.alive){cam.yaw=yaw;cam.pitch=pitch;let p=predicted||me;const decay=Math.exp(-dt*18);for(const k of ['x','y','z'])correction[k]*=decay;let next=p,fraction=0;if(predicted&&state?.phase==='live'&&!safeMode()){if(!extrapolation||extrapolation.version!==predictionVersion||extrapolation.base!==p){const q={...p,yaw};G.physics(q,currentInput(),!!state.you.action);extrapolation={version:predictionVersion,base:p,next:q};}next=extrapolation.next;fraction=clamp((performance.now()-lastPredictionAt)/25,0,1);}cam.x=p.x+(next.x-p.x)*fraction+correction.x;cam.z=p.z+(next.z-p.z)*fraction+correction.z;eyeOffset+=( (p.crouch?1.04:1.62)-eyeOffset)*Math.min(1,dt*15);cam.eye=p.y+(next.y-p.y)*fraction+correction.y+eyeOffset;if(safeMode()){const v=poses.get(myId);if(v){cam.x=v.x;cam.z=v.z;cam.eye=v.y+eyeOffset;}}}else if(me){let p=poses.get(viewId);if(!p?.alive){viewId=spectators()[0]?.id||null;p=poses.get(viewId);}if(p){cam.x=p.x;cam.z=p.z;cam.eye=p.y+1.62-.58*p.stance;cam.yaw=p.yaw;cam.pitch=state.players.find(x=>x.id===p.id)?.pitch||0;}else{cam.x=me.x;cam.z=me.z;cam.eye=me.y+1.62;cam.yaw=yaw;cam.pitch=pitch;}}else{cam.x=MAP.spawns.T[0].X;cam.z=MAP.spawns.T[0].Z;cam.eye=2.2;cam.yaw=MAP.spawnYaw.T+Math.sin(t*.12)*.45;cam.pitch=.035;}}
const stepStates=new Map();
function surfaceStep(q){
 let sound='';
 G.nearby(q.x,q.z,.25,w=>{
  if(Math.abs((q.y||0)-w[4])>=.10||Math.abs(q.x-w[0])>w[2]/2+.25||Math.abs(q.z-w[1])>w[3]/2+.25)return false;
  const m=w[5];
  if(m==='step'||m==='bridge'||m==='flight')sound=MAP.name==='garden'||MAP.name==='opera'?'stepWood':['harbor','pit'].includes(MAP.name)?'stepMetal':'step';
  else if(m.startsWith('container'))sound='stepMetal';
  else if(m==='crate'||m==='bench'||m==='stage'||m==='seats'||m==='boxseats')sound='stepWood';
  else sound=m==='hedge'?'stepGrass':'step';
  return true
 });
 if(sound)return sound;
 let material=MAP.name==='desert'?'sand':['garden','highlands'].includes(MAP.name)?'grass':'stone';
 for(const zone of MAP.zones||[]){const [x,z,w,d,m]=zone;if(Math.abs(q.x-x)<=w/2&&Math.abs(q.z-z)<=d/2)material=m;}
 for(const [x,z,w,d,m] of MAP.zones||[])if(['courtyard','cargo'].includes(m)&&Math.abs(q.x-x)<=w/2&&Math.abs(q.z-z)<=d/2)material=m;
 return material==='grass'?'stepGrass':material==='sand'?'stepSand':['deck','grate','roof','cargo'].includes(material)?'stepMetal':material==='pier'?'stepWood':'step';
}
let ambientAt=0;function updateAmbience(t){if(t<ambientAt)return;ambientAt=t+.25;try{ImpactAudio.ambience(MAP.name,joined&&mode==='game'&&!document.hidden&&$('sound').checked&&$('ambience').checked?Number($('volume').value)*.12:0);}catch(e){logDiag('AMBIENCE ERROR '+e.message);}}
function stepActor(q,id,own,t){
 let prev=stepStates.get(id);
 if(!prev){prev={ground:q.grounded,next:t};stepStates.set(id,prev)}
 const landed=q.grounded&&!prev.ground;
 prev.ground=q.grounded;
 if(!q.grounded||(!landed&&t<prev.next))return;
 const speed=Math.hypot(q.vx||0,q.vz||0);
 if(!landed&&speed<=1.5)return;
 const pos=own?null:[q.x,q.y+.1,q.z];
 if(landed)emitAudio('land',.35,pos);
 if(speed>1.5&&t>=prev.next){
  emitAudio(surfaceStep(q),q.crouch?.075:.24,pos);
  prev.next=t+clamp(2.1/speed,.25,.65)
 }
}
function footstepAudio(t){
 if(!audio||audio.state!=='running'||!$('sound').checked||mode!=='game'||!me?.alive||state?.phase!=='live'){stepStates.clear();return}
 stepActor(predicted||me,myId,true,t);
 for(const q of poses.values())if(q.id!==myId&&q.alive)stepActor(q,q.id,false,t);
 for(const id of stepStates.keys())if(id!==myId&&!poses.get(id)?.alive)stepStates.delete(id)
}
const diagHistory=[];
function logDiag(message){diagHistory.push(new Date().toISOString()+' MODE '+mode+' LOCK '+Number(document.pointerLockElement===canvas)+' HIDDEN '+Number(document.hidden)+' '+message);if(diagHistory.length>600)diagHistory.shift();}
let lastHeartbeat=performance.now();setInterval(()=>{const n=performance.now(),gap=n-lastHeartbeat;lastHeartbeat=n;if(gap>350)logDiag('MAIN HEARTBEAT GAP '+gap.toFixed(1)+'ms');},250);
window.addEventListener('error',e=>logDiag('JS ERROR '+(e.message||'resource failure')+' '+(e.filename||e.target?.src||'')),true);
window.addEventListener('unhandledrejection',e=>logDiag('PROMISE ERROR '+String(e.reason)));
document.addEventListener('pointerlockchange',()=>logDiag('POINTER CHANGE'));
document.addEventListener('visibilitychange',()=>logDiag('VISIBILITY CHANGE'));
$('diagDownload').onclick=()=>{const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([diagHistory.join('\n')],{type:'text/plain'}));a.download='lockdown-diagnostic.txt';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);};$('safeMotion').addEventListener('change',()=>{pendingInputs=[];correction={x:0,y:0,z:0};predicted=me?{...me}:null;predictionVersion++;});
let lastRenderError=-10000,lastHudDraw=0,fpsStart=performance.now(),fpsFrames=0,nextFrame=0,lastCap=-1;
setInterval(()=>{if(document.hidden)drainNetwork();},250);
let spectacleMotion=0,spectacleBlast=0;
let previousGap='',previousSpeed='',previousBlast='';
function updateSpectacle(dt){const active=joined&&mode==='game'&&me?.alive;const p=predicted||me;const speed=Math.hypot(p?.vx||0,p?.vz||0);const enabled=active&&$('motionFX').checked;const target=enabled?clamp((speed-8)/12,0,.65):0;spectacleMotion+=(target-spectacleMotion)*Math.min(1,dt*8);let blast=0;if(enabled)for(const e of explosionFX){const d=Math.hypot(e.p[0]-cam.x,e.p[1]-(cam.eye??EYE),e.p[2]-cam.z);blast=Math.max(blast,Math.max(0,1-d/10)*Math.max(0,(e.life-.43)/.29));}spectacleBlast+=(blast-spectacleBlast)*Math.min(1,dt*18);const velocity=spectacleMotion.toFixed(3),light=(spectacleBlast*.42).toFixed(3);if(velocity!==previousSpeed)$('speedFX').style.opacity=previousSpeed=velocity;if(light!==previousBlast)$('blastFX').style.opacity=previousBlast=light;const grade=$('colorGrade').checked&&qualityLevel()>0;canvas.classList.toggle('spectacle-grade',grade);}
function loop(time){requestAnimationFrame(loop);if(lastRAF){const gap=time-lastRAF;diagMark('frame',gap);if(gap>100)logDiag('RAF GAP '+gap.toFixed(1)+'ms');}lastRAF=time;const cpuStart=performance.now();try{drainNetwork();if(mode==='join'||document.hidden){scaler.since=0;lastFrame=time;return}const limit=Number($('fpslimit').value),cap=state?.paused?Math.min(limit||8,8):mode==='game'?limit:Math.min(limit||30,30);if(cap!==lastCap){nextFrame=time;lastCap=cap;}if(cap>0){const step=1000/cap;if(time+.6<nextFrame)return;nextFrame+=step;if(nextFrame<time-step)nextFrame=time+step;}adaptFrame(time,limit);fpsFrames++;if(time-fpsStart>=500){const fps=fpsFrames*1000/(time-fpsStart);if($('showfps').checked)text('fpscounter',Math.round(fps)+' FPS'+($('debughud').checked?' · '+(1000/fps).toFixed(1)+' ms · RTT '+(latency??'—')+' ms':'') );fpsStart=time;fpsFrames=0;}let dt=state?.paused?0:Math.min(.10,(time-lastFrame)/1000),t=time/1000;lastFrame=time;kick=Math.max(0,kick-dt*5);flash=Math.max(0,flash-dt);hit=Math.max(0,hit-dt);damage=Math.max(0,damage-dt);$('hit').style.opacity=Math.min(1,hit/.18);document.body.classList.toggle('damage',damage>0);const gapPx=(3+Math.min(32,145*G.spread(predicted||me||{},WEAPONS[me?.weapon]||WEAPONS.pistol,kick>.2))+kick*4).toFixed(2)+'px';if(gapPx!==previousGap)$('cross').style.setProperty('--gap',previousGap=gapPx);zoom+=(Number(aiming&&me?.alive&&['sniper','marksman'].includes(me.weapon)&&mode==='game'&&state?.phase==='live'&&!(state.you.reloadAt>performance.now()/1000-offset))-zoom)*Math.min(1,dt*15);show('scope',zoom>.65);$('scope').classList.toggle('marksman',me?.weapon==='marksman');show('cross',!!(me?.alive&&state?.phase==='live'&&zoom<.65));updateCamera(dt,t);updateSpectacle(dt);updateFlash();drawPlayerTags();prepareWeapon(dt,t);footstepAudio(t);updateAmbience(t);const drawStart=performance.now();drawWorld(dt,t);if(zoom<.65){gl.uniform1f(loc.uFocal,1.30);drawWeapon(dt,t);}drawPostFX(t);diagMark('draw',performance.now()-drawStart);if(state?.phase==='live'&&state.bomb.state==='planted'){let remain=state.bomb.explodeAt-(performance.now()/1000-offset);if(t-lastBombBeep>Math.max(.12,Math.min(1,remain/25))){lastBombBeep=t;play(760,.055,Math.max(.015,.09-dist(cam,state.bomb)*.003),'sine');}}if(joined&&time-lastHudDraw>=100){lastHudDraw=time;clockHUD();drawRadar();if(state?.phase==='match')updateFinaleClock();}diagMark('cpu',performance.now()-cpuStart);if(time-diagSince>=1000){const line=`FRAME MAX ${diag.frame.toFixed(1)}ms | CPU ${diag.cpu.toFixed(1)} | DRAW ${diag.draw.toFixed(1)} | STATE ${diag.net.toFixed(1)} | INPUT ${diag.input.toFixed(1)} | CORR ${diag.correction.toFixed(2)} | PKT ${diag.packets} | QUEUE ${ws?.bufferedAmount||0}`;text('diagReport',line);if($('diagOverlay').checked)text('diagLive',line);show('diagLive',$('diagOverlay').checked);logDiag(line+' RTT '+latency+' WORKER GAP '+workerStats.maxGap.toFixed(1)+' COALESCED '+workerStats.dropped+' INBOX '+networkInbox.length);diag={frame:0,cpu:0,net:0,input:0,draw:0,correction:0,packets:0};diagSince=time;}}catch(e){if(performance.now()-lastRenderError>1000){lastRenderError=performance.now();logDiag('RENDER ERROR '+(e.stack||e));console.error(e);}}}
canvas.addEventListener('webglcontextlost',e=>{logDiag('WEBGL CONTEXT LOST');e.preventDefault();setMode(joined?'pause':'join');toast('Contexte graphique perdu. Actualise la page pour reprendre.');});
canvas.addEventListener('webglcontextrestored',()=>location.reload());
try{if(initGL()){Arsenal.prewarm();connect();requestAnimationFrame(loop);}else $('joinform').querySelector('button').disabled=true;}catch(e){console.error(e);text('joinstatus','Erreur graphique : '+e.message);$('joinform').querySelector('button').disabled=true;}

// Host-only match controls; the server independently verifies every command.
let lastHostSettings='';
function updateLobbyTools(s){const host=s.players.find(p=>p.id===s.host),owner=s.host===myId;show('hostTab',owner);if(!owner&&pausePage==='host')selectPause('home');text('lobbyPopulation',zombieMode?s.players.filter(p=>!p.bot).length+'/12 joueurs · Vague '+s.round:s.players.filter(p=>!p.bot).length+'/12 humains · '+s.players.filter(p=>p.bot).length+' bots');text('lobbyOwner',owner?'Tu es l’hôte':'Hôte : '+(host?.name||'—'));text('activeRules',zombieMode?'[E] Acheter · Maintenir [E] 3 s pour relever un ami · [TAB] Plan des achats':ruleText(s.rules));updateExtraHost(s,owner);text('pauseMap',MAP.title.split(' / ')[0]+' · '+modeTitle);
 if(me){
  text('matchKills',me.kills);text('matchDeaths',me.deaths);text('matchAssists',me.assists||0);
  text('matchHS',(me.headshots||0)+' · '+hsPercent(me.headshots,me.kills));
  text('matchStreak',me.bestStreak||0);
 }
 const key=[s.host,s.botTarget,s.difficulty].join('|');if(lastHostSettings!==key){lastHostSettings=key;$('hostBots').value=String(s.botTarget);$('hostDifficulty').value=s.difficulty;syncHostControls();text('hostStatus',zombieMode?'La taille de la horde s’adapte au nombre de joueurs.':s.botTarget?'Bots activés':'Bots désactivés');}}
function syncHostControls(){$('hostDifficulty').disabled=$('hostBots').value==='0';}
$('hostBots').onchange=syncHostControls;$('applyBots').onclick=()=>{if(!state||state.host!==myId)return;if(confirm('Appliquer les réglages et remettre les scores à zéro ?'))send({type:'configureBots',target:Number($('hostBots').value),difficulty:$('hostDifficulty').value});};$('restartMatch').onclick=()=>{if(state?.host===myId&&confirm('Redémarrer le match ? Les scores seront remis à zéro.'))send({type:'restartMatch'});};
$('inviteMatch').onclick=async()=>{const link=location.origin+'/play'+roomQuery;if(['localhost','127.0.0.1','[::1]'].includes(location.hostname)){prompt('Remplace localhost par ton IP LAN avant de partager ce lien :',link);return;}try{await navigator.clipboard.writeText(link);toast('Lien du lobby copié');}catch{prompt('Copie ce lien :',link);}};

let pausePage='home';
function selectPause(page){pausePage=page;for(const b of document.querySelectorAll('[data-pause-tab]'))b.setAttribute('aria-pressed',String(b.dataset.pauseTab===page));for(const el of document.querySelectorAll('[data-pause-page]'))el.hidden=el.dataset.pausePage!==page;document.querySelector('[data-pause-page="'+page+'"]').scrollTop=0;if(page==='profile')Identity.render($('identityPause'),{preview:Arsenal.preview});}
for(const b of document.querySelectorAll('[data-pause-tab]'))b.onclick=()=>selectPause(b.dataset.pauseTab);
function ruleText(r={}){return [r.knifeOnly&&'Couteaux uniquement',r.speedPercent&&`Vitesse ${r.speedPercent}%`,r.gravityPercent&&`Gravité ${r.gravityPercent}%`,r.instantReload&&"Recharge instantanée",r.friendlyFire&&"Tir allié",r.damagePercent&&`Dégâts ${r.damagePercent}%`,r.headOnly&&'Headshots uniquement',r.infiniteReserve&&'Réserve infinie',r.randomLoadout&&'Armes aléatoires'].filter(Boolean).join(' · ')||'Règles classiques';}

function updateExtraHost(s,owner){const targets=s.players.filter(p=>!p.bot&&p.id!==myId),sel=$('kickTarget'),key=targets.map(p=>p.id+':'+p.name).join('|');if(sel.dataset.key!==key){sel.dataset.key=key;sel.replaceChildren(...targets.map(p=>new Option(p.name,p.id)));}$('kickPlayer').disabled=!targets.length;$('banPlayer').disabled=!targets.length;show('rematch',false);show('matchAwards',s.phase==='match');if(s.phase==='match'){const best=[...s.players].sort((a,b)=>b.kills-a.kills)[0],streak=[...s.players].sort((a,b)=>b.bestStreak-a.bestStreak)[0];text('matchAwards',`Meilleur score : ${best?.name||'—'} (${best?.kills||0}) · Meilleure série : ${streak?.name||'—'} (${streak?.bestStreak||0})`);}}
$('kickPlayer').onclick=()=>{if(state?.host===myId&&$('kickTarget').value&&confirm('Expulser ce joueur ?'))send({type:'kickPlayer',id:$('kickTarget').value});};$('rematch').onclick=()=>send({type:'rematch'});

function updateFlash(){const el=$('flashOverlay');const time=performance.now()/1000-offset;let remaining=me?.alive?Math.max(0,(state?.you.flashUntil||0)-time):0;const smoked=(state?.utility||[]).some(u=>u.kind==='smoke'&&u.until>time&&Math.hypot(cam.x-u.pos[0],cam.z-u.pos[2])<2.4&&(cam.eye??1.62)<u.pos[1]+2.7);el.hidden=remaining<=0&&!smoked;el.style.background=remaining>0?'#fff':'#92999b';el.style.opacity=String(remaining>0?Math.min(1,remaining/.65):smoked?.98:0);}
function drawUtility(a,t){const now=performance.now()/1000-offset;for(const u of state?.utility||[]){if(u.until>now&&u.kind==='smoke'){for(let i=0;i<(qualityLevel()===0?5:9);i++){const q=i*2.39996,r=i===0?0:1.45;const x=u.pos[0]+Math.cos(q)*r,z=u.pos[2]+Math.sin(q)*r;Arsenal.rounded(a,[x,u.pos[1]-.15,z],[x,u.pos[1]+2.5,z],1.20,.98,[.56+(i%3)*.025,.59+(i%3)*.025,.61+(i%3)*.025],qualityLevel()===0?6:10);}}else if(!u.until){const k=clamp(1-(u.at-now)/(u.kind==='launcher'?.58:.75),0,1),p=u.start.map((v,i)=>v+(u.pos[i]-v)*k);p[1]+=Math.sin(k*Math.PI)*(u.kind==='launcher'?.34:.6);box(a,...p,.15,.16,.15,u.kind==='launcher'?[.96,.54,.14]:u.kind==='frag'?[.30,.38,.20]:u.kind==='flash'?[.72,.76,.79]:[.39,.48,.49]);}}}

function readProfile(){try{return JSON.parse(localStorage.getItem('lockdown.profile.v13')||'null')||{matches:0,kills:0,deaths:0,assists:0,best:0,headshots:0,hsTrackedKills:0,last:''};}catch{return {matches:0,kills:0,deaths:0,assists:0,best:0,headshots:0,hsTrackedKills:0,last:''}}}
function renderProfile(){const p=readProfile();text('profileStats',`${p.matches} matchs · ${p.kills} kills · ${p.deaths} morts · ${p.assists} assists · record ${p.best} · K/D ${(p.kills/Math.max(1,p.deaths)).toFixed(2)} · HS ${p.headshots||0} (${hsPercent(p.headshots,p.hsTrackedKills)})`);}
function recordProfile(s){let p=readProfile(),id=roomId+':'+s.epoch+':'+s.endAt;if(p.last===id)return;p.last=id;p.matches++;p.kills+=me.kills;p.headshots=(p.headshots||0)+(me.headshots||0);p.hsTrackedKills=(p.hsTrackedKills||0)+me.kills;p.deaths+=me.deaths;p.assists+=me.assists;p.best=Math.max(p.best,me.bestStreak||0);try{localStorage.setItem('lockdown.profile.v13',JSON.stringify(p));}catch{}renderProfile();}
$('clearProfile').onclick=()=>{if(confirm('Effacer les statistiques de ce navigateur ?')){try{localStorage.removeItem('lockdown.profile.v13');}catch{}renderProfile()}};renderProfile();

function changeMap(m){if(!m||m.name===MAP.name)return;while(fallen.length)retireBody();Object.assign(MAP,m);originalWalls=m.walls.slice();doorPanels=originalWalls.filter(w=>w[5]==='door');brokenKey="";debris=[];scorch=[];theme();gl.clearColor(...palette.fog,1);const a=[];buildMap(a,propRanges);uploadTerrain(a);rebuildShadows();poses.clear();shots=[];particles=[];decals=[];casings=[];clearVisualFX();pendingInputs=[];predicted=null;deathcam=null;correction={x:0,y:0,z:0};text('maptitle',MAP.title);document.body.style.setProperty('--photo','url(/vote-'+MAP.name+'.jpg)');text('mapradar',MAP.title.split(' / ')[0]);toast('Carte : '+MAP.title);}
const voteMaps=zombieMode?{opera:'Orphée',relay:'Relay'}:{coast:'Costa',desert:'Dunes',harbor:'Harbor',garden:'Garden',pit:'The Pit',highlands:'Highlands',suburb:'Suburb'};
function updateFinaleClock(){if(state?.phase!=='match')return;const left=Math.max(0,Math.ceil(state.endAt-(performance.now()/1000-offset)));text('finaleTimer',left?left+' s':'Chargement…');}
function renderFinale(s){
 const ranked=[...s.players].sort((a,b)=>b.kills-a.kills||a.deaths-b.deaths||String(a.id).localeCompare(String(b.id))),best=ranked[0],streak=[...ranked].sort((a,b)=>(b.bestStreak||0)-(a.bestStreak||0))[0];
 const tie=solo?(!best||ranked[1]?.kills===best.kills):s.score.T===s.score.CT;
 const winner=solo?best?.id:(s.score.T>s.score.CT?'T':'CT');
 const won=!tie&&(solo?winner===myId:winner===me?.team);
 const xp=Identity.lastAward();show('identityResult',!!xp);if(xp)text('identityResult',xp.training?'Entraînement statique · pas d’XP':(xp.saved?'+':'Session +')+xp.xp+' XP · Niveau '+xp.level+(xp.levelUp?' ↑':'')+(xp.medals.length?' · '+xp.medals.join(' / '):''));
 text('finaleTitle',tie?'ÉGALITÉ':won?'VICTOIRE':'DÉFAITE');$('matchEnd').dataset.outcome=tie?'tie':won?'win':'loss';
 text('finaleResult',solo?(tie?'Score à égalité':best.name+' remporte le match · '+best.kills+' kills'):(tie?'Score à égalité':(winner==='T'?'Attaquants':'Défenseurs')+' remportent le match')+' · '+s.score.T+' – '+s.score.CT);
 if(zombieMode){
 const w=s.horde?.wave||{},id='ld38.'+MAP.name+'.'+!!w.Remix;
 let record=0;try{record=Number(localStorage.getItem(id))||0;if(s.round>record){record=s.round;localStorage.setItem(id,record)}}catch{}
 show('again38',s.host===myId);
 text('finaleTitle',w.Escaped?'EXTRACTION RÉUSSIE':'FIN DE SURVIE');
 text('finaleResult','Vague '+s.round+' · '+ranked.reduce((n,p)=>n+p.kills,0)+' éliminations'+(w.Remix?' · '+w.Won+' défis':'')+(record?' · Record '+record:''));
}text('finaleCurrent','Carte actuelle : '+(voteMaps[MAP.name]||MAP.title));
 const stats=$('finaleStats'),statsKey=JSON.stringify([me?.kills,me?.deaths,me?.assists,me?.headshots,best?.name,best?.kills,streak?.name,streak?.bestStreak]);
 if(stats.dataset.key!==statsKey){stats.dataset.key=statsKey;stats.replaceChildren();for(const [label,value] of [['TON SCORE',`${me?.kills||0} K / ${me?.deaths||0} D / ${me?.assists||0} A`],['HEADSHOTS',`${me?.headshots||0} HS · ${hsPercent(me?.headshots,me?.kills)}`],['MEILLEUR SCORE',best?best.name+' · '+best.kills:'—'],['MEILLEURE SÉRIE',streak?streak.name+' · '+(streak.bestStreak||0):'—']]){const card=document.createElement('div'),l=document.createElement('small'),v=document.createElement('strong');l.textContent=label;v.textContent=value;card.append(l,v);stats.append(card);}}
 const host=$('mapVotes');if(!host.children.length){for(const [id,name] of Object.entries(voteMaps)){const b=document.createElement('button'),img=document.createElement('img'),label=document.createElement('strong'),count=document.createElement('span');b.type='button';b.dataset.map=id;img.src='/vote-'+id+'.jpg';img.alt='Aperçu de '+name;img.draggable=false;label.textContent=name;count.className='vote-count';b.append(img,label,count);b.onclick=()=>send({type:'voteMap',map:id});host.append(b);}}
 let total=0;for(const b of host.children){const id=b.dataset.map,n=s.votes?.[id]||0;total+=n;b.setAttribute('aria-pressed',String(s.myVote===id));b.classList.toggle('selected',s.myVote===id);b.querySelector('.vote-count').textContent=n+(n===1?' vote':' votes');}
 text('finaleVoteStatus',s.myVote?'Ton vote : '+voteMaps[s.myVote]+' · '+total+' vote(s) au total': 'Sélectionne une carte · '+total+' vote(s) au total');updateFinaleClock();
}
$('finaleLeave').onclick=()=>{location.href='/';};
// Browser-reserved shortcuts cannot always be cancelled. Never intercept text entry or menus.
document.addEventListener('keydown',e=>{if(mode==='game'&&document.pointerLockElement===canvas&&!chatOpen&&(e.ctrlKey||e.metaKey)&&['KeyW','KeyS','KeyA','KeyD','KeyR','KeyF','KeyG','KeyH','KeyT','KeyY','KeyB'].includes(e.code)){e.preventDefault();e.stopImmediatePropagation();}},true);
// Best-effort Keyboard Lock in fullscreen on supported secure-context browsers.
function syncKeyboardLock(){const kb=navigator.keyboard;if(!kb?.lock)return;if(document.fullscreenElement&&document.pointerLockElement===canvas&&mode==='game'){try{kb.lock(['KeyW']).catch(()=>{});}catch{}}else{try{kb.unlock();}catch{}}}
document.addEventListener('fullscreenchange',syncKeyboardLock);document.addEventListener('pointerlockchange',syncKeyboardLock);
$('banPlayer').onclick=()=>{if(state?.host===myId&&$('kickTarget').value&&confirm('Bannir cette adresse IP du lobby ? Les autres utilisateurs de cette adresse seront aussi bloqués.'))send({type:'banPlayer',id:$('kickTarget').value});};$('clearBans').onclick=()=>{if(state?.host===myId&&confirm('Lever tous les bannissements de ce lobby ?'))send({type:'clearBans'});};

// Stable wall IDs also address the GPU ranges. Removing a pane or opening a
// door touches that prop only. Its original vertices are retained for reset.
function syncBroken(ids){
 const key=ids.join(',');if(key===brokenKey)return;brokenKey=key;
 const gone=new Set(ids);
 MAP.walls=originalWalls.filter((_,i)=>!gone.has(i));
 if(!gl||!staticBuffer)return;
 gl.bindBuffer(gl.ARRAY_BUFFER,staticBuffer);
 for(const [id,part] of propRanges){
  const hidden=gone.has(id);if(part.gone===hidden)continue;
  part.gone=hidden; // Each moving range has its own visibility bit.
  if(hidden){
   const [x,z,w,d,h]=originalWalls[id],keep=({p})=>Math.abs(p[0]-x)>w*.5+.1||Math.abs(p[2]-z)>d*.5+.1||p[1]>h+.1;
   impactMarks=impactMarks.filter(keep);decals=decals.filter(keep);markDirty=true;
  }
 }
 rebuildShadows();
}
function propDebris(e){
 if(!$('combatVFX').checked||qualityLevel()===0||!e.pos)return;
 const mat=e.material,glass=mat==='glass',lamp=mat==='lamp',c=glass?[.61,.91,1]:lamp?[1,.81,.28]:mat==='cell'?[.86,.22,.06]:[.58,.36,.19];
 const size=e.size||[1,1,1],n=glass?24:lamp?10:14;
 for(let i=0;i<n;i++){
  const q=i*2.39996,v=1+Math.random()*3,r=(glass?.042:lamp?.028:.085)*(1+Math.random());
  const p=e.pos.map((x,j)=>x+size[j]*(Math.random()-.5)*.95);if(lamp)p[1]=2.4;
  debris.push({p,v:[Math.cos(q)*v,1+Math.random()*3,Math.sin(q)*v],life:lamp?.5:glass?1.55:2.45,r,a:q,glass,col:tint(c,.76+Math.random()*.46)});
 }
 if(debris.length>128)debris.splice(0,debris.length-128);
}
function drawDebris(a,dt){for(const b of debris){b.life-=dt;b.v[1]-=9*dt;for(let i=0;i<3;i++)b.p[i]+=b.v[i]*dt;if(!b.liquid&&b.p[1]<b.r*.5){b.p[1]=b.r*.5;b.v[1]=Math.abs(b.v[1])*.35;b.v[0]*=.65;b.v[2]*=.65;}b.a+=dt*3;if(b.glass){
 const [x,y,z]=b.p,dx=b.r*Math.sin(b.a),dz=b.r*Math.cos(b.a);
 for(const v of [[x-dx,y,z-dz],[x+dx,y,z+dz],[x+dz,y+b.r*Math.sin(b.a*3),z-dx]])vertex(a,v,b.col);
 }else box(a,...b.p,b.r*2,b.r*.65,b.r,b.col,b.a);}debris=debris.filter(b=>b.life>0);}

// SPECTACLE II: one optional full-screen pass, using the completed LDR scene.
// The copy is made before the canvas is presented; no feedback loop or readPixels.
function makePostFX(){
 const p=gl.createProgram();
 const vs=shader(gl.VERTEX_SHADER,`attribute vec2 aPos;varying mediump vec2 vUV;void main(){vUV=aPos*.5+.5;gl_Position=vec4(aPos,0.,1.);}`);
 const fs=shader(gl.FRAGMENT_SHADER,`precision mediump float;varying vec2 vUV;uniform sampler2D uScene;uniform vec2 uPixel;uniform vec3 uBlast;uniform float uBloom,uTone,uTime,uAspect,uEdge;
 // Four bilinear corner taps detect diagonal contrast. Preserve fine
 // lines and interiors. HUD text is composited after this pass.
 vec3 smoothEdges(vec2 uv,vec3 centre){
  vec2 halfPixel=uPixel*.5;
  vec3 a=texture2D(uScene,uv-halfPixel).rgb;
  vec3 b=texture2D(uScene,uv+vec2(halfPixel.x,-halfPixel.y)).rgb;
  vec3 c=texture2D(uScene,uv+vec2(-halfPixel.x,halfPixel.y)).rgb;
  vec3 d=texture2D(uScene,uv+halfPixel).rgb;
  const vec3 k=vec3(.299,.587,.114);
  vec2 slope=vec2(dot(b+d-a-c,k),dot(a+b-c-d,k));
  float edge=smoothstep(.024,.23,dot(slope,slope));
  float corner=min(abs(slope.x),abs(slope.y));
  return mix(centre,(a+b+c+d)*.25,edge*(.17+.66*smoothstep(.025,.26,corner)));
 }
 vec3 bright(vec3 c){float peak=max(c.r,max(c.g,c.b));return c*smoothstep(.72,.97,peak)*smoothstep(.28,.68,dot(c,vec3(.2126,.7152,.0722)));}
 void main(){
  vec2 uv=vUV;
  if(uBlast.z>0.){
   vec2 d=(uv-uBlast.xy)*vec2(uAspect,1.);
   float r=length(d),envelope=exp(-r*r*32.)*uBlast.z;
   uv+=vec2(sin(r*66.-uTime*15.),cos(r*55.-uTime*13.))*envelope*.030;
   uv=clamp(uv,vec2(.002),vec2(.998));
  }
  vec3 c=texture2D(uScene,uv).rgb;
  if(uEdge>.5)c=smoothEdges(uv,c);
 if(uBloom>.5){vec2 s=uPixel*max(3.,.007/uPixel.y);vec3 b=bright(texture2D(uScene,uv+vec2(s.x,0.)).rgb)+bright(texture2D(uScene,uv-vec2(s.x,0.)).rgb)+bright(texture2D(uScene,uv+vec2(0.,s.y)).rgb)+bright(texture2D(uScene,uv-vec2(0.,s.y)).rgb);b+=(bright(texture2D(uScene,uv+s).rgb)+bright(texture2D(uScene,uv-s).rgb)+bright(texture2D(uScene,uv+vec2(s.x,-s.y)).rgb)+bright(texture2D(uScene,uv+vec2(-s.x,s.y)).rgb))*.65;c+=b*.085;}
 if(uTone>.5){c=clamp(c,0.,1.);c=mix(c,c*c*(3.-2.*c),.65);float l=dot(c,vec3(.2126,.7152,.0722));c=mix(vec3(l),c,1.06);}
 gl_FragColor=vec4(clamp(c,0.,1.),1.);}`);
 gl.attachShader(p,vs);gl.attachShader(p,fs);gl.linkProgram(p);gl.deleteShader(vs);gl.deleteShader(fs);if(!gl.getProgramParameter(p,gl.LINK_STATUS)){const err=gl.getProgramInfoLog(p);gl.deleteProgram(p);throw Error(err);}
 const b=gl.createBuffer(),tex=gl.createTexture(),u={};for(const name of ['uScene','uPixel','uBlast','uBloom','uTone','uTime','uAspect','uEdge'])u[name]=gl.getUniformLocation(p,name);
 gl.bindBuffer(gl.ARRAY_BUFFER,b);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),gl.STATIC_DRAW);gl.bindTexture(gl.TEXTURE_2D,tex);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);return {p,b,tex,u,pos:gl.getAttribLocation(p,'aPos'),w:0,h:0};
}
function projectHeat(enabled){
 let best=[.5,.5,0];if(!enabled)return best;
 const horizontal=G.direction(cam.yaw,0),f=G.direction(cam.yaw,cam.pitch),right=[horizontal[2],0,-horizontal[0]],up=[-horizontal[0]*Math.sin(cam.pitch),Math.cos(cam.pitch),-horizontal[2]*Math.sin(cam.pitch)],aspect=canvas.width/canvas.height,scale=focal()+zoom*(me?.weapon==='marksman'?1.3:2.5);
 for(const e of explosionFX){const r=[e.p[0]-cam.x,e.p[1]-(cam.eye??EYE),e.p[2]-cam.z],dot=a=>a[0]*r[0]+a[1]*r[1]+a[2]*r[2],z=dot(f);if(z<.15)continue;const x=.5+.5*dot(right)*scale/(z*aspect),y=.5+.5*dot(up)*scale/z;if(x<-.2||x>1.2||y<-.2||y>1.2)continue;const strength=clamp((e.life/.72)*Math.max(0,1-Math.hypot(...r)/22),0,1);if(strength>best[2])best=[x,y,strength];}
 return best;
}
function setPostStatus(message){
 if(postStatus===message)return;
 postStatus=message;let el=$('postStatus');if(!el){el=document.createElement('small');el.id='postStatus';el.className='muted';el.setAttribute('role','status');$('fullscreen').before(el);}el.textContent=message;
}
function checkPostError(stage){
 const error=gl.getError();if(error!==gl.NO_ERROR)throw Error(stage+' (WebGL '+error+')');
}
function releasePostFX(){
 if(!postFX)return;
 if(postFX.target){
  gl.bindFramebuffer(gl.FRAMEBUFFER,null);
  gl.deleteFramebuffer(postFX.target);gl.deleteRenderbuffer(postFX.depth)
 }
 gl.deleteTexture(postFX.tex);gl.deleteBuffer(postFX.b);gl.deleteProgram(postFX.p);postFX=null;
}
// With a single-sample context the world can render straight into the
// postprocess input. Keep the browser-resolved copy path for native MSAA.
let directUnavailable=false,sceneTarget=false;
function useEdgeFilter(){
 if(typeof activeAA==='undefined'||activeAA!=='smooth')return false;
 // Auto resolution gets the compute budget first. Manual lissage stays on.
 return $('antiAlias').value==='smooth'||(qualityLevel()>0&&($('quality').value!=='adaptive'||scaler.scale>.92))
}
function beginSceneTarget(){
 if(sceneTarget){gl.bindFramebuffer(gl.FRAMEBUFFER,null);sceneTarget=false}
 if(postFailed||directUnavailable||activeAA==='msaa'||gl.isContextLost())return;
 if(!useEdgeFilter()&&!$('postTone').checked&&!$('postBloom').checked)return;
 const w=canvas.width,h=canvas.height;
 if(!postMaxTexture)postMaxTexture=Math.min(gl.getParameter(gl.MAX_TEXTURE_SIZE),gl.getParameter(gl.MAX_RENDERBUFFER_SIZE));
 if(w<1||h<1||w>postMaxTexture||h>postMaxTexture)return;
 try{
  gl.activeTexture(gl.TEXTURE0);
  const fx=postFX||(postFX=makePostFX());
  if(!fx.target){
   fx.target=gl.createFramebuffer();fx.depth=gl.createRenderbuffer();
   if(!fx.target||!fx.depth)throw Error('allocation');
   fx.w=fx.h=0
  }
  gl.bindFramebuffer(gl.FRAMEBUFFER,fx.target);
  if(fx.w!==w||fx.h!==h){
   gl.bindTexture(gl.TEXTURE_2D,fx.tex);
   gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,w,h,0,gl.RGBA,gl.UNSIGNED_BYTE,null);
   gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,fx.tex,0);
   gl.bindTexture(gl.TEXTURE_2D,null);
   gl.bindRenderbuffer(gl.RENDERBUFFER,fx.depth);
   gl.renderbufferStorage(gl.RENDERBUFFER,gl.DEPTH_STENCIL,w,h);
   gl.framebufferRenderbuffer(gl.FRAMEBUFFER,gl.DEPTH_STENCIL_ATTACHMENT,gl.RENDERBUFFER,fx.depth);
   gl.bindRenderbuffer(gl.RENDERBUFFER,null);
   if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)throw Error('framebuffer');
   checkPostError('Cible GPU');fx.w=w;fx.h=h;fx.check=true
  }
  sceneTarget=true
 }catch(e){
  gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.bindRenderbuffer(gl.RENDERBUFFER,null);
  gl.bindTexture(gl.TEXTURE_2D,null);releasePostFX();directUnavailable=true;
  logDiag('Direct target unavailable: '+e.message)
 }
}
function drawPostFX(t){
 if(!gl||!program||gl.isContextLost())return;
 const edge=useEdgeFilter(),direct=sceneTarget;
 if(direct){gl.bindFramebuffer(gl.FRAMEBUFFER,null);sceneTarget=false}
 const bloom=$('postBloom').checked,tone=$('postTone').checked,heat=$('postHeat').checked;
 if(!edge&&!bloom&&!tone&&!heat){setPostStatus('Effets GPU désactivés.');return;}
 if(postFailed)return;
 const blast=projectHeat(heat);
 if(!edge&&!bloom&&!tone&&blast[2]===0){setPostStatus('Chaleur : en attente d’une explosion visible.');return;}
 const w=canvas.width,h=canvas.height;
 if(!postMaxTexture)postMaxTexture=gl.getParameter(gl.MAX_TEXTURE_SIZE);
 if(w>postMaxTexture||h>postMaxTexture){setPostStatus('Résolution trop élevée pour les effets GPU.');return;}
 try{
 // The default framebuffer is opaque (alpha:false). WebGL1 requires a
 // compatible copy format: RGB, not RGBA, when the source has no alpha.
 // Drain pre-existing world-pass errors once rather than blaming the copy.
 const validate=!postFX||postFX.check||postFX.w!==w||postFX.h!==h;
 if(validate)for(let i=0;i<8&&gl.getError()!==gl.NO_ERROR;i++){}
 gl.activeTexture(gl.TEXTURE0);const fx=postFX||(postFX=makePostFX());gl.bindTexture(gl.TEXTURE_2D,fx.tex);
 if(!direct){
 if(fx.w!==w||fx.h!==h){
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGB,w,h,0,gl.RGB,gl.UNSIGNED_BYTE,null);
  checkPostError('Allocation de la texture');fx.w=w;fx.h=h;
 }
 gl.copyTexSubImage2D(gl.TEXTURE_2D,0,0,0,0,0,w,h);
 if(validate)checkPostError('Copie de la scène');
 }
 gl.disable(gl.DEPTH_TEST);gl.useProgram(fx.p);gl.bindBuffer(gl.ARRAY_BUFFER,fx.b);
 // Fullscreen shaders use only one attribute. Restore world attributes on
 // the next drawArray call instead of leaving a stale enabled color array.
 for(const pos of [loc.aPos,loc.aColor])if(pos!==fx.pos&&pos>=0)gl.disableVertexAttribArray(pos);
 gl.enableVertexAttribArray(fx.pos);gl.vertexAttribPointer(fx.pos,2,gl.FLOAT,false,0,0);
 gl.uniform1f(fx.u.uEdge,Number(edge));gl.uniform1i(fx.u.uScene,0);gl.uniform2f(fx.u.uPixel,1/w,1/h);gl.uniform3fv(fx.u.uBlast,blast);gl.uniform1f(fx.u.uBloom,Number(bloom));gl.uniform1f(fx.u.uTone,Number(tone));gl.uniform1f(fx.u.uTime,t%1000);gl.uniform1f(fx.u.uAspect,w/h);gl.drawArrays(gl.TRIANGLES,0,3);
 if(validate){checkPostError('Rendu des effets GPU');fx.check=false}
 setPostStatus('Actifs : '+[edge?'lissage':null,bloom?'bloom':null,heat?'chaleur':null,tone?'contraste':null].filter(Boolean).join(' · '));
 }catch(e){postFailed=true;releasePostFX();setPostStatus('Effets GPU indisponibles : '+e.message+' · Change une option pour réessayer.');logDiag('POST FX DISABLED: '+e.message);console.warn(e);}
 finally{gl.bindTexture(gl.TEXTURE_2D,null);gl.useProgram(program);gl.enable(gl.DEPTH_TEST);}
}

// IMMERSION: deterministic camera-local ambient geometry; no timers or particle accumulation.
function drawAmbient(a,t){
 if(qualityLevel()===0||!$('ambientWeather').checked||!joined)return;
 const type=MAP.name==='harbor'?'rain':MAP.name==='desert'?'dust':MAP.name==='highlands'?'snow':'pollen';
 const count=qualityLevel()>1?48:24, span=18;
 for(let i=0;i<count;i++){
  const seed=(i*0.61803398875)%1,seed2=(i*0.754877666)%1;
  const wrap=v=>((v%span)+span)%span;
  const x=cam.x+wrap(seed*span+t*(type==='dust'?1.4:.42)-cam.x)-span/2;
  const z=cam.z+wrap(seed2*span+t*.18-cam.z)-span/2;
  const y=((i*.731-t*(type==='rain'?1.8:type==='snow'?.16:.055))%1+1)%1*7;
  if(x<.3||z<.3||x>MAP.w-.3||z>MAP.h-.3||Math.hypot(x-cam.x,z-cam.z)<1.5)continue;
  if(G.nearby(x,z,.1,w=>y<w[4]&&y>=G.underside(w)&&Math.abs(x-w[0])<w[2]/2&&Math.abs(z-w[1])<w[3]/2))continue;
  if(type==='rain')limb(a,[x,y,z],[x-.035,y+.32,z-.025],.009,[.58,.69,.76]);
  else {const r=type==='snow'?.035:type==='dust'?.025:.019;box(a,x,y,z,r,r,r,type==='snow'?[.89,.93,.95]:type==='dust'?[.73,.63,.46]:[.81,.78,.48]);}
 }
}

// Night Shift
const zItems={
 pair:['Akimbo','Deuxième pistolet',[.99,.7,.31]],blade:['Lame renforcée','Mêlée améliorée',[.75,.8,.85]],
 grid:['Générateur','Rétablir le courant',[1,.81,.22]],forge:['Atelier','Trois niveaux',[.9,.45,.21]],
 health:['Endurance','175 PV',[1,.21,.37]],power:['Surcharge','Dégâts ×1,38',[1,.53,.08]],
 rescue:['Réanimation','Auto-réanimation ×1',[.82,.38,1]],regen:['Régénération','Soin accéléré',[.55,1,.21]],
 box:['Caisse','Arme aléatoire',[1,.84,.21]]
};
function tier38(){return state.horde.tiers?.[zSelected()]||0}
function price38(s){return s.Cost+(s.ID==='forge'?1500*tier38():0)}
function zName(id){if(id==='warden')return 'Fulgure ⚡';if(id==='forge')return 'Atelier '+tier38()+'/3';return zItems[id]?.[0]||WEAPONS[id]?.name||id}
function zSelected(){return me.weapon==='knife'?state.you.primary||state.you.secondary:me.weapon}
function zOwned(id){const z=state.horde;return id==='forge'?tier38()>=3:id==='blade'?z.blade:id==='pair'?z.dual[zSelected()]:z.perks[id]}
function zOffline(id){return ['health','regen','rescue','power','forge'].includes(id)&&!state.horde.wave.Power}
if(zombieMode){
 $('again38').onclick=()=>send({type:'rematch'});
 document.body.classList.add('night-shift');
 $('money').previousElementSibling.lastChild.textContent='POINTS';
 document.querySelector('#hostPanel p').textContent='Redémarrer ramène tous les joueurs à la première vague et efface les scores.';
 for(const el of document.querySelectorAll('.keygrid span')){
  const key=el.querySelector('kbd')?.textContent;
  if(key==='E')el.lastChild.textContent=' Achat · Maintenir 3 s pour relever';
  if(key==='G / H'){el.firstElementChild.textContent='TAB';el.lastChild.textContent=' Bornes et scores';}
 }
 document.querySelector('.team.t small').textContent='EN VIE';
 document.querySelector('.team.ct small').textContent='HORDE';
 for(const el of document.querySelectorAll('#teamChoice,label[for=teamChoice],#applyBots,#hostBots,#hostDifficulty'))(el.closest('label')||el).style.display='none';
 $('armor').parentElement.style.display='none';
}
function perkBadges(ids){
 const host=$('zPerks'),stamp=ids.join('|');
 if(host.dataset.key===stamp)return;
 host.dataset.key=stamp;host.replaceChildren();
 const paths={health:'M9 3h6v6h6v6h-6v6H9v-6H3V9h6Z',power:'M14 2 4 14h7l-1 8 10-13h-7Z',rescue:'M4 12h5l3-7 3 14 2-7h4M4 7v10',regen:'M5 9a8 8 0 1 1 0 7M5 4v6h6',blade:'M4 20 18 6l2-2-1 5-9 9-3-3M5 13l6 6',forge:'M3 9l5-5h8l5 5-9 12ZM4 9h16L12 20 9 9l3-5 3 5-3 11',pair:'M5 5v14h4V5ZM15 5v14h4V5Z'};
 for(const id of ids){
  if(!paths[id])continue;
  const badge=document.createElement('span');badge.style.setProperty('--perk','rgb('+zItems[id][2].map(x=>Math.round(x*255)).join(',')+')');
  badge.innerHTML='<svg viewBox="0 0 24 24"><path d="'+paths[id]+'"/></svg>';
  badge.append(document.createTextNode(zName(id)));host.append(badge)
 }
}
function zombieHUD(){
 const s=state,u=s.you,z=s.horde,w=z.wave,now=performance.now()/1000-offset,sec=Math.ceil(w.Break-now),shop=w.Shops[z.near];
 text('ts',s.players.filter(p=>!p.bot&&p.alive).length);text('cts',z.left);
 text('timer','VAGUE '+s.round);text('phase',!w.Started?'EN ATTENTE':sec>0?'DÉPART DANS '+sec+' S':'SURVIE');text('roundinfo','TAB · Bornes et scores');text('money',u.money);
 text('ta','sur '+s.players.filter(p=>!p.bot).length);text('cta','à éliminer');

 $('hp').parentElement.style.setProperty('--level',me.hp/z.maxHP*100+'%');
 text('zNumber',String(s.round).padStart(2,'0'));
 text('zAct',!w.Started?'EN ATTENTE':sec>0?'ENTRACTE':'VAGUE');
 text('zStatus',!w.Started?'TAB · Plan des bornes':sec>0?sec+' s · '+(!w.Power?'Générateur 9':'TAB · Bornes'):z.left+' restant'+(z.left===1?'':'s'));
 update38(s,z,w,sec);
 const team=s.players.filter(p=>!p.bot&&p.id!==myId).sort((a,b)=>Number(b.down>now)-Number(a.down>now));
 text('zParty',team.slice(0,4).map(p=>p.name+'   '+(p.alive?p.hp+' PV':p.down>now?'✚ '+Math.ceil(p.down-now)+' s':'—')).join('\n')+(team.length>4?'\n+'+(team.length-4)+' · TAB':''));
 const perks=Object.keys(z.perks||{}).filter(k=>z.perks[k]);
 if(z.blade)perks.push('blade');
 if(z.forged?.[zSelected()])perks.push('forge');
 if(z.dual?.[zSelected()])perks.push('pair');
 text('utilityHUD',me.alive?'[3] HE '+(u.utility?.frag||0)+'   [4] FUMÉE '+(u.utility?.smoke||0)+'   [5] FLASH '+(u.utility?.flash||0):'');
 perkBadges(perks);
 $('center').classList.remove('short-points');
 let title='',hint='';
 if(!me.alive){title=z.waiting?'EN RENFORT':z.down>now?'À TERRE · '+Math.ceil(z.down-now)+' s':'SPECTATEUR';const watching=s.players.find(p=>p.id===viewId&&p.alive&&!p.bot);
 hint=(z.down>now?'Un ami peut te relever avec [E]':'Retour à la prochaine vague')+(watching?' · '+watching.name+' [clic]':'');}
 else if(z.revive)hint='Maintiens [E] pour relever '+z.revive;
 else if(z.gate>=0){
  const gate=originalWalls[z.gate];
  const label=MAP.name!=='opera'||!gate?'Sas':gate[1]<12?'Coulisses':gate[1]===38.5?(me.z>38.5?'Grande salle':'Foyer'):me.x<10.5||me.x>45.5?(gate[1]>38?'Foyer':'Parterre'):gate[0]<28?'Costumes':'Atelier';
  hint=(u.money>=z.gateCost?'[E] Ouvrir · ':'')+label+' · '+z.gateCost+' pts';
 }
 else if(shop?.ID==='box'&&w.Reel){
  const b=w.Reel;hint=b.Owner!==myId?'Caisse occupée':s.time<b.Ready?'Tirage en cours…':'[E] Prendre '+zName(b.Item)+'  ·  '+Math.ceil(b.Until-s.time)+' s';
 }
 else if(shop?.ID==='grid')hint=w.Power?'Courant rétabli':'[E] Rétablir le courant';
 else if(shop&&zOffline(shop.ID))hint=zName(shop.ID)+' · Hors tension · Générateur 9';
 else if(shop?.ID==='pair'&&!['pistol','swift','legacy','warden'].includes(zSelected()))hint='Équipe un pistolet pour acheter le second';
 else if(shop){
  const id=shop.ID,ammo=id===u.primary||id===u.secondary,cost=ammo?250:price38(shop),missing=cost-u.money;
  const owned=zOwned(id);
  const label=zName(id)+(ammo?' · Munitions':zItems[id]?' · '+zItems[id][1]:'');
  hint=(z.near+1)+' · '+label+'   /   '+(owned?'✓ Acquis':missing>0?cost+' pts · Il manque '+missing+' pts':'[E] Acheter · '+cost+' pts');
  $('center').classList.toggle('short-points',!owned&&missing>0);
 }
 if(me.alive&&!hint&&z.arc>=0){
 const a=w.Arcs[z.arc];hint=a.Until>s.time?'Piège électrique · '+Math.ceil(a.Until-s.time)+' s':a.Ready>s.time?'Recharge du piège · '+Math.ceil(a.Ready-s.time)+' s':w.Break>0?'Piège électrique · Disponible en vague':'[E] Piège électrique · 650 pts / 12 s';
 }
 if(me.alive&&!hint&&z.board>=0)hint='Maintiens [E] · Reconstruire  '+w.Boards[z.board].Planks+'/3';
 if(sec>0&&me.alive&&sec<=3)title='VAGUE '+s.round+'  /  '+sec;
 text('banner',title);text('hint',hint);show('progress',me.alive&&z.progress>0);$('progress').firstElementChild.style.width=z.progress/3*100+'%';show('cross',me.alive&&s.phase==='live'&&zoom<.65);
}
function drawShopSigns(c,k){
 for(const [x,z,w,h,top,m] of MAP.walls)if(m==='gate'&&(MAP.name!=='opera'||top>radarFloor*3.6)){c.fillStyle='#ffad4f';c.fillRect((x-w/2)*k,(z-h/2)*k,w*k,h*k)}

 c.save();c.font='bold 10px sans-serif';c.textAlign='center';c.textBaseline='middle';
 state.horde.wave.Shops.forEach((s,i)=>{
  c.globalAlpha=MAP.name==='opera'&&operaLevel(s.Y)!==radarFloor?.44:1;const x=s.X*k,y=s.Z*k,rgb=zItems[s.ID]?.[2]||[.24,.93,1];
  c.fillStyle='rgb('+rgb.map(v=>Math.round(v*255)).join(',')+')';c.beginPath();c.arc(x,y,6,0,7);c.fill();c.fillStyle='#100e25';c.fillText(i+1,x,y+.5);
 });
 c.restore();
}
function hordeRadar(c,k){
 const drop=state.horde.wave.Drop;
 if(drop){c.fillStyle='#fff394';c.fillRect(drop.X*k-4,drop.Z*k-4,8,8)}
 c.save();
 c.globalAlpha=1;for(const p of state.players){if(p.bot&&p.alive){c.fillStyle=MAP.name==='opera'&&operaLevel(p.y)!==radarFloor?'#904855':'#ff455b';c.beginPath();c.arc(p.x*k,p.z*k,2.6,0,7);c.fill()}else if(!p.bot&&!p.alive&&p.down>state.time){c.fillStyle='white';c.font='bold 17px sans-serif';c.fillText('+',p.x*k,p.z*k)}}
 c.restore();
}
function drawOutlets(a){
 draw38(a);
 const d=state.horde.wave.Drop;
 if(d){
  const t=performance.now()/1000,y=d.Y+.67+Math.sin(t*3)*.09;
  box(a,d.X,y,d.Z,.43,.31,.43,[.17,.24,.18],t);
  for(const h of [-.13,.13])box(a,d.X,y+h,d.Z,.46,.045,.46,[-2,0,0],t);
 }
 const wave=state.horde.wave;
 if(!stationCache||stationCache.power!==wave.Power||stationCache.moves!==wave.Moves){
  if(stationCache)gl.deleteBuffer(stationCache.mesh.buffer);
  stationCache=buildStations(wave.Power);stationCache.moves=wave.Moves
 }
 const {mesh,mounted}=stationCache;
 drawArray(mesh.buffer,mesh.count);
 for(const item of mounted)if(inFrame(item.X,item.Y+1.33,item.Z,1.6,1.2,1.6))worldGuns.push(item)
}
function buildStations(power){
 const a=[],mounted=[];
 for(const s of state.horde.wave.Shops){
  const {X,Z,NX,NZ,ID,Y=0}=s,angle=Math.atan2(NX,NZ),col=zItems[ID]?.[2]||[.24,.93,1];
  const block=(u,y,v,w,h,d,c)=>box(a,X+NX*v+NZ*u,y+Y,Z+NZ*v-NX*u,w,h,d,c,angle);
  // The back of the housing seats against the wall (0.14 m in the
  // theatre and 0.10 m in Relay). Keep the weapon face at its old position.
  const recess=MAP.name==='opera'?.14:.10;
  block(0,1.27,(.06-recess)*.5,1.58,1.06,recess+.06,[.08,.09,.15]);
  for(const i of [-1,1])block(0,1.27+i*.48,.075,1.58,.07,.05,col);
  if(ID==='grid'||ID==='forge'){block(0,1.25,.18,.84,.69,.23,[.21,.25,.27]);for(let j=-1;j<=1;j++)block(j*.22,1.3,.32,.11,.4,.1,state.horde.wave.Power?[.31,1,.58]:[1,.23,.06])}else if(!zItems[ID])mounted.push({X,Z,Y,id:ID,xf:(x,y,z)=>[X+NX*(.22+x)+NZ*z*1.12,Y+1.33+y*1.12,Z+NZ*(.22+x)-NX*z*1.12]});
  else if(ID==='box'){block(0,1.26,.16,.86,.53,.26,col);block(0,1.32,.30,.87,.06,.03,[.19,.13,.27]);block(0,1.27,.33,.13,.16,.05,[1,1,.85])}
  else {block(0,1.27,.13,.22,.68,.16,col);block(0,1.27,.13,.67,.22,.16,col)}
 }
 return {mesh:staticMesh(a),mounted,power}
}
function ghoulMesh(a,p,t){
 const wave=Math.sin(p.gait||0),c=Math.cos(p.yaw),s=Math.sin(p.yaw);
 p.infected=true;
 if(p.alive&&['Traqueur','Instable'].includes(p.name)){
 const col=p.name==='Traqueur'?[1,.14,.04]:[.57,1,.05];
 for(const k of [-1,1]){
 box(a,p.x+.16*s+k*.085*c,p.y+1.59,p.z+.16*c-k*.085*s,.1,.065,.1,col,p.yaw);
 box(a,p.x+k*.25*c,p.y+1.26,p.z-k*.25*s,.17,.16,.25,col,p.yaw);
 }
 }
 const grip=k=>[p.x+k*.28*c+.54*s,p.y+1.13+k*wave*.16,p.z-k*.28*s+.54*c];
 if(p.alive)SceneBatches.footprint(p);
 Characters.draw(a,p,t,{left:grip(-1),right:grip(1)},p.name==='Blindé',$('blood').checked,$('gore').checked);
}

// Use the same camera basis as the world pass. No tags through cover or smoke.
const nameTags=new Map();
let tagFrame=0;
function drawPlayerTags(){
 tagFrame++;
 const now=performance.now()/1000-offset;
 const enabled=mode==='game'&&me&&state&&!board&&!deathcam&&!(me.alive&&state.you.flashUntil>now);
 const eye=[cam.x,cam.eye??EYE,cam.z],f=G.direction(cam.yaw,cam.pitch),r=[Math.cos(cam.yaw),0,-Math.sin(cam.yaw)],up=[-r[2]*Math.sin(cam.pitch),Math.cos(cam.pitch),-r[0]*Math.sin(cam.pitch)];
 const scale=focal()+zoom*(me?.weapon==='marksman'?1.3:2.5);
 for(const [id,tag] of nameTags){
  if(!poses.has(id)){tag.remove();nameTags.delete(id)}else if(!enabled&&!tag.hidden)tag.hidden=true;
 }
 if(!enabled)return;
 for(const p of poses.values()){
  if(p.id===myId||(!me.alive&&p.id===viewId)||(zombieMode&&p.bot))continue;
  const ally=!solo&&p.team===me.team,down=ally&&p.down>now&&!p.alive;
  if(!p.alive&&!down)continue;
  const x=p.x-eye[0],y=p.y+(down?.45:1.62-.54*(p.stance||0))-eye[1],z=p.z-eye[2];
  const dot=v=>x*v[0]+y*v[1]+z*v[2],depth=dot(f);
  if(depth<.45||depth>(ally?68:36))continue;
  const lift=down?.28:.54,tagDepth=depth+lift*f[1];
  if(tagDepth<.3)continue;
  const u=.5+.5*scale*dot(r)*canvas.height/(tagDepth*canvas.width),v=.5-.5*scale*(dot(up)+lift*up[1])/tagDepth;
  if(u<.02||u>.98||v<-.25||v>.99)continue;
  const d=Math.hypot(x,y,z),dir=[x/d,y/d,z/d];
  if(G.wallRay(eye,dir,d)<d-.04)continue;
  if((state.utility||[]).some(s=>{
   if(s.kind!=='smoke'||s.until<=now)return false;
   const dx=s.pos[0]-eye[0],dy=s.pos[1]+1.15-eye[1],dz=s.pos[2]-eye[2];
   const t=clamp(dx*dir[0]+dy*dir[1]+dz*dir[2],0,d);
   return Math.hypot(dx-t*dir[0],dy-t*dir[1],dz-t*dir[2])<2.7;
  }))continue;
  let tag=nameTags.get(p.id);
  if(!tag){tag=document.createElement('div');tag.className='player-name';$('hud').append(tag);nameTags.set(p.id,tag)}
  tag.lastFrame=tagFrame;if(tag.hidden)tag.hidden=false;
  const side=down?'down':ally?'ally':'enemy';
  if(tag.dataset.side!==side)tag.dataset.side=side;
  const label=(down?'✚ ':ally?'◆ ':'▼ ')+p.name+(down?' · '+Math.ceil(p.down-now)+' s':'');
  if(tag.textContent!==label)tag.textContent=label;
  tag.style.left=u*100+'%';tag.style.top=Math.max(.065,v)*100+'%';
 }
 for(const tag of nameTags.values())if(tag.lastFrame!==tagFrame&&!tag.hidden)tag.hidden=true;
}

// Relay has a closed industrial shell. Gate geometry can be removed per lobby.
function buildRelay(a,parts){
 parts?.clear();
 const b=(x,y,z,w,h,d,c)=>box(a,x,y,z,w,h,d,c);
 const steel=[.21,.25,.27],concrete=[.51,.52,.49],iron=[.092,.107,.115],rust=[.48,.25,.15],red=[1,.17,.045],light=[-2,0,0],paint=[.88,.59,.17];
 b(17,-.1,14,34,.2,28,[.365,.392,.397]);b(17,5.1,14,34,.2,28,steel);
 for(let x=1;x<34;x+=2)flat(a,x,14,.025,28,steel,.005);
 for(let z=1;z<28;z+=2)flat(a,17,z,34,.025,steel,.006);
 for(let z=3.5;z<28;z+=7){
  b(17,4.76,z,34,.34,.23,iron);
  for(let x=4;x<34;x+=8){
   b(x,4.49,z,2.52,.21,.64,steel);
   for(let i of [-1,1])b(x,4.35,z+i*.135,2.26,.077,.083,light);
  }
 }
 for(const x of [2.1,12.9,16.3,30.5]){
  for(let i=0;i<3;i++)b(x+i*.27,4.18,14,.21,.23,27,i===0?rust:steel);
  for(let z=2;z<28;z+=4)b(x+.27,4.04,z,.94,.10,.11,iron);
 }
 for(const [idx,[x,z,w,d,h,m]] of MAP.walls.entries()){
  if(m==='rim')continue;
  const axis=w>d,face=(u,y,v,l,H,D,c)=>axis?b(x+u,y,z+v,l,H,D,c):b(x+v,y,z+u,D,H,l,c);
  const span=Math.max(w,d),depth=Math.min(w,d);
  if(m==='gate'){
   face(0,4.05,0,3,1.9,1.04,steel);
   for(const side of [-1,1]){
    face(0,3.5,side*.552,1.05,.17,.07,red);
    face(side*1.51,1.55,0,.17,3.1,1.2,iron);
    for(let j=0;j<10;j++)face(side*1.51,.18+j*.31,0,.18,.14,1.22,paint);
   }
   const start=a.length;
   face(0,1.55,0,3,3.1,.94,[.34,.37,.38]);
   for(let j=0;j<14;j++)face(0,.09+j*.22,0,3,.05,1.01,steel);
   face(0,1.43,0,3,.22,1.03,rust);
   if(parts){parts.set(idx,{offset:start*4,length:a.length-start,gone:false})}
   continue;
  }
  if(m==='concrete'||m==='pillar'){
   b(x,h/2,z,w,h,d,concrete);
   b(x,.6,z,w+.022,1.2,d+.022,[.19,.31,.32]);
   b(x,1.25,z,w+.034,.085,d+.034,paint);
   b(x,.1,z,w+.042,.2,d+.042,iron);
   for(let j=2;j<span;j+=2)face(j-span/2,2.94,0,.028,3.21,depth+.012,steel);
   if(m==='pillar')b(x,4.12,z,w+.2,.4,d+.2,steel);
  }else{
   b(x,h/2,z,w,h,d,steel);
   b(x,h-.06,z,w+.04,.12,d+.04,m==='desk'?concrete:iron);
   for(const side of [-1,1]){
    const v=side*(depth/2+.025);
    for(let k=0;k<Math.floor(span);k++){
     const u=k+.5-span/2;
     face(u,h*.5,v,.9,h*.86,.04,iron);
     if(m==='desk'){face(u,.6,v*1.05,.83,.72,.05,[.36,.42,.41]);continue}
     for(let j=0;j<8;j++)face(u,.38+j*.245,v*1.045,.78,.155,.045,m==='turbine'?rust:steel);
     face(u+.25,h-.45,v*1.08,.13,.06,.04,red);
    }
   }
  }
 }
 for(const [x,z] of [[2,2],[12,2],[2,11],[13,11],[17,2],[32,11],[17,11],[2,16],[12,26],[2,26],[16,25],[31,16],[32,26]]){
  flat(a,x,z,1.55,1.55,iron,.014);
  for(let i=-3;i<=3;i++)flat(a,x+i*.19,z,.062,1.44,[.38,.36,.31],.019);
  for(let i of [-1,1])flat(a,x,z+i*.77,1.6,.054,red,.021);
 }
 for(const x of [5.4,7.6,26.4,28.6])flat(a,x,13.5,.084,7,paint,.014);
 for(const z of [6.4,8.6,19.4,21.6])flat(a,14.5,z,6,.084,paint,.014);
}

// Orphée. Build the house once. All playable decks, doors, stairs, balustrades,
// seats and the apron come from the same solids used by the server.
function buildOpera(a,parts){
 parts?.clear();
 const b=(x,y,z,w,h,d,c,r=0)=>box(a,x,y,z,w,h,d,c,r);
 const gold=[.94,.655,.285],bronze=[.58,.325,.14],oak=[.42,.215,.134],dark=[.072,.07,.107],
 wine=[.67,.06,.103],red=[.46,.029,.066],velvet=[.27,.018,.059],plum=[.187,.058,.103],
 lamp=[-2,0,0],ice=[-5,.42,.92],cream=[.904,.761,.524],teal=[.085,.276,.29],pewter=[.32,.393,.426];
 const sides=[-1,1],pi=Math.PI;
 const disc=(x,y,z,r,c,vertical=false,N=36)=>{
  const p=t=>vertical?[x+r*Math.cos(t),y+r*Math.sin(t),z]:[x+r*Math.cos(t),y,z+r*Math.sin(t)];
  const mid=[x,y,z];for(let j=0;j<N;j++){vertex(a,mid,c);vertex(a,p(2*pi*j/N),c);vertex(a,p(2*pi*(j+1)/N),c)}
 };
 function ring(x,y,z,r,w,c,vertical=false,N=40){
  const p=(t,R)=>vertical?[x+R*Math.cos(t),y+R*Math.sin(t),z]:[x+R*Math.cos(t),y,z+R*Math.sin(t)];
  for(let j=0;j<N;j++){let t=2*pi*j/N,u=2*pi*(j+1)/N;quad(a,p(t,r),p(u,r),p(u,r-w),p(t,r-w),c)}
 }
 function fan(x,y,z,w,h,col){
  for(let i=-4;i<=4;i++){
   let t=i*.28;
   const p=(s,r)=>[x+w*r*Math.sin(s),y+h*r*Math.cos(s),z];
   quad(a,p(t-.05,.13),p(t-.107,1),p(t+.107,1),p(t+.05,.13),i%2===0?col:bronze)
  }
 }
 // Thin, bevelled Deco lettering. Each segment is one flat quad.
 const alphabet={A:'0602204266 0343',B:'060040523344 034355464606',C:'501001051656',D:'06003051553606',E:'50000656 0343',F:'500006 0343',G:'505010020416565333',H:'0006 0353 5056',I:'2026',L:'000656',N:'06005650',O:'104051554616050110',P:'06004051524303',R:'06004051524303 2356',S:'50100102134455564606',T:'0050 2026',U:'000516465550',V:'002650',X:'0056 0650',Y:'002350 2326','É':'50000656 0343'};
 alphabet['È']=alphabet.E;alphabet.A='06203056 1444';alphabet.B='06004051524303 034354554606';
 function letters(text,x,y,z,k,c=lamp,sign=-1){
  const w=k*.42;
  for(let j=0;j<text.length;j++){
   const X=x+sign*(j-(text.length-1)/2)*k*7;
   const line=(i,h,u,v)=>{
    const x0=X+sign*(i-2.5)*k,y0=y+(3-h)*k,x1=X+sign*(u-2.5)*k,y1=y+(3-v)*k;
    const l=Math.hypot(x1-x0,y1-y0);if(l<.001)return;
    const dx=w*(y1-y0)/l,dy=w*(x0-x1)/l;
    quad(a,[x0+dx,y0+dy,z],[x1+dx,y1+dy,z],[x1-dx,y1-dy,z],[x0-dx,y0-dy,z],c)
   }
   if(text[j]==='É')line(2,-1,3.5,-2);if(text[j]==='È')line(1.5,-2,3,-1);
   for(const path of (alphabet[text[j]]||'').split(' '))for(let i=2;i<path.length;i+=2)line(+path[i-2],+path[i-1],+path[i],+path[i+1]);
  }
 }
 function runner(x,z,w,d,y=0){
  flat(a,x,z,w,d,red,y+.011);
  for(const s of sides){
   flat(a,x+s*(w/2-.17),z,.063,d,gold,y+.017);
   flat(a,x+s*(w/2-.29),z,.033,d,bronze,y+.017)
  }
 }
 // Entrance rotunda, stalls and service floors.
 b(28,13.12,28.5,56,.24,57,dark);
 for(const [x,z,w,d,m] of MAP.zones){
  b(x,-.08,z,w,.16,d,m==='hall'?[.30,.165,.13]:m==='marble'?[.39,.326,.29]:[.22,.245,.288]);
 }
 for(let i=0;i<16;i++)for(let j=0;j<9;j++)if((i+j)%2===0)flat(a,13+i*2,40+j*2,2,2,[.15,.143,.17],.005);
 for(let j=0;j<27;j++)flat(a,28,11+j,34,.035,dark,.007);
 runner(28,32,3.8,24);runner(28,52,4.5,8);
 for(const x of [18,38])runner(x,52.8,4,5.6);
 for(const x of [5.5,50.5])for(const i of sides)flat(a,x+3.23*i,30,.105,37,bronze,.014);
 for(const [i,[x,z,w,d,h,m,base=0]] of MAP.walls.entries()){
  if(m==='void'||m==='rim')continue;
  const axis=w>=d,l=Math.max(w,d),th=Math.min(w,d);
  const f=(u,y,v,L,H,D,c)=>axis?b(x+u,y,z+v,L,H,D,c):b(x+v,y,z+u,D,H,L,c);
  if(m==='gate'){
   // Only the actual door panels get erased on purchase.
   for(const k of sides)f(k*l/2,h/2,0,.17,h+.2,th+.14,bronze);
   const start=a.length;
   for(let y=0;y<h-1;y+=3.6){
    // The twin doors close above and below the permanent landing.
    const panel=Math.min(h-y,h>4?3.28:3.3),scale=panel/3.3;
    f(0,y+panel*.5,0,l,panel,th,dark);
    for(const k of sides){
     f(k*l*.25,y+1.62*scale,0,l*.482,3.18*scale,th+.055,oak);
     f(k*l*.25,y+1.65*scale,0,l*.414,2.82*scale,th+.07,bronze);
     f(k*l*.25,y+1.65*scale,0,l*.384,2.69*scale,th+.09,velvet);
     f(k*.19,y+1.5,0,.085,.58,th+.26,gold);
     for(let j=0;j<3;j++)f(k*(l*.25+(j-1)*.18),y+2.17,0,.068,j===1?.84:.54,th+.14,lamp)
    }
   }
   if(parts){parts.set(i,{offset:start*4,length:a.length-start,gone:false})}
  }else if(m==='crown'||m==='arch'){
   f(0,(base+h)/2,0,l,h-base,th,plum);
   f(0,base+.15,0,l+.22,.27,th+.18,bronze);
   f(0,base+.15,0,l+.26,.065,th+.24,gold);
   for(let j=-4;j<=4;j++)f(j*l/10,base+.47,0,.08,.08,th+.07,lamp)
  }else if(m==='breach'){
   f(0,.39,0,l,.78,th,oak);f(0,8.075,0,l,9.85,th,plum);
   const nx=axis?0:x<28?1:-1,nz=axis?z>40?-1:1:0;
   const slab=(u,y,v,L,H,D,c)=>b(x+nx*v+nz*u,y,z+nz*v-nx*u,nx?D:L,H,nx?L:D,c);
   // The stage-side windows share a corner with the scene shop.
   // Keep their returns inside the 2 m reveal on each side.
   const span=axis&&z===10.5?3.82:5.24;
   slab(0,-.08,-3,span,.16,6,[.19,.23,.31]);slab(0,2.4,-5.7,span,4.8,.15,[.085,.194,.33]);
   slab(0,4.8,-3,span,.16,5.5,dark);
   for(const k of sides){
    slab(k*(span/2-.075),2.4,-3,.15,4.8,5.6,teal);slab(k*1.13,1.96,.54,.14,2.53,.15,bronze);
    slab(k*1.47,2.78,-5.6,.47,1.14,.06,ice);
   }
   slab(0,.75,.53,2.54,.13,.36,gold);slab(0,3.21,.52,2.49,.15,.18,gold);
   slab(0,3.38,.5,.92,.09,.09,ice)
  }else if(m==='seats'||m==='boxseats'){
   flat(a,x,z+.09,w+.17,1.1,dark,base+.013);
   // Shared plinth seats the chair bases on the floor and hides the
   // underside of each seat. Keep the armrests inside the actual row.
   f(0,base+.083,0,w-.12,.166,.6,dark);
   for(let j=-3;j<=3;j++){
    f(j,base+.32,0,.69,.34,.57,dark);
    f(j,base+.55,-.06,.89,.17,.69,red);
    f(j,base+.75,.285,.91,.55,.21,wine);
    f(j,base+1.025,.285,.78,.055,.21,bronze);
    f(j+.45,base+.62,-.05,.078,.19,.55,oak)
   }
  }else if(m==='step'||m==='flight'){
   b(x,(base+h)/2,z,w,h-base,d,oak);
   flat(a,x,z,w-.21,d-.016,red,h+.008);
   for(const k of sides)flat(a,x+k*(w/2-.21),z,.07,d,gold,h+.015);
   if(d<.6){
    // Each stair has only one exposed riser. Trim and lamps are flat.
    const dir=m==='flight'||z<12.5||z>25&&z<34?-1:1,face=z+dir*(d/2+.004);
    const strip=(u,y,l,H,v,c)=>quad(a,[u-l,y-H,v],[u+l,y-H,v],[u+l,y+H,v],[u-l,y+H,v],c);
    strip(x,h-.047,w/2,.026,face,bronze);
    for(const k of sides)strip(x+k*(w/2-.26),h-.12,.076,.046,face+dir*.004,lamp)
   }
  }else if(m==='bridge'){
   // Slabs meet edge to edge. A fascia belongs only on an exposed
   // edge, never across an adjacent stair, doorway or deck.
   b(x,h-.16,z,w,.32,d,bronze);
   flat(a,x,z,w-.012,d-.012,h>6?teal:velvet,h+.006);
   for(const axisX of [false,true])for(const side of sides){
    const span=axisX?d:w,edge=axisX?x+side*w*.5:z+side*d*.5;
    const start=(axisX?z:x)-span*.5;
    const cuts=[];
    for(const [X,Z,W,D,H,M] of MAP.walls){
     if(M!=='theatre'&&!(Math.abs(H-h)<.001&&(M==='step'||M==='bridge'||M==='flight')))continue;
     const next=(axisX?X:Z)-side*(axisX?W:D)*.5;
     if(Math.abs(next-edge)>.001)continue;
     const mid=(axisX?Z:X)-start,r=(axisX?D:W)*.5;
     if(mid+r>0&&mid-r<span)cuts.push([Math.max(0,mid-r),Math.min(span,mid+r)])
    }
    const face=(t,y)=>axisX?[edge+side*.003,y,start+t]:[start+t,y,edge+side*.003];
    let last=0;
    cuts.push([span,span]);
    for(const [lo,hi] of cuts.sort((a,b)=>a[0]-b[0])){
     if(lo-last>.001){
      quad(a,face(last,h-.27),face(lo,h-.27),face(lo,h-.105),face(last,h-.105),plum);
      quad(a,face(last,h-.08),face(lo,h-.08),face(lo,h-.028),face(last,h-.028),gold)
     }
     last=Math.max(last,hi)
    }
   }
  }else if(m==='rail'){
   f(0,h-.4,0,l,.8,th,h>6?teal:red);
   for(const k of [.055,.72])f(0,h-k,0,l+.07,.092,th+.088,gold);
   for(let j=.57;j<l;j+=1.15){f(j-l/2,h-.4,0,.085,.43,th+.04,bronze);f(j-l/2,h-.39,0,.11,.105,th+.065,lamp)}
  }else if(m==='stage'){
   b(x,h*.5,z,w,h,d,oak);b(x,h-.1,z,w+.09,.12,d+.1,gold);
   for(let j=-17;j<=17;j++)flat(a,x+.5*j,z,.019,d,dark,h+.007);
   for(let j=-11;j<=11;j++){b(x+j*.735,1.0,z+d/2-.14,.33,.2,.25,dark);b(x+j*.735,1.095,z+d/2-.13,.26,.057,.18,lamp)}
  }else if(m==='drape'){
   b(x,h/2,z,w,h,d,velvet);
   for(let j=-2;j<=2;j++)b(x+j*.32,h/2,z,.24,h,d+.11,j%2?red:wine);
   b(x,1.45,z,w+.12,.2,d+.23,gold)
  }else if(m==='post'){
   b(x,h/2,z,w,h,d,plum);for(const y of [.25,.67,3.49,8.6,9.8])b(x,y,z,w+.17,.16,d+.17,bronze);
   for(const k of sides)b(x+k*.36,4.68,z,.042,7.9,1.06,gold)
  }else if(m==='ticket'||m==='desk'||m==='rack'||m==='booth'){
   b(x,(base+h)*.5,z,w,h-base,d,m==='ticket'?oak:dark);f(0,h-.06,0,l+.06,.12,th+.08,bronze);
   for(let j=.5;j<l;j++)f(j-l/2,base+(h-base)*.48,0,.84,(h-base)*.72,th+.055,m==='ticket'?red:m==='desk'?oak:teal);
   if(m==='ticket'){
    for(let j=-3;j<=3;j++)f(j,1.255,0,.21,.19,.24,j%2?lamp:dark);
    letters('BILLETS',28,.61,47.384,.092,cream)
   }
  }else{
   const foyer=z>38,service=x<10||x>46||z<10;
   b(x,h/2,z,w,h,d,service?[.135,.238,.29]:foyer?[.47,.323,.27]:plum);
   f(0,.67,0,l,1.34,th+.024,service?dark:oak);
   for(const y of [.16,1.32,3.56,7.15,10.7,12.69])f(0,y,0,l,.104,th+.08,service?pewter:bronze);
   for(let j=2;j<l-.6;j+=4){
    const u=j-l/2;
    f(u,2.41,0,1.72,1.78,th+.06,service?teal:velvet);
    f(u,2.48,0,.095,1.12,th+.11,service?ice:lamp);
    if(!service){
     f(u,6.98,0,.26,6.72,th+.12,oak);
     f(u,8.9,0,.088,2.63,th+.19,gold);
     f(u,9.24,0,.132,.92,th+.28,lamp)
    }
   }
  }
 }
 // Scenic flats: a layered sunrise, harp motif and scalloped crimson drapes.
 // The mural, pelmet and curtains share a head rail anchored to the
 // upstage wall. The former scenic flats floated in front of the masonry.
 b(28,8.1,11.10,19,9.02,.2,dark);
 b(28,12.70,11.37,21.2,.28,.74,oak);
 b(28,12.69,11.748,21.24,.105,.025,gold);
 disc(28,7.86,11.206,4.21,teal,true);ring(28,7.86,11.213,4.14,.10,bronze,true);
 for(let j=0;j<30;j++){
  const t=j*pi/15,p=(u,r)=>[28+r*Math.cos(u),7.86+r*Math.sin(u),11.221];
  quad(a,p(t-.025,1.34),p(t-.035,3.9),p(t+.035,3.9),p(t+.025,1.34),j%2?bronze:gold)
 }
 disc(28,7.86,11.229,1.65,lamp,true);ring(28,7.86,11.236,1.38,.12,bronze,true);
 for(const k of sides){
  for(let j=0;j<13;j++){
   const x=28+k*(5.3+j*.39);
   // A flush hem stops above the floor without crossing a window.
   b(x,6.43,11.28,.389,12.34,.48, j%2?red:velvet);
   b(x-.09,6.43,11.53,.155,12.34,.07,j%2?wine:red)
  }
  b(28+k*7.65,3.8,11.54,4.66,.16,.12,gold)
 }
 b(28,6.6,17.38,18,.64,.19,velvet);
 for(let j=-16;j<=16;j++){
  const x=28+j*.54,fall=.64+.38*Math.cos(j*.77);
  b(x,6.79-fall/2,17.5,.563,fall,.2,j%2?wine:red);
  b(x,6.79-fall,17.51,.55,.066,.24,gold)
 }
 b(28,6.49,17.70,8.68,1.34,.24,plum);
 for(const s of sides)b(28,6.49+s*.623,17.82,8.66,.052,.04,gold);
 letters('ORPHÉE',28,6.45,17.829,.117);
 b(28,7.01,39.12,4.66,.65,.24,plum);
 letters('BALCON',28,6.99,39.249,.075,cream);
 b(28,9.43,39.078,10.12,4.2,.156,plum);
 fan(28,7.32,39.163,5.42,4.14,gold);
 b(28,3.44,37.83,3.9,.32,.33,plum);
 letters('FOYER',28,3.44,37.657,.044,cream,1);
 b(28,4.34,11.25,5.52,1.34,.14,plum);
 letters('SCÈNE',28,4.25,11.328,.124);
 // Crystal chandeliers hang clear of every player route. Flat ribbons and
 // low-sided pendants keep the ornaments in the static terrain batch.
 function chandelier(x,z,y,r){
  b(x,(13+y)/2,z,.094,13-y,.094,bronze);
  b(x,12.84,z,.86,.32,.86,gold,pi/4);
  b(x,y-.87,z,.41,2.44,.41,lamp,pi/4);
  for(let j=0;j<3;j++){
   const R=r*(1-j*.296),H=y-j*.62,n=24-j*6;
   ring(x,H,z,R+.09,.22,gold,false,n);
   for(let i=0;i<n;i++){
    const t=i*pi*2/n,X=x+R*Math.cos(t),Z=z+R*Math.sin(t);
    // Faceted drops joined at their crowns. Four facets replace two
    // nested boxes per pendant. Every tier has six spokes to the stem.
    const tip=[X,H-(i%2?.68:.9),Z];
    const corners=[[X-.104,H,Z],[X,H,Z+.104],[X+.104,H,Z],[X,H,Z-.104]];
    for(let k=0;k<4;k++)for(const v of [corners[k],corners[(k+1)%4],tip])vertex(a,v,k%2?lamp:gold);
    if(i%(n/6)===0)limb(a,[X,H,Z],[x,j?H+.37:y+1.8,z],.057,bronze)
   }
  }
  for(let i=0;i<3;i++)ring(x,12.992,z,r*1.75+i*.26,.105,bronze)
 }
 chandelier(28,25,10.63,2.28);chandelier(28,48,8.6,1.98);
 // The fly gallery hangs from two roof trusses clear of the open deck.
 for(const k of sides){
  const X=28+9.12*k;
  b(X,12.55,25,.30,.90,26,oak);
  for(const z of [15.085,20.5,27.5]){
   const x=X-k*.21;
   b(x,10.08,z,.084,4.26,.084,bronze);
   b(x,8.025,z,.20,.16,.21,gold);
   b(x,12.1,z,.35,.24,.28,bronze)
  }
 }
 // Concentric brass arches on recessed painted panels.
 function arch(x,y,z,r,h,axis){
  for(const [inset,c] of [[0,bronze],[.19,gold],[.35,red]]){
   const point=(i,s)=>{const t=i*pi/24,u=(r-inset+s)*Math.cos(t),Y=y+(h-inset+s)*Math.sin(t);return axis?[x,Y,z+u]:[x+u,Y,z]};
   for(let i=0;i<24;i++)quad(a,point(i,0),point(i+1,0),point(i+1,.1),point(i,.1),c)
  }
 }
 arch(28,8.35,11.242,8.7,4.17,false);
 for(const s of sides){
  const x=28+s*16.8;
  for(const z of [16,23.5,31,35.5]){
   b(x+s*.1,10.39,z,.20,3.18,4.45,velvet);
   arch(x-s*.007,9,z,2.09,2.76,true);
   b(x,8.76,z,.29,.12,4.46,bronze)
  }
  for(let j=0;j<4;j++)b(28+s*([8,8.51,9.58,10.09][j]),12.68,25,.18,.64,26,j%2?bronze:oak);
 }
 // Mouldings, wall lights and machinery give both service loops their own colour.
 for(const x of [5.5,50.5]){
  b(x,5,30,9,.2,38,dark);
  b(x+(x<28?5:-5),5,43.5,1,.2,11,dark);
  for(let i=0;i<6;i++){
   const z=13+i*6;
   b(x,4.82,z,9,.23,.23,pewter);b(x,4.663,z,2.36,.084,.19,x<28?lamp:ice)
  }
  for(const k of sides)b(x+2.8*k,4.60,30,.26,.24,38,x<28?bronze:teal)
 }
 b(28,5.7,5,23,.21,10,dark);
 b(24,2.48,1.12,5.39,.91,.24,dark);
 letters('COURANT',24,2.48,1.256,.099,ice,-1);
 b(28,9.68,37.936,5.1,1.22,.128,plum);
 letters('FORGE',28,9.60,37.864,.122,lamp,1);
 // Diamond inlays and brass trim on the front of the recessed upper tier.
 for(const X of [17.52,38.48]){
  b(X,6.94,29.965,2.91,.49,.09,oak);
  for(const k of sides)b(X,6.94+k*.19,29.908,2.91,.042,.046,gold);
  for(let j=-1;j<=1;j++){
   const p=X+j;
   quad(a,[p,7.08,29.91],[p+.112,6.94,29.91],[p,6.80,29.91],[p-.112,6.94,29.91],gold)
  }
 }
 // Brass ribs on the ceiling under the two gallery decks.
 for(const x of [12.5,17.2,38.8,43.5]){
  b(x,6.83,34.25,.14,.10,7.5,oak);
  b(x,3.22,35.5,.144,.12,4.91,bronze)
 }
 // Dressing-room mirrors and costume rails distinguish the two wings.
 for(const [x,z] of [[5.5,11.10],[8.25,48.90],[50.5,11.10],[47.75,48.90]]){
  b(x,2.37,z,1.71,1.88,.205,bronze);
  b(x,2.37,z,1.46,1.64,.22,x<28?pewter:teal);
  for(const k of sides)for(let j=0;j<5;j++)b(x+k*.793,1.659+j*.352,z,.107,.103,.235,x<28?lamp:ice)
 }

}

// Curtain Call. Only explicit input selects a talent or votes. The server
// owns the hand, damage, points and deadlines for all connected players.
const talents38={force:['Impact','Dégâts +15 %'],vital:['Constitution','+25 PV max'],leech:['Sangsue','+3 PV par élimination'],echo:['Écho','Onde +4 % par élim.'],armor:['Cuirasse','Dégâts subis −12 %'],crit:['Précision','Tête +35 %'],cash:['Prime','+10 pts par élim.'],scavenge:['Récupération','Munitions tous les 3 kills'],blade:['Tranchant','Mêlée +65 %']};
let cue38='',rings38=[],bolts38=[];
function update38(s,z,w,sec){
 const on=mode==='game'&&!board&&!chatOpen&&s.phase==='live'&&me.alive;
 show('show38',on);if(!on)return;
 const r=z.run,breakTime=w.Break>0,exit=w.Exit>0,now=s.time;
 const call=breakTime?'':s.epoch+'-'+s.round+'-'+w.Event;
 if(call&&cue38!==call){
 const tone=w.Event==='Traqueurs'?93:145;
 play(tone,.63,.085,'triangle');setTimeout(()=>play(tone*1.19,.38,.045),210);setTimeout(()=>play(tone*.75,.6,.05),490);
 }
 cue38=call;
 const drop={instant:'Coup fatal',repair:'Barricades',ammo:'Munitions',double:'Points ×2'};
 let line=[];
 if(exit){
 text('zAct','EXTRACTION');text('zStatus','Tiens encore '+Math.max(0,Math.ceil(w.Exit-now))+' s');
 }else if(breakTime&&w.Remix&&s.round>1&&(s.round-1)%5===0)line.push('[N] '+(r.Voted?'Annuler le vote':'Extraire l’équipe')+'  '+w.Votes+'/'+w.Quorum+'  ·  Tenir 35 s');
 else if(!breakTime){
 if(w.Event)text('zAct',w.Event.toUpperCase());
 if(w.Goal)line.push(({'Précision':'Tirs mortels à la tête','Corps à corps':'Éliminations en mêlée','Dernier recours':'Éliminations au pistolet','À distance':'Éliminations à 7 m ou plus'})[w.Goal]+'  '+w.Done+'/'+w.Need+'  ·  '+(w.Done>=w.Need?'✓ ':'')+'250 pts');
 }
 if(w.Double>now)line.push('Points ×2  '+Math.ceil(w.Double-now)+' s');
 if(w.Instant>now)line.push('Coup fatal  '+Math.ceil(w.Instant-now)+' s');
 if(w.Drop)line.push('◆ '+drop[w.Drop.Kind]+'  '+Math.max(0,Math.ceil(w.Drop.Until-now))+' s');
 text('mission38',line.join('    /    '));text('streakhud','');
 const danger=w.Warnings?.some(d=>Math.hypot(d.Pos[0]-me.x,d.Pos[2]-me.z)<d.Radius);
 text('warning38',danger?'SORS DU CERCLE !':'');
 const hand=$('cards38'),stamp=(r.Offer||[]).join('|');
 if(hand.dataset.stamp!==stamp){
 hand.dataset.stamp=stamp;hand.replaceChildren();
 if(stamp){const title=document.createElement('b');title.textContent='CHOISIS UN TALENT  /  POUR CETTE PARTIE';hand.append(title);
 r.Offer.forEach((id,i)=>{const card=document.createElement('div'),key=document.createElement('kbd'),h=document.createElement('strong'),sub=document.createElement('small');key.textContent=6+i;h.textContent=talents38[id][0];sub.textContent=talents38[id][1];card.append(key,h,sub);hand.append(card)})}
 }
 hand.classList.toggle('compact',!breakTime);
 text('pulse38',w.Remix?'[Q]  ONDE  ·  '+(r.Charge===100?'PRÊTE':r.Charge+' %'):'');
 $('pulse38').style.setProperty('--charge',r.Charge+'%');
}
function draw38(a){
 const w=state.horde.wave,t=performance.now();
 function ring(p,r,c){
 let v=[p[0]+r,p[1],p[2]];
 for(let j=1;j<=32;j++){const u=[p[0]+Math.cos(j*Math.PI/16)*r,p[1],p[2]+Math.sin(j*Math.PI/16)*r];limb(a,v,u,.083,c);v=u}
 }
 bolts38=bolts38.filter(f=>t-f.at<220);
 for(const f of bolts38)for(let i=1;i<f.path.length;i++){
 const p=f.path[i-1],q=f.path[i];let prev=p;
 for(let j=1;j<=6;j++){
 const v=p.map((x,k)=>x+(q[k]-x)*j/6+(j===6?0:.11*Math.sin(t/36+j*5+k*4)));
 limb(a,prev,v,.043,[.28,.88,1]);prev=v;
 }
 }
 for(const b of w.Boards||[]){
 if(!inFrame(b.X,1,b.Z,2,2,2))continue;
 if(MAP.name==='opera'){
 const x=b.X-b.NX*.94,z=b.Z-b.NZ*.94;
 for(let i=0;i<b.Planks;i++)box(a,x,1.04+i*.59,z,2.42,.225,.11,[.46,.24,.115],Math.atan2(b.NX,b.NZ));
 continue;
 }
 const angle=Math.atan2(MAP.w/2-b.X,MAP.h/2-b.Z),c=Math.cos(angle),s=Math.sin(angle);
 for(const k of [-1,1])box(a,b.X+c*k*.77+s*.46,.88,b.Z-s*k*.77+c*.46,.11,1.76,.11,[.22,.12,.065],angle);
 for(let i=0;i<b.Planks;i++)box(a,b.X+s*.46,.38+i*.42,b.Z+c*.46,1.7,.235,.085,[.47,.285,.137],angle);
 }
 for(const g of w.Arcs||[]){
 if(!w.Power||!inFrame(g.X,1,g.Z,g.W+1,2,g.D+1))continue;
 const dx=g.W>g.D?g.W/2:0,dz=dx?0:g.D/2;
 for(const i of [-1,1])box(a,g.X+dx*i,1.1,g.Z+dz*i,.13,2.2,.13,g.Ready>state.time?[.39,.33,.29]:[.04,.78,.93]);
 if(g.Until>state.time)for(let n=0;n<3;n++){
 const y=.42+n*.55;
 let u=[g.X-dx,y,g.Z-dz];
 for(let j=1;j<=8;j++){
 const v=[g.X+dx*(j/4-1),y+Math.sin(t/50+j*17+n)*.21,g.Z+dz*(j/4-1)];
 limb(a,u,v,.047,[.33,.84,1]);u=v;
 }
 }
 }
 for(const d of w.Warnings||[])ring(d.Pos,d.Radius,[1,.065,.015]);
 rings38=rings38.filter(f=>t-f.at<470);
 for(const f of rings38)ring(f.p,.15+(t-f.at)/470*(f.bad?3.5:7),f.bad?[1,.12,.04]:[.15,.85,1]);
 for(const b of w.Shops)if(b.ID==='box'){
 box(a,b.X+b.NX*.25,b.Y+2.33,b.Z+b.NZ*.25,.055,1.65,.055,[1,.78,.19]);
 if(w.Reel&&inFrame(b.X,b.Y+2,b.Z,2,2,2)){
 const id=state.time<w.Reel.Ready?['compact','rifle','sniper','swift'][Math.floor(t/110)%4]:w.Reel.Item;
 worldGuns.push({...b,id,xf:(x,y,z)=>[b.X+b.NX*(.5+x)+b.NZ*z,b.Y+2.1+y+.075*Math.sin(t/240),b.Z+b.NZ*(.5+x)-b.NX*z]});
 }
 }
}
