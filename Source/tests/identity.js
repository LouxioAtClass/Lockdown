'use strict';
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const storage=new Map();
const ctx=vm.createContext({console,assert,localStorage:{getItem:k=>storage.get(k)??null,setItem:(k,v)=>storage.set(k,v)},window:{addEventListener(){}}});
vm.runInContext(fs.readFileSync('public/identity.js','utf8')+fs.readFileSync('public/models.js','utf8'),ctx);
vm.runInContext(`
function vertex(a,p,c){a.push(...p,...c)};function quad(a,p,q,r,s,c){for(const v of [p,q,r,p,r,s])vertex(a,v,c)};function tint(c,k){return c.map(x=>Math.min(1,Math.max(0,x*k)))}
const p0=Identity.read();assert.equal(Identity.level(p0),1);assert.equal(Identity.equip('rifle','gold'),false);assert.equal(Identity.equipGlove('slate'),false);
let reward=Identity.award('match1',{kills:20,headshots:5,assists:2,bestStreak:6},{rifle:12,knife:8},true);
assert.equal(reward.xp,541);assert.equal(reward.level,2);assert.ok(reward.levelUp);assert.ok(reward.medals.includes('Première mission'));assert.ok(reward.medals.includes('Inarrêtable'));assert.equal(Identity.award('match1',{kills:20},{rifle:20},true),null);
assert.ok(Identity.equip('rifle','hazard'));assert.equal(Identity.equip('pistol','hazard'),false);assert.ok(Identity.equipGlove('olive'));assert.ok(Identity.equipTitle('debut'));assert.equal(Identity.equipTitle('master'),false);
let p=Identity.read();assert.equal(p.mastery.rifle,12);assert.equal(p.equipped.rifle,'hazard');assert.equal(p.glove,'olive');
for(const weapon of Object.keys(Identity.guns)){const m=Arsenal.build(weapon),raw=m.a.concat(m.bolt,m.mag);for(const id of Object.keys(Identity.skins)){const data=Identity.paint(raw,id);assert.equal(data.length,raw.length);assert.ok(data.every(Number.isFinite));for(let i=0;i<data.length;i+=6){assert.deepEqual(data.slice(i,i+3),raw.slice(i,i+3));assert.ok(data.slice(i+3,i+6).every(n=>n>=0&&n<=1))}if(id!=='stock')assert.ok(data.some((n,i)=>n!==raw[i]));}}
// Actual preview path uses the same tinted mesh, not a fake swatch.
let fills=0,colors=new Set();const previewCanvas={width:640,height:200,getContext(){return {clearRect(){},beginPath(){},moveTo(x,y){assert.ok(Number.isFinite(x+y))},lineTo(x,y){this.moveTo(x,y)},closePath(){},fill(){fills++;colors.add(this.fillStyle)}}}};
Arsenal.preview('rifle',previewCanvas,'hazard');assert.ok(fills>100&&colors.size>10);
const me={id:'u',team:'T',kills:2,headshots:1,deaths:0,assists:0,bestStreak:2};let s={epoch:2,phase:'live',difficulty:'easy',botTarget:2,players:[me,{id:'v',kills:0}],score:{T:1,CT:0},events:[{type:'kill',killerId:'u',victimId:'v',weapon:'sniper'},{type:'kill',killerId:'v',victimId:'u',weapon:'rifle'}],endAt:100};
Identity.observe(s,me,'room',true);s={...s,phase:'match',events:[{type:'kill',killerId:'u',victimId:'v',weapon:'sniper'}]};Identity.observe(s,me,'room',true);p=Identity.read();assert.equal(p.mastery.sniper,2);assert.equal(p.wins,2);assert.equal(p.matches,2);Identity.observe(s,me,'room',true);assert.equal(Identity.read().matches,2);
s={...s,epoch:3,phase:'live',difficulty:'training',events:[]};Identity.observe(s,me,'room',true);Identity.observe({...s,phase:'match',endAt:101},me,'room',true);assert.ok(Identity.lastAward().training);assert.equal(Identity.read().matches,2);
Identity.observe({...s,epoch:4,phase:'match',endAt:102},me,'room',true);assert.equal(Identity.read().matches,2);
const bad=Identity.clean({xp:-5,mastery:{rifle:-99},equipped:{rifle:'gold'},glove:'__proto__',title:'master'});assert.equal(bad.xp,0);assert.equal(bad.mastery.rifle,0);assert.equal(Identity.skin(bad,'rifle'),'stock');assert.equal(bad.glove,'stock');
console.log('IDENTITY: XP, wins, deduplication, final kill, weapon mastery, slot restrictions, medals, training exclusion, join-finished exclusion, 112 cosmetic material cases and actual weapon preview passed.');
`,ctx);
vm.runInContext(`
let allocated=0,deleted=0,shown=[];
const gl={DEPTH_BUFFER_BIT:1,clear(){},uniform3f(){},uniform1f(){},deleteBuffer(){deleted++}};
const loc={},canvas={width:640,height:480};
function staticMesh(data){allocated++;return {buffer:{id:allocated},count:data.length/6,data}}
function drawMesh(mesh){shown.push(mesh)}
function resetModel(){}
let load=Identity.read();load.xp=400;load.mastery.rifle=12;Identity.save(load);Identity.equip('rifle','hazard');Identity.equipGlove('olive');
Arsenal.draw('rifle',0,0,{identityOwn:false});const stock=shown[0];shown=[];const baseline=allocated;
Arsenal.draw('rifle',0,0,{identityOwn:true});const custom=shown[0];assert.notEqual(custom,stock);assert.equal(custom.count,stock.count);assert.ok(custom.data.some((v,i)=>v!==stock.data[i]));
assert.equal(allocated-baseline,6);const allocatedAfter=allocated;shown=[];
Arsenal.draw('rifle',0,0,{identityOwn:true});assert.equal(allocated,allocatedAfter);assert.equal(shown[0],custom);shown=[];
Arsenal.draw('rifle',0,0,{identityOwn:false});assert.equal(shown[0],stock);
Identity.equip('rifle','stock');Identity.equipGlove('stock');shown=[];Arsenal.draw('rifle',0,0,{identityOwn:true});assert.equal(shown[0],stock);assert.equal(deleted,6);
console.log('IDENTITY: view-only GPU meshes, no per-frame allocation, correct cache reuse and disposal passed.');
`,ctx);
vm.runInContext(`
class FakeElement {
 constructor(tag){this.tagName=tag.toUpperCase();this.children=[];this.style={};this.dataset={};this.attrs={};this.textContent='';this.disabled=false}
 append(...items){this.children.push(...items)}
 replaceChildren(...items){this.children=[...items]}
 setAttribute(name,value){this.attrs[name]=value}
}
const document={createElement:tag=>new FakeElement(tag)};
const host=new FakeElement('div');let previews=[];
function preview(w,c,skin){previews.push([w,skin,c.width,c.height]);}
Identity.render(host,{preview});
const all=(root,tag)=>[...(root.tagName===tag?[root]:[]),...root.children.flatMap(x=>all(x,tag))];
let selector=all(host,'SELECT')[0];assert.equal(selector.value,'rifle');assert.equal(previews.at(-1)[0],'rifle');
let buttons=all(host,'BUTTON');let hazard=buttons.find(b=>b.children.some(c=>c.textContent==='Hazard'));assert.ok(!hazard.disabled);hazard.onclick();assert.equal(previews.at(-1)[1],'hazard');assert.equal(Identity.read().equipped.rifle,'hazard');
selector=all(host,'SELECT')[0];selector.value='pistol';selector.onchange();assert.equal(previews.at(-1)[0],'pistol');
hazard=all(host,'BUTTON').find(b=>b.children.some(c=>c.textContent==='Hazard'));assert.equal(hazard.disabled,true);
console.log('IDENTITY: workshop DOM, weapon selector, locked/equippable buttons and preview changes passed.');
`,ctx);
