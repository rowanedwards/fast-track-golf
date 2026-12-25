// node --test drills.test.mjs. Read the production rules directly from the single-file app.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
const source=readFileSync(new URL('./index.html',import.meta.url),'utf8').split('<script>')[1].split('</script>')[0];
new Function(source);
const section=(a,b)=>source.slice(source.indexOf(a),source.indexOf(b,source.indexOf(a)));
const {setupLesson,quickLesson,fiveLesson,quickPhases,drillBook}=runInNewContext([
 section('const mid=','const trialKey='),
 section('function quickPhases','function handsY'),
 section('const strikes=','function evidenceHTML'),
 '({setupLesson,quickLesson,fiveLesson,quickPhases,drillBook})'
].join('\n'));
const shot=(strike,stance=1,sway=0)=>({strike,tracked:true,issues:[{k:'stance',v:stance}],movement:[{label:'Top',sway,reliable:{sway:true}}]});
const set=()=>[shot('Solid'),shot('Thin',1.5),shot('Solid'),shot('Thin',1.6),shot('Heavy',1.5)];
test('address directions each have a drill, a cue and a club-specific guide',()=>{
 for(const [key,lo,hi] of [['stance',.5,1.55],['stilt',-5,25],['head',-20,25],['ball',10,90],['spine',20,60],['knee',130,175],['arms',-20,40]]){
  for(const [side,value] of [['lo',lo],['hi',hi]]){
   const l=setupLesson({[key]:value},'iron');
   assert.equal(l.id,key+'_'+side);assert.ok(l.cue&&l.drill&&l.steps.length===2);
  }
 }
 assert.equal(setupLesson({ball:85},'driver'),null);
 assert.equal(setupLesson({ball:85},'iron').id,'ball_hi');
});
test('rejects small differences, wrong camera angles and missing values',()=>{
 for(const m of [{stance:1.24},{stance:2,_wrongView:true},{knee:NaN},{}])assert.equal(setupLesson(m,'iron'),null);
 assert.equal(quickLesson({noTrack:true},[]),null);
});
test('chooses one repeated difference and the corresponding solid frame',()=>{
 const l=fiveLesson(set());assert.equal(l.id,'stance_hi');assert.ok(l.linked);assert.equal(l.reference,0);
 assert.equal(set()[l.example].strike!=='Solid',true);
});
test('avoids fault claims for a single outlier or common movement',()=>{
 const s=set();s[1]=s[3]=shot('Heavy');assert.equal(fiveLesson(s).id,'contact');
 const common=set();common[0]=shot('Solid',1.5);assert.equal(fiveLesson(common).id,'contact');
 assert.equal(fiveLesson(set().map(x=>({...x,wrongView:true}))).id,'contact');
 assert.equal(fiveLesson(set().map(x=>({...x,tracked:false}))).id,'contact');
 assert.equal(fiveLesson(set().map(x=>({...x,strike:'Solid'}))).id,'repeat');
});
test('missing observations do not count as solid controls',()=>{
 const s=set();s[0].tracked=false;s[2].issues=[];assert.equal(fiveLesson(s).linked,false);
 s[1].tracked=false;assert.equal(fiveLesson(s).id,'contact');
});
test('signed movement and camera view determine the drill',()=>{
 const s=set().map(x=>shot(x.strike,1,x.strike==='Solid'?2:23));
 assert.equal(fiveLesson(s).id,'sway');
 const r={view:'Down the line',grp:'iron',m:{}},track=[{label:'Address',spine:40},{label:'Impact',spine:20,reliable:{spine:true}}];
 assert.equal(quickLesson(r,track).id,'standUp');
 assert.equal(quickLesson({...r,view:'Face on'},track),null);
 const lift=[{label:'Impact',headDown:-22,reliable:{headDown:true}}];
 assert.equal(quickLesson(r,lift).id,'lift');
 assert.match(quickLesson({...r,grp:'driver'},lift).drill,/tee/i);
 assert.equal(quickLesson(r,[{...lift[0],reliable:{}}]),null);
});
test('top precedes impact even with a higher finish, incomplete clips return no phases',()=>{
 const P=Array.from({length:33},(_,i)=>({x:0,y:i<13?100:200,v:1}));
 const rows=[230,230,180,90,70,150,225,100,20,40].map((y,t)=>({t,y,P}));
 const k=quickPhases(rows);assert.equal(k.top.t,4);assert.equal(k.imp0.t,6);assert.equal(k.fin.t,8);
 assert.equal(quickPhases(rows.slice(0,6)),undefined);
});
test('practice persists a priority and retest through a reload without platform services',async()=>{
 const key='ftg-five-shot-practice',store=new Map(),view={};
 const load=()=>{
  const stub={classList:{toggle(){},add(){}}},events={};
  const context={location:{hash:'#practice'},window:{addEventListener(){}},console,clearTimeout(){},setTimeout(){},
   localStorage:{getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,v)},
   document:{body:stub,addEventListener:(k,f)=>events[k]=f,querySelectorAll:()=>[],querySelector:s=>s==='#view'?view:stub}};
  runInNewContext(source,context);
  return (act,data={})=>events.click({target:{closest:()=>({dataset:{act,...data}})}});
 };
 store.set(key,JSON.stringify({shots:set()}));
 const click=load();assert.match(view.innerHTML,/Step-in drill/);
 await click('lessonprio',{from:'five'});
 assert.equal(JSON.parse(store.get('ftg-profile-pending')).priority.fault,'Wide stance');
 await click('freshpractice');
 const next=JSON.parse(store.get(key));assert.equal(next.baseline.solid,2);assert.equal(next.shots.length,0);
 load();assert.match(view.innerHTML,/baseline 2\/5/);
 next.shots=set().map(s=>({...s,strike:null}));store.set(key,JSON.stringify(next));
 const mark=load();for(let i=0;i<5;i++)await mark('strike',{i,value:'Solid'});
 assert.match(view.innerHTML,/2\/5 → 5\/5 solid/);assert.match(view.innerHTML,/Five solid strikes/);
 await mark('strike',{i:1,value:'Heavy'});assert.match(view.innerHTML,/2\/5 → 4\/5 solid/);
});

import * as E from './swing-engine.mjs';
const replaySource=readFileSync(new URL('./swing-ui.mjs',import.meta.url),'utf8');
function replayHarness(history=[]){
 const host=runInNewContext(section('const esc=', 'const pad=')+section('const GUIDE=','const trialKey=')+';({clubLesson,lessonBody})');
 const state={host,E,mine:()=>history,ui:{points:[]},sample:null,esc:v=>String(v)};
 return runInNewContext(replaySource.slice(replaySource.indexOf('function practicePoint'),replaySource.indexOf('const pointRow'))+
  ';({practicePoint,focusFault,fixHTML,ui})',state);
}
test('every replay issue has a measured observation, two drill steps and a cue',()=>{
 const {practicePoint,fixHTML,ui}=replayHarness();
 const m={stance:1,headBack:3,sway:25,shift:2,headFwd:16,leadArm:115,spine:22,knee:170,spineLoss:14,hipsIn:21,headDrop:24,headLift:17,tempo:5,finishHeld:false};
 for(const k of Object.keys(E.FAULTS)){
  const view=/spine|knee|earlyExt|standUp/.test(k)?'dtl':'face',rec={an:{view,m},club:'iron',view,tracked:true};
  const tip=practicePoint(rec,k);
  assert.ok(tip?.cue&&tip.steps.length===2&&tip.why,k);
  ui.points=[{k,main:true}];
  const html=fixHTML(rec);assert.ok(html.includes(tip.name)&&html.includes('Show me'),k);
 }
});
test('focus uses a comparable repeated issue, never a future clip or another club',()=>{
 const rec={at:10,club:'iron',view:'face',an:{faults:[{k:'sway',sev:.6}]}};
 const withPrior=prior=>replayHarness([{...rec,at:1,...prior}]).focusFault(rec);
 assert.equal(withPrior({}), 'sway');assert.equal(withPrior({at:11}),undefined);
 assert.equal(withPrior({club:'driver'}),undefined);assert.equal(withPrior({view:'dtl'}),undefined);
});
