/* u_cleanup.js (core group, quick tier): the content cleanup's switches (docs/CONTENT_AUDIT.md section 10), one section each.
   1 The Others (part50's tickHorror: the night torch blackout, the underground twin, the notes): a game rule, on in GR_DEF so a
     world saved before it keeps them, unticked on Create New World. Off, no event starts and the dice still roll as before
     (og_trace counts them); one under way ends, from tickHorror and from the Debug Menu's grToggle.
   2 The Guilt Ghosts' lines: the two that teased the Snail are rewritten (the owner's picks); still twenty, none about him.
   3 Jump scares: the slider stays as an opt-in; a world saved before the cleanup (no jscV in its rules) loads with it at 0, once,
     through applySave and through the Load World rules editor (tgrOpen, tgrSave), and a slider raised after that stays raised.
   4 The Snail keeps his touch but spares ship parts: walled in by Helms or Floor Magnets he cannot dig through, while the
     same wall of stone goes (the control).
   5 The Stage Door: a game rule, on in GR_DEF for old worlds, unticked on Create New World. Off, the 10-minute clock
     stamps no door, tuning the compass stamps none and the compass does not offer one; a door already standing stays and
     is still listed, and a world saved inside Puppet Purgatory loads inside, so the run finishes. */
'use strict';
const boot=require('../lib/c_boot.js'),{ok,skip}=boot;
const fs=require('fs'),path=require('path');
const {FIX}=require('../lib/paths.js');
const V=boot({});
const step=boot.stepper(600000);
const doc=global.document,el=id=>doc.getElementById(id);
const HH=fs.readFileSync(boot.BUILD+'head.html','utf8');
/* run fn with Math.random fixed at v, counting the rolls */
function rolls(v,fn){const rnd=Math.random;let n=0;Math.random=()=>{n++;return v;};try{fn();}finally{Math.random=rnd;}return n;}

boot.run(async()=>{
  V.startNewWorld('cleanup','1337','s');Object.assign(V.GR,{mobSpawn:false,snail:false,jsc:0,ghosts:false,dayCycle:false});
  V.setTime(0.75);step(160);

  /* ===== 1. The Others ===== */
  const H=V.getHRR(),GR=V.GR;
  ok('GR_DEF has The Others on, so a world saved before the rule keeps them',V.GR_DEF().others===true);
  {const d=V.snapshot('cleanup');delete d.gr.others;GR.others=false;V.applySave(d);step(30);
    ok('a save with no others key loads with The Others on',GR.others===true);}
  ok('Create New World has a The Others box, unticked',/<input id="tr_others" type="checkbox">/.test(HH));
  {const b=el('tr_others');if(!b)skip('Create New World reads the box','no title DOM in this boot');
    else{GR.others=true;b.checked=false;V.grFromCreate();ok('Create New World with the box unticked turns The Others off',GR.others===false);
      b.checked=true;V.grFromCreate();ok('ticked, it turns them on',GR.others===true);}}
  ok('the Debug Menu lists the rule',V.GR_LABELS.some(r=>r[0]==='others'));

  GR.others=true;V.horrorReset();
  rolls(0,()=>V.tickHorror(0.05));
  ok('on: a blackout starts when the dice say so (the control)',H.muteT>0);
  V.horrorReset();GR.others=false;
  rolls(0,()=>V.tickHorror(0.05));
  ok('off: no blackout starts, whatever the dice say',H.muteT===0&&H.twin===null);
  {GR.others=true;V.horrorReset();const on=rolls(0.999,()=>V.tickHorror(0.05));GR.others=false;const off=rolls(0.999,()=>V.tickHorror(0.05));
    ok('off: the dice roll as often as with the rule on ('+on+' and '+off+')',on>0&&on===off);}
  /* underground at night, every event's gate: the twin needs the camera underground (ugT > 0.85), the notes need nothing */
  {const P=V.P,x=Math.floor(P.x),z=Math.floor(P.z),y=V.surfaceTop(x,z)-10,tst=el('toast');
    for(const yy of [y,y+1])V.setBlock(x,yy,z,V.B.AIR);
    GR.god=true;GR.others=false;P.x=x+0.5;P.z=z+0.5;P.y=y;P.vx=P.vy=P.vz=0;step(60);
    GR.others=true;V.horrorReset();if(tst)tst.textContent='';
    rolls(0,()=>V.tickHorror(0.05));
    ok('on, underground at night: the twin comes (the control)',!!H.twin);
    if(!tst)skip('the notes','no toast element in this boot');
    else ok('on: a note shows (the control)',tst.textContent.length>0);
    V.horrorReset();GR.others=false;if(tst)tst.textContent='';
    rolls(0,()=>V.tickHorror(0.05));
    ok('off, underground at night: no twin and no blackout, whatever the dice say',H.twin===null&&H.muteT===0);
    if(tst)ok('off: no note, whatever the dice say',tst.textContent==='');
    GR.god=false;}
  GR.others=true;V.horrorTwinSpawn();H.muteT=5;GR.others=false;
  rolls(0.999,()=>V.tickHorror(0.05));
  ok('off: a twin and a blackout under way end on the next tick',H.twin===null&&H.muteT===0);
  GR.others=true;V.horrorTwinSpawn();H.muteT=5;
  ok('the Debug Menu toggle turns it off and ends a twin and a blackout under way',V.grToggle('others')===false&&H.twin===null&&H.muteT===0);
  /* ===== 2. the Guilt Ghosts' lines ===== */
  {const L=V.GHOST_LINES;
    ok('twenty ghost lines, none about the Snail or the slow one',L.length===20&&!L.some(s=>/snail|slow one|closer/i.test(s)));
    ok('the two new lines are there',L.includes('I left you a review. One star. The star is also dead.')&&L.includes('Do you hear that? It is my mother. She is very disappointed in you.'));}

  /* ===== 3. jump scares in old worlds ===== */
  {const old=V.snapshot('cleanup');old.gr.jsc=40;delete old.gr.jscV;V.applySave(old);GR.mobSpawn=false;step(10);
    ok('a world saved before the cleanup with the slider at 40 loads with it at 0',GR.jsc===0&&GR.jscV===1);
    GR.jsc=60;const now=V.snapshot('cleanup');ok('its next save carries jscV',now.gr.jscV===1&&now.gr.jsc===60);
    V.applySave(now);step(10);ok('a slider raised after the cleanup stays raised (the opt-in)',GR.jsc===60);
    const d69=JSON.parse(fs.readFileSync(path.join(FIX,'saves','v69_over.json'),'utf8'));d69.gr=Object.assign({},d69.gr,{jsc:50});
    ok('the 6.9 fixture has no jscV (the rig)',!('jscV' in (JSON.parse(fs.readFileSync(path.join(FIX,'saves','v69_over.json'),'utf8')).gr||{})));
    V.applySave(d69);GR.mobSpawn=false;step(10);ok('a shipped 6.9 world with the slider at 50 loads with it at 0',GR.jsc===0);
    ok('grLoad with no rules at all gives the defaults, slider at 0',V.grLoad(null).jsc===0&&V.grLoad(null).jscV===1);
    {let r=null;try{r=[V.grLoad(5),V.grLoad('x')];}catch(e){r=null;}
      ok('corrupt saved rules (a number, a string) give the defaults instead of throwing',!!r&&r.every(o=>o.jsc===0&&o.others===true));}
    const ed=JSON.parse(JSON.stringify(old));ed.gr.jsc=70;delete ed.gr.jscV;await global.storage.set('vxw:jscold',JSON.stringify(ed));
    await V.tgrOpen('jscold');await V.tgrSave();
    const back=JSON.parse((await global.storage.get('vxw:jscold')).value);
    ok('the Load World rules editor applies it too (it never stamps jscV over a raised slider)',back.gr.jsc===0&&back.gr.jscV===1);}

  /* ===== 4. the Snail spares ship parts ===== */
  {const B=V.B;
    ok('he may not break the Helm or the Floor Magnet; stone and dirt yes, bedrock no',!V.snailBreakable(B.SHIP_HELM)&&!V.snailBreakable(B.SHIP_MAGNET)&&V.snailBreakable(B.STONE)&&V.snailBreakable(B.DIRT)&&!V.snailBreakable(B.BEDROCK));
    /* a bedrock corridor in the air, 3 wide and 3 high, the player at one end, the snail at the other, a 3x3 wall between */
    const run=(id)=>{const p=V.P,x0=Math.floor(p.x),z0=Math.floor(p.z),Y=60;
      for(let x=x0-2;x<=x0+12;x++)for(let z=z0-2;z<=z0+2;z++)for(let y=Y-1;y<=Y+3;y++){
        const side=z===z0-2||z===z0+2||y===Y-1||y===Y+3;V.setBlock(x,y,z,side?B.BEDROCK:B.AIR);}
      for(let z=z0-1;z<=z0+1;z++)for(let y=Y;y<=Y+2;y++)V.setBlock(x0+4,y,z,id);
      GR.god=true;GR.snail=true;p.x=x0+1.5;p.y=Y;p.z=z0+0.5;p.vx=p.vy=p.vz=0;
      let s=V.entities.find(e=>e.t==='esnail'&&!e.dead);if(!s){V.snailReset();step(2);s=V.entities.find(e=>e.t==='esnail'&&!e.dead);}
      if(!s)return null;s.x=x0+8.5;s.y=Y;s.z=z0+0.5;s.vx=s.vy=s.vz=0;s.blkT=0;
      for(let i=0;i<200;i++){p.x=x0+1.5;p.z=z0+0.5;p.vx=p.vz=0;step(1);}
      let left=0;for(let z=z0-1;z<=z0+1;z++)for(let y=Y;y<=Y+2;y++)if(V.getBlock(x0+4,y,z)===id)left++;
      return {left,sx:s.x-x0};};
    const st=run(B.STONE),hm=run(B.SHIP_HELM),mg=run(B.SHIP_MAGNET);
    if(!st)skip('the Snail corridor','no snail would spawn');
    else{ok('a stone wall in his way loses blocks (the control: '+st.left+' of 9 left)',st.left<9);
      ok('a wall of Helms stays whole, and he stays behind it ('+hm.left+' of 9)',hm.left===9&&hm.sx>4);
      ok('a wall of Floor Magnets stays whole ('+mg.left+' of 9)',mg.left===9&&mg.sx>4);}
    GR.snail=false;GR.god=false;for(const e of V.entities)if(e.t==='esnail')V.removeEnt(e);}

  /* ===== 5. the Stage Door ===== */
  {const C=V.pgCore?V.pgCore():null,MP=()=>V.getMP();
    ok('GR_DEF has the Stage Door on, so old worlds keep it',V.GR_DEF().stageDoor===true);
    ok('Create New World has a The Stage Door box, unticked',/<input id="tr_stageDoor" type="checkbox">/.test(HH));
    {const b=el('tr_stageDoor');if(b){GR.stageDoor=true;b.checked=false;V.grFromCreate();ok('Create New World with the box unticked turns it off',GR.stageDoor===false);}}
    if(!C||!V.mpSetPlayT)skip('the Stage Door rule','Puppet Purgatory is not in this boot');
    else{
      V.startNewWorld('cleanup5','1337','s');Object.assign(GR,{mobSpawn:false,snail:false,jsc:0,ghosts:false,others:false,stageDoor:false});step(60);
      const row=()=>C.CMP_DEFS.find(d=>d.k==='pdoor');
      ok('a new world has no door yet',MP().door===null);
      V.mpSetPlayT(600);step(3);
      ok('off: ten minutes of play stamp no door',MP().door===null);
      V.cmpSelect('pdoor');step(1);
      ok('off: tuning the compass to the Stage Door stamps none',MP().door===null);
      ok('off with no door: the compass does not offer it',!!row()&&row().hide()===true);
      V.openCmp();C.renderCmp();const html=(el('cmplist')||{}).innerHTML||'';C.closeCmp();
      ok('the compass list leaves it out',html.length>0&&!/Stage Door/.test(html)&&/Alien Village/.test(html));
      GR.stageDoor=true;step(3);
      ok('on: the waiting clock stamps the door (the control)',!!MP().door);
      const d0=MP().door;GR.stageDoor=false;step(30);
      ok('off with a door standing: it stays, and the compass still lists it',MP().door===d0&&V.getBlock(d0.x,d0.y,d0.z)===V.B.PG_DOOR&&row().hide()===false);
      const din=JSON.parse(fs.readFileSync(path.join(FIX,'saves','v69_purg_inside.json'),'utf8'));din.gr=Object.assign({},din.gr,{stageDoor:false});
      V.applySave(din);Object.assign(GR,{mobSpawn:false,snail:false});step(30);
      ok('a world saved inside Puppet Purgatory with the rule off loads inside: the run finishes',V.getDim()==='puppet'&&GR.stageDoor===false);}}

  {const d=JSON.parse(fs.readFileSync(path.join(FIX,'saves','v69_over.json'),'utf8'));GR.others=false;V.applySave(d);GR.mobSpawn=false;GR.snail=false;step(30);
    ok('a world saved by the shipped 6.9 loads with The Others on',GR.others===true);}
});
