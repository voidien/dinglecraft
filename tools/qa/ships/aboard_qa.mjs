#!/usr/bin/env node
/* aboard_qa.mjs: the MUTED browser look at standing aboard a ship (Void Mode Phase 4: the Helm, the Floor Magnet).

   node tools/qa/ships/aboard_qa.mjs --launch [--port 9397] [--profile DIR] [--build dist/dinglecraft_v<VER>.html] [--out DIR] [--no-hr]
   node tools/qa/ships/aboard_qa.mjs --port 9397 [--server 9497] ...      (your own Chrome + server already running)

   Builds a 7x7 plank deck in a new world with a Helm, two Floor Magnets and two stone pillars, lifts it into a ship
   (shipLift), puts the player on its deck and checks, frame by frame, that they stay aboard: standing on the deck, carried
   when the ship is moved 8 up, turned with it when it turns 0.8 rad (their place in ship space unchanged), still there
   120 frames later. Then two views (a magnet beside the player, the deck from a pillar's top) in OG and, unless --no-hr,
   in Hyperreal. Each view must render a picture that is neither black nor flat, with zero console errors throughout.
   Screenshots + summary.json go to --out (default out/qa/ships_aboard_<time>/). Exit 1 on any failed check.
   MUTED, always (tools/qa/lib/cdp.mjs), and tp:'og' restored at the end. --launch starts and stops its own Chrome and
   server, as boot_check.mjs does. */
import fs from 'fs';import path from 'path';import {spawn,execFileSync} from 'child_process';
import {args,connect,REPO,defaultBuild,outDir,rel} from '../lib/cdp.mjs';

const A=args(),PORT=+(A.port||9397),SRV=+(A.server||PORT+100),BUILD=A.build||defaultBuild(),DO_HR=!A['no-hr'];
const OUT=path.resolve(A.out||outDir('ships_aboard'));fs.mkdirSync(OUT,{recursive:true});
if(!fs.existsSync(path.join(REPO,BUILD))){console.log(`aboard_qa: ${BUILD} not found: run \`npm run build\` first`);process.exit(2);}
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const kids=[];
const stopKids=()=>{for(const k of kids){try{process.kill(k,'SIGTERM');}catch(e){}}};
process.on('exit',stopKids);process.on('SIGINT',()=>{stopKids();process.exit(130);});
if(A.launch){
  const prof=path.resolve(A.profile||path.join(REPO,'out','qa','chrome_'+PORT));
  kids.push(+execFileSync(path.join(REPO,'tools','qa','chrome.sh'),[String(PORT),prof],{encoding:'utf8'}).trim());
  const srv=spawn(process.execPath,[path.join(REPO,'scripts','serve.mjs'),'--port',String(SRV)],{cwd:REPO,stdio:'ignore'});
  kids.push(srv.pid);
  for(let i=0;i<50;i++){try{const r=await fetch(`http://127.0.0.1:${SRV}/`);if(r)break;}catch(e){}await sleep(100);}
}
const checks=[],shots=[];
const check=(name,cond,info)=>{checks.push({name,ok:!!cond,info:info===undefined?null:info});console.log((cond?'ok   ':'FAIL ')+name+(info!==undefined?'  '+JSON.stringify(info).slice(0,300):''));};
let C;for(let i=0;i<50;i++){try{C=await connect(PORT);break;}catch(e){await sleep(200);}}
if(!C){console.log('aboard_qa: no Chrome on port '+PORT+' (--launch starts one)');process.exit(2);}
const shot=async name=>{const f=path.join(OUT,String(shots.length+1).padStart(2,'0')+'_'+name+'.jpg');await C.shot(f);shots.push(f);return f;};
await C.open(`http://127.0.0.1:${SRV}/${BUILD}?b=${Date.now()}`);
/* frames with strictly increasing timestamps; pic() renders once and measures the picture in the same task */
await C.ev(`window.__aq={T:700000,stp(n){for(let i=0;i<(n||1);i++){if(paused&&playing)resumeGame();this.T+=40;__vox.frameStep(this.T);}},
  pic(){__vox.tpRenderOnce();const src=renderer.domElement,c=document.createElement('canvas');c.width=64;c.height=36;const g=c.getContext('2d');
    g.drawImage(src,0,0,64,36);const d=g.getImageData(0,0,64,36).data;let s=0,s2=0,n=0;for(let i=0;i<d.length;i+=4){const y=0.2126*d[i]+0.7152*d[i+1]+0.0722*d[i+2];s+=y;s2+=y*y;n++;}
    const m=s/n;return {mean:+m.toFixed(1),sd:+Math.sqrt(Math.max(0,s2/n-m*m)).toFixed(1)};},
  st(){const V=__vox,R=V.SHP_RIGID,b=this.s.body,l=R.toShip(b,R.v3(V.P.x,V.P.y,V.P.z)),a=V.SHIPS.aboard;
    return {aboard:!!a&&a.ship===this.s,on:!!V.P.onGround,l:[+l.x.toFixed(3),+l.y.toFixed(3),+l.z.toFixed(3)],y:+V.P.y.toFixed(3),yaw:V.P.yaw,hy:V.shipHeading(b.q)};}};`);
await C.ev(`const V=__vox;V.startNewWorld('shipsaboard','4242','s');V.GR.mobSpawn=false;V.GR.dayCycle=false;V.setTime(0.3);__aq.stp(200);`);
const mk=await C.ev(`const V=__vox,B=V.B,P=V.P,x0=Math.floor(P.x)-3,z0=Math.floor(P.z)-12;
  let top=0;for(let i=0;i<7;i++)for(let k=0;k<7;k++){let t=75;while(t>0&&!V.solidAt(x0+i,t,z0+k))t--;top=Math.max(top,t);}
  const y0=top+4;for(let i=0;i<7;i++)for(let k=0;k<7;k++)V.setBlock(x0+i,y0,z0+k,B.PLANK_O);
  V.setBlock(x0+3,y0+1,z0+1,B.SHIP_HELM);V.setBlock(x0+1,y0+1,z0+5,B.SHIP_MAGNET);V.setBlock(x0+5,y0+1,z0+5,B.SHIP_MAGNET);
  for(let h=1;h<4;h++){V.setBlock(x0,y0+h,z0,B.STONE);V.setBlock(x0+6,y0+h,z0,B.STONE);}
  const out=V.shipLift(x0,y0,z0,x0+6,y0+3,z0+6);__aq.s=out.ship;__aq.stp(30);
  return {ship:!!out.ship,said:V.SHIPS.said||null,mags:out.ship?V.shipMagField(out.ship).mags:0};`);
check('a 7x7 deck with a Helm and two Floor Magnets lifts into a ship with a field of 2 magnets',mk.ship&&mk.mags===2,mk);
if(!mk.ship){C.close();process.exit(1);}
/* put the player at a place in ship space, yaw relative to the ship's heading */
const put=(g,yawOff,pitch)=>C.ev(`const V=__vox,R=V.SHP_RIGID,b=__aq.s.body,p=R.toWorld(b,R.v3(${g.join(',')})),P=V.P;P.x=p.x;P.y=p.y;P.z=p.z;P.vx=P.vy=P.vz=0;
  P.yaw=V.shipHeading(b.q)+(${yawOff});P.pitch=${pitch};V.SHIPS.aboard=null;__aq.stp(30);return __aq.st();`);
const near=(a,b,e)=>a.every((v,i)=>Math.abs(v-b[i])<e);
const s1=await put([3.5,2.01,5.5],0,-0.35);await shot('og_deck_helm');
check('put on the deck, the player stands on it, aboard (ship y 2: the grid starts at layer 1)',s1.aboard&&s1.on&&near(s1.l,[3.5,2,5.5],1e-3),s1);
const s2=await C.ev(`const R=__vox.SHP_RIGID,b=__aq.s.body;b.x=R.v3(b.x.x,b.x.y+8,b.x.z);R.wake(b);__aq.stp(1);return __aq.st();`);await shot('og_lifted_8');
check('the ship moved 8 up: the player went with it, keeping their place aboard',s2.aboard&&Math.abs(s2.y-s1.y-8)<0.05&&near(s2.l,s1.l,0.02),{dy:+(s2.y-s1.y).toFixed(3),l:s2.l});
const s3=await C.ev(`const R=__vox.SHP_RIGID,b=__aq.s.body;b.q=R.qaxis(R.v3(0,1,0),0.8);R.wake(b);__aq.stp(1);return __aq.st();`);await shot('og_turned');
check('the ship turned: the player turned with it and kept their place aboard',s3.aboard&&Math.abs((s3.yaw-s2.yaw)-(s3.hy-s2.hy))<1e-6&&Math.abs(s3.hy-s2.hy)>0.5&&near(s3.l,s2.l,0.02),{turn:+(s3.hy-s2.hy).toFixed(3),yaw:+(s3.yaw-s2.yaw).toFixed(3),l:s3.l});
const s4=await C.ev(`__aq.stp(120);return __aq.st();`);
check('120 frames later they are still aboard, standing at the same place',s4.aboard&&s4.on&&near(s4.l,s3.l,0.02),s4);
const views=async pack=>{
  const a=await put([3.5,2.01,5.5],Math.PI/2,-0.75),pa=await C.ev('return __aq.pic()');await shot(pack+'_magnet_beside');
  const b=await put([6.5,5.01,0.5],Math.atan2(3,-5),-0.6),pb=await C.ev('return __aq.pic()');await shot(pack+'_deck_from_pillar');
  check(pack+': beside a magnet and on a pillar top, aboard, and both pictures render',a.aboard&&a.on&&b.aboard&&b.on&&near(b.l,[6.5,5,0.5],1e-3)&&pa.sd>5&&pb.sd>5&&pa.mean>10&&pb.mean>10,{pa,pb,lb:b.l});};
await views('og');
if(DO_HR){
  const hr=await C.ev(`await __vox.setQuality(1);const ok=await __vox.setPack('hr');__aq.stp(30);return {ok,tp:__vox.getTP()};`);
  check('Hyperreal switches on',hr.ok&&hr.tp&&hr.tp.hr,hr);
  if(hr.ok)await views('hr');
  const og=await C.ev(`const ok=await __vox.setPack('og');__aq.stp(5);return ok;`);check('back to OG',og);
}
await C.restoreOG();
const fin=await C.ev(`return {sound:soundOn,tp:JSON.parse(localStorage.getItem('vx_vox_settings')||'{}').tp};`);
check('sound stayed off and the pack is OG again',fin.sound===false&&fin.tp==='og',fin);
const errs=C.logs.filter(l=>/^(error|exception)/.test(l));
check('zero console errors or exceptions',errs.length===0,errs.slice(0,5));
const failed=checks.filter(c=>!c.ok).length;
fs.writeFileSync(path.join(OUT,'summary.json'),JSON.stringify({build:BUILD,checks,shots:shots.map(rel)},null,1)+'\n');
console.log(`aboard_qa: ${checks.length-failed} passed, ${failed} failed; ${shots.length} screenshots in ${rel(OUT)}`);
C.close();stopKids();process.exit(failed?1:0);
