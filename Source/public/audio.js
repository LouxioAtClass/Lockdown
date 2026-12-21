'use strict';
// Original synthesized game sound effects. No external audio assets.
const ImpactAudio=(()=>{
 const profiles={legacy:[.31,101,2600],launcher:[.55,68,1800],breach:[.58,55,2400],swift:[.19,170,4200],warden:[.42,78,2300],deagle:[.48,66,2800],pistol:[.28,115,2800],compact:[.18,155,4200],smg:[.22,140,3600],rifle:[.38,92,3100],carbine:[.30,120,3400],marksman:[.44,76,2600],sniper:[.65,55,2200],heavy:[.40,82,2900],frag:[.85,43,1000],flash:[.24,260,5500],smoke:[.45,85,900],step:[.12,78,1100],stepSand:[.15,46,720],stepGrass:[.13,58,1700],stepMetal:[.18,280,2800],stepWood:[.14,114,1350],metal:[.24,680,4800],wood:[.15,160,1800],stone:[.13,115,2600],hit:[.13,86,750],reload:[.12,340,2500],tick:[.071,860,5700],lock:[.13,238,4100],lockHeavy:[.18,166,2750],land:[.20,55,650],kill:[.19,240,1800],knife:[.13,180,1700]};
 function samples(kind,rate,variant=0){const [duration,freq,cut]=profiles[kind]||profiles.stone;let out=new Float32Array(Math.ceil(duration*rate)),low=0,seed=(1234567+variant*7919+kind.length*37)>>>0;const alpha=1-Math.exp(-2*Math.PI*cut/rate);for(let i=0;i<out.length;i++){let t=i/rate;seed=(Math.imul(seed,1664525)+1013904223)>>>0;let n=seed/2147483648-1;low+=alpha*(n-low);let attack=Math.min(1,t/.0015),body=Math.exp(-t/(duration*.14)),tail=Math.exp(-t/(duration*.33));let bass=Math.sin(2*Math.PI*freq*(t-t*t/(duration*2.5)));let crack=(n-low)*Math.exp(-t/.009);if(kind==='lock'||kind==='lockHeavy'||kind==='tick'||kind==='reload'){
  const snap=t-(kind==='lockHeavy'?.036:kind==='lock'?.022:.014);
  const ring=snap<0?0:Math.exp(-snap*58)*(low*.86+Math.sin(6.2832*snap*freq*3.37)*.31);
  out[i]=Math.tanh((crack*.81+low*.32*tail+bass*.45*body+ring)*1.55)*attack*Math.min(1,(duration-t)/.013);
 }else out[i]=Math.tanh((low*.7*body+bass*.48*body+crack*.7+low*.19*tail)*1.7)*attack*Math.min(1,(duration-t)/.015);}return out;}
 let ctx=null,master=null,cache=new Map(),active=0;
 function emit(kind,volume,source,echo=false){if(!audio||!$('sound').checked||audio.state!=='running'||active>=48)return;try{if(ctx!==audio){ctx=audio;cache.clear();active=0;master=ctx.createDynamicsCompressor();master.threshold.value=-16;master.ratio.value=5;master.connect(ctx.destination);}let d=0,pan=0,occluded=false;if(source){let dx=source[0]-cam.x,dz=source[2]-cam.z;d=Math.hypot(dx,dz,source[1]-(cam.eye??1.62));if(d>65)return;pan=clamp((dx*Math.cos(cam.yaw)-dz*Math.sin(cam.yaw))/Math.max(1,d),-1,1);const y=cam.eye??1.62;occluded=d>.15&&G.wallRay([cam.x,y,cam.z],[dx/d,(source[1]-y)/d,dz/d],d)<d-.12;}let gain=volume*Number($('volume').value)/(1+d*.085+d*d*.003)*(occluded?.48:1);if(gain<.002)return;let variant=Math.floor(Math.random()*4),key=kind+variant,b=cache.get(key);if(!b){let data=samples(kind,ctx.sampleRate,variant);b=ctx.createBuffer(1,data.length,ctx.sampleRate);b.getChannelData(0).set(data);cache.set(key,b);}let s=ctx.createBufferSource(),f=ctx.createBiquadFilter(),g=ctx.createGain(),p=ctx.createStereoPanner();s.buffer=b;s.playbackRate.value=.94+Math.random()*.12;f.type='lowpass';f.frequency.value=occluded?950:Math.max(1000,16000/(1+d*.09));g.gain.value=gain;p.pan.value=pan;s.connect(f).connect(g).connect(p).connect(master);let nodes=[s,f,g,p];if(echo){let delay=ctx.createDelay(.3),eg=ctx.createGain();delay.delayTime.value=MAP.name==='harbor'?.12:.075;eg.gain.value=.18;p.connect(delay).connect(eg).connect(master);nodes.push(delay,eg);}active++;s.onended=()=>{active=Math.max(0,active-1);for(const n of nodes)n.disconnect();};s.start();}catch{}}
 // One quiet looping environmental bed, generated once per selected map, never per frame.
 const beds={opera:[.015,.04,.44],relay:[.02,.12,.45],coast:[.30,.46,0],desert:[.18,.62,0],harbor:[.08,.25,.10],garden:[.34,.25,0],pit:[.13,.22,.07],highlands:[.22,.54,0]};
 function ambientSamples(map,rate){const [wave,wind,hum]=beds[map]||beds.coast,n=Math.round(rate*5),a=new Float32Array(n);let slow=0,fast=0,seed=5831;for(let i=0;i<n;i++){seed=(Math.imul(seed,1664525)+1013904223)>>>0;let v=seed/2147483648-1;slow+=.009*(v-slow);fast+=.075*(v-fast);let t=i/rate,cycle=t/5*Math.PI*2;let envelope=.66+.34*Math.sin(cycle*2+.7);let birds=map==='garden'?.009*Math.pow(Math.max(0,Math.sin(cycle*3-.5)),18)*Math.sin(2*Math.PI*(1550*t+7*Math.sin(cycle*13))):0;a[i]=(fast*wind*.48+slow*wave*envelope*1.8+Math.sin(2*Math.PI*60*t)*hum*.25+birds)*Math.min(1,i/(rate*.06),(n-1-i)/(rate*.06));}return a;}
 // Only synthesize the active map. Retain one native loop buffer and
 // generate individual effects at the sound device's actual sample rate.
 let ambientSource=null,ambientGain=null,ambientContext=null,ambientMap='';
 function ambience(map,volume){
  if(!audio||audio.state!=='running')return;
  if(ambientContext!==audio||ambientMap!==map){
   if(ambientSource){try{ambientSource.stop();ambientSource.disconnect();ambientGain.disconnect()}catch{}}
   ambientSource=null;ambientContext=audio;ambientMap=map;
  }
  if(!ambientSource&&volume>0){
   const data=ambientSamples(map,22050),buf=audio.createBuffer(1,data.length,22050);
   buf.getChannelData(0).set(data);
   ambientSource=audio.createBufferSource();ambientGain=audio.createGain();
   ambientGain.gain.value=0;ambientSource.buffer=buf;ambientSource.loop=true;
   ambientSource.connect(ambientGain).connect(audio.destination);ambientSource.start();
  }
  if(ambientGain&&ambientSource)ambientGain.gain.setTargetAtTime(volume,audio.currentTime,.09);
 }
 return {samples,emit,profiles,ambience,ambientSamples};
})();
