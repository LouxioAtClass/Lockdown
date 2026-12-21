'use strict';
// Identity is based on server IDs, never display names. A bounded DOM queue.
const KillFeed=(()=>{
 const MAX=5,TTL=6500;
 function describe(event,localId,solo,highlights){
  const own=localId!=null&&event.killerId===localId,death=localId!=null&&event.victimId===localId;
  return {own,death,tag:highlights?(own?'KILL':death?'MORT':''):'',classes:['kill-row',!solo&&['T','CT'].includes(event.team)?'team-'+event.team:'',event.head?'headshot':'',highlights&&own?'ownkill':highlights&&death?'owndeath':''].filter(Boolean).join(' ')};
 }
 function add(host,event,localId,solo,highlights,weapons){
  const style=describe(event,localId,solo,highlights),row=document.createElement('div');row.className=style.classes;
  const span=(cls,value)=>{const e=document.createElement('span');e.className=cls;e.textContent=String(value??'');row.append(e);return e;};
  if(style.tag)span('feed-tag',style.tag);
  const a=span('feed-name feed-killer',event.killer);a.title=String(event.killer??'');
  span('feed-weapon',weapons[event.weapon]?.name||({bite:'MORSURE',charge:'BOUM',fall:'CHUTE',splash:'PLOUF',cell:'SURCHARGE',frag:'HE',melee:'MÊLÉE',knife:'COUTEAU'})[event.weapon]||event.weapon||'—');
  if(event.head){const e=span('feed-head','HS');e.title='Headshot';}
  span('feed-arrow','›');const b=span('feed-name feed-victim',event.victim);b.title=String(event.victim??'');
  host.prepend(row);while(host.children.length>MAX)host.lastElementChild.remove();
  return row;
 }
 // A single periodic cleanup avoids accumulating timers during bursts.
 let expiryTimer=null;function push(host,event,localId,solo,highlights,weapons){const row=add(host,event,localId,solo,highlights,weapons);row.dataset.expires=String(Date.now()+TTL);if(expiryTimer===null)expiryTimer=setInterval(()=>{const now=Date.now();for(const child of Array.from(host.children))if(Number(child.dataset.expires)<=now)child.remove();if(!host.children.length){clearInterval(expiryTimer);expiryTimer=null;}},250);}
 return {describe,push};
})();
