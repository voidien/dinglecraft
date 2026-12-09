/* p_free.js (purgatory group): a Puppet Purgatory visit gives back the GPU memory it made. Two things were rebuilt on every
   visit and never disposed (the soak, docs/progress/soak.md): the bomber arena's deco (hnDeco: two canvas-faced signs, a
   texture and a material each), dropped by hnTr on enter and exit, and the Felt Dan hanging on the guest hook (PMS.hang:
   three rig materials), dropped by pmResetTransient. Checked here on the stub THREE, counted: every geometry, material and
   texture made during four visits (enter, 80 frames, exit, 120 frames) is tracked until its dispose().
   Covers: the live counts are the same after every visit; the deco's face textures and the hang's materials are disposed
   by the exit; the shared deco materials (hnMat, hnBasic) are not. Chunk geometry is left out of the count: how many chunks
   are loaded after a visit depends on the real clock. */
'use strict';
const P=require('../lib/paths.js');
require(P.STUBS);
const LIVE=new Set(),DISPOSED=new Set(),KIND=new Map();let TAG=false;
for(const k of Object.keys(THREE)){const C=THREE[k];const kind=/Geometry$/.test(k)?'geo':/Material$/.test(k)?'mat':/Texture$/.test(k)?'tex':null;
  if(!kind||typeof C!=='function')continue;
  /* chunk meshes (applyMesh) come and go with the chunks near Dan, at a pace set by the real clock: not counted */
  THREE[k]={[k]:class extends C{constructor(...a){super(...a);KIND.set(this,kind);if(TAG&&!(kind==='geo'&&/\bapplyMesh\b/.test(new Error().stack)))LIVE.add(this);}
    dispose(){DISPOSED.add(this);LIVE.delete(this);if(super.dispose)super.dispose();}}}[k];}
const boot=require('../lib/pg_boot.js'),{ok,skip}=boot;
const V=boot({});
const step=boot.stepper(500000);
const live=k=>[...LIVE].filter(o=>KIND.get(o)===k).length;
const own=G=>{const s=new Set();G.traverse(o=>{for(const m of [].concat(o.material||[])){if(!m)continue;s.add(m);if(m.map)s.add(m.map);}});return s;};

boot.run(async()=>{
  boot.world(V,'pgfree','1337',step);step(160);
  const counts=[];let deco=null,hang=null;
  for(let r=0;r<4;r++){
    TAG=true;
    ok('visit '+r+': Dan enters',V.mpEnterNow()===true);
    for(let i=0;i<80;i++)step(1);
    if(r===0){const d=V.getHNS().deco.bomber;deco=d&&d.g?own(d.g):null;const h=V.getPMS().hang;hang=h?h.mats.slice():null;}
    ok('visit '+r+': Dan leaves',V.mpExitNow()===true);
    for(let i=0;i<120;i++)step(1);
    TAG=false;
    counts.push({geo:live('geo'),mat:live('mat'),tex:live('tex')});
  }
  const same=k=>counts.every(c=>c[k]===counts[0][k]);
  const show=k=>counts.map(c=>c[k]).join(',');
  ok('no geometry stays behind a visit (live after each: '+show('geo')+')',same('geo'));
  ok('no material stays behind a visit (live after each: '+show('mat')+')',same('mat'));
  ok('no texture stays behind a visit (live after each: '+show('tex')+')',same('tex'));
  if(!deco)skip('the bomber deco','no deco was built near the entry');
  else{const faces=[...deco].filter(o=>KIND.get(o)==='tex'&&o.userData&&o.userData.pown);
    const shared=[...deco].filter(o=>KIND.get(o)==='mat'&&!(o.map&&o.map.userData&&o.map.userData.pown));
    ok('the deco has canvas faces and shared materials ('+faces.length+' faces, '+shared.length+' shared)',faces.length>=2&&shared.length>0);
    ok('the exit disposes the deco\'s face textures and their materials',faces.every(t=>DISPOSED.has(t))&&[...deco].filter(o=>o.map&&faces.includes(o.map)).every(m=>DISPOSED.has(m)));
    ok('the exit keeps the shared deco materials (hnMat, hnBasic)',shared.every(m=>!DISPOSED.has(m)));}
  if(!hang)skip('the Felt Dan hang','Felt Dan was not hanging near the entry');
  else ok('the exit disposes the hanging Felt Dan\'s materials ('+hang.length+')',hang.length>0&&hang.every(m=>DISPOSED.has(m)));
});
