/* p0_doorsite.js (purgatory group): the Stage Door never carves a build. The door site check looked only at the ground's
   flatness, water, villages and the other structures, so a low build (a wall, a farm, a bot's hut) on flat ground passed,
   and the stamp's carve (11 x 6 x 4 around the wall) cleared it. Now a site whose carve holds a placed block (a non-air
   edit) is refused, and the carve itself leaves placed blocks standing, so a forced site (the Debug button, the last
   resort) keeps them too. Covers: a site with a build is refused and accepted again once the build is gone; the stamped
   door goes elsewhere and the build stands; the Debug button's site 7 m ahead keeps a build in its carve. */
'use strict';
const boot=require('../lib/pg_boot.js'),{ok,skip}=boot;
const V=boot({});
const step=boot.stepper(500000),B=V.B;
const MP=()=>V.getMP();
const at=(s,i,j)=>{const r=[s.f[1],-s.f[0]];return [s.x+r[0]*i+s.f[0]*j,s.z+r[1]*i+s.f[1]*j];};
/* a 3-wide, 2-high build at offset (i, j) from a site, on its floor */
function build(s,i,j,id){const out=[];for(let k=0;k<3;k++){const [x,z]=at(s,i,j+k*Math.sign(j||1));
  for(let yy=s.y;yy<=s.y+1;yy++){V.setBlock(x,yy,z,id);out.push([x,yy,z,id]);}}return out;}
const stands=bs=>bs.every(([x,y,z,id])=>V.getBlock(x,y,z)===id);

boot.run(async()=>{
  boot.world(V,'pgsite','1337',step);
  /* a checked site on this hilly seed, faced from the south: the player stands 60 m behind it, looking north (yaw 0), so it is
     the finder's first candidate (dist 60) and its wall faces him (f = [0, 1]) */
  const P0=V.P,f=[0,1];let site=null;
  for(let dx=-200;dx<=200&&!site;dx+=10)for(let dz=-200;dz<=200&&!site;dz+=10){const x=Math.floor(P0.x)+dx,z=Math.floor(P0.z)+dz;
    V.forceChunksNear(x,z);V.forceChunksNear(x,z+60);const r=V.mpDoorSiteOK(x,z,f);if(r)site={x,y:r.y,z,f};}
  if(!site){skip('the door site checks','no checked site on this seed');return;}
  const P=V.P;P.x=site.x+0.5;P.z=site.z+60.5;P.y=V.surfaceTop(site.x,site.z+60)+1.05;P.vx=P.vy=P.vz=0;P.yaw=0;P.pitch=0;step(25);P.yaw=0;
  {const s=V.mpFindDoorSite();ok('the finder picks the site first (the rig)',!!s&&s.x===site.x&&s.z===site.z&&!s.last);}
  /* i=5 lies outside the 9 x 7 flatness footprint but inside the carve: the gap that let builds be carved */
  const bs=build(site,5,1,B.PLANK_O);
  ok('every block of the build is placed',stands(bs));
  ok('a site whose carve holds a build is refused',V.mpDoorSiteOK(site.x,site.z,site.f)===null);
  for(const [x,y,z] of bs)V.setBlock(x,y,z,B.AIR);
  {const r=V.mpDoorSiteOK(site.x,site.z,site.f);ok('the same site is accepted once the build is gone (air edits do not count)',!!r&&r.y===site.y);}
  for(const [x,y,z,id] of bs)V.setBlock(x,y,z,id);
  V.mpStampDoor();const d=MP().door;
  ok('the stamped door goes elsewhere',!!d&&(d.x!==site.x||d.z!==site.z)&&V.getBlock(d.x,d.y,d.z)===B.PG_DOOR);
  ok('the build stands after the door is stamped',stands(bs));
  /* the Debug button moves the door 7 m ahead with no site check: its carve keeps a build */
  const fw=[-Math.sin(P.yaw),-Math.cos(P.yaw)],hx=Math.floor(P.x+fw[0]*7),hz=Math.floor(P.z+fw[1]*7);
  const snap=(dx,dz)=>Math.abs(dx)>=Math.abs(dz)?[dx>=0?1:-1,0]:[0,dz>=0?1:-1];   /* mpSnapF */
  V.forceChunksNear(hx,hz);const hs={x:hx,z:hz,y:V.surfaceTop(hx,hz)+1,f:snap(P.x-hx,P.z-hz)};
  const hb=build(hs,-5,2,B.COBBLE);
  V.mpDoorHere();const d2=MP().door;
  ok('the Debug button moves the door 7 m ahead and its carve leaves the build standing',!!d2&&d2.x===hx&&d2.z===hz&&stands(hb));
});
