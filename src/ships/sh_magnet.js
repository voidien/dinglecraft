/* ---- Void Mode ships: the Floor Magnet (standing aboard) ---- */
/* sh_magnet.js: Phase 4 stage 5 (docs/VOID_MODE.md), the owner's answer (d1209-vm-gravity-aboard, d1209-vm-name-plate): a
   gravity plate block, the Floor Magnet, whose field switches the player into ship coordinates. Block 218 (B.SHIP_MAGNET).
   A ship with at least one Floor Magnet aboard has a field: its blocks' box, SHIP_MAG.pad blocks wider on each side and
   SHIP_MAG.above blocks taller (one block below). While the player stands in it, their move (updatePlayer, one line) is
   made in two passes of the game's own moveBody: in ship space against the ship's grid, then that move in world space
   against the world's blocks (so the ground beside a turned ship is the world's own). After the ships move (shipTick)
   the player keeps their place in ship space and turns with the ship.
   Their velocity in the field is their own, the ship's taken off on the way in and given back on the way out. A pilot can
   let go of the Helm anywhere over a ship with a Floor Magnet. No recipe yet: creative only. Its two tiles register at
   boot after the Helm's (shipTiles), seeded by name. */
B.SHIP_MAGNET=218;
const SHIP_MAG={pad:2,above:3,tiles:['sh_mag_t','sh_mag_s']};
function shipMagPlate(c,R){fillN(c,R,'#5a6068',.07);c.fillStyle=shade('#5a6068',-.3);c.fillRect(0,0,16,1);c.fillRect(0,15,16,1);c.fillRect(0,0,1,16);c.fillRect(15,0,1,16);
  c.fillStyle='#9aa2ac';for(const [x,y] of [[2,2],[13,2],[2,13],[13,13]])c.fillRect(x,y,1,1);}
Object.assign(SHIP_TDEF,{
  sh_mag_s:(c,R)=>{shipMagPlate(c,R);c.fillStyle='#3a3f46';c.fillRect(1,6,14,4);c.fillStyle='#c23a30';c.fillRect(3,7,10,2);},
  sh_mag_t:(c,R)=>{shipMagPlate(c,R);const r='#c23a30',d='#7e2018',s='#d8dde2';
    c.fillStyle=r;c.fillRect(4,4,3,7);c.fillRect(9,4,3,7);c.fillRect(4,9,8,3);c.fillStyle=d;c.fillRect(6,9,4,1);
    c.fillStyle=s;c.fillRect(4,3,3,2);c.fillRect(9,3,3,2);}
});
def(B.SHIP_MAGNET,{name:'Floor Magnet',tiles:{top:'sh_mag_t',side:'sh_mag_s',bot:'sh_mag_s'},hard:3,toolClass:'pick'});
/* a ship's field, worked out once (a ship's blocks do not change yet): {mags, lo, hi} in grid coordinates, or mags 0 */
function shipMagField(s){
  if(s.fld)return s.fld;
  let mags=0;const lo=[1e9,1e9,1e9],hi=[-1e9,-1e9,-1e9];
  for(const c of s.grid.chunks.values())for(let lx=0;lx<CH;lx++)for(let y=0;y<WH;y++)for(let lz=0;lz<CH;lz++){const id=c.bl[bidx(lx,y,lz)];
    if(id===B.AIR)continue;if(id===B.SHIP_MAGNET)mags++;const p=[c.cx*CH+lx,y,c.cz*CH+lz];
    for(let a=0;a<3;a++){if(p[a]<lo[a])lo[a]=p[a];if(p[a]+1>hi[a])hi[a]=p[a]+1;}}
  const M=SHIP_MAG;
  return s.fld={mags,lo:[lo[0]-M.pad,lo[1]-1,lo[2]-M.pad],hi:[hi[0]+M.pad,hi[1]+M.above,hi[2]+M.pad]};
}
function shipYawStep(a,b){let d=b-a;d-=Math.round(d/(Math.PI*2))*Math.PI*2;return d;}
function shipInField(f,p){return p.x>=f.lo[0]&&p.x<=f.hi[0]&&p.y>=f.lo[1]&&p.y<=f.hi[1]&&p.z>=f.lo[2]&&p.z<=f.hi[2];}
/* the source of the move's first pass aboard, in ship space: the ship's own blocks only (the world has its own pass) */
function shipAboardSrc(s){
  if(s.asrc)return s.asrc;
  const g=s.grid;
  return s.asrc={get:(x,y,z)=>g.get(x,y,z),set:()=>{},chunk:()=>null};
}
/* the ship whose field holds the player (the one they are aboard first), with their place in its grid: aboard and not moved
   by anything else since, their place is the one kept (so a ship set somewhere between frames still carries them) */
function shipAboardFind(){
  const R=SHP_RIGID,pt=R.v3(P.x,P.y,P.z),A=SHIPS.aboard,list=A?[A.ship,...SHIPS.list.filter(s=>s!==A.ship)]:SHIPS.list;
  for(const s of list){if(s.dim!==DIM||!SHIPS.list.includes(s))continue;const f=shipMagField(s);if(!f.mags)continue;
    const kept=A&&A.ship===s&&P.x===A.x&&P.y===A.y&&P.z===A.z,lp=kept?A.lp:R.toShip(s.body,pt);if(shipInField(f,lp))return {s,lp};}
  return null;
}
/* leaving the field: the ship's velocity is given back */
function shipAboardLeave(){const A=SHIPS.aboard;if(!A)return;const v=A.ship.body.v;SHIPS.aboard=null;
  if(P&&!P.ride){P.vx+=v.x;P.vy+=v.y;P.vz+=v.z;}}
/* updatePlayer's move, aboard: false (nothing done) outside every field, so the world move runs as before */
function shipMoveAboard(dt){
  if(!SHIPS.list.length||P.ride){SHIPS.aboard=null;return false;}
  const hit=shipAboardFind();
  if(!hit){shipAboardLeave();return false;}
  const R=SHP_RIGID,s=hit.s,b=s.body;
  const hy=shipHeading(b.q),A=SHIPS.aboard;
  if(!A||A.ship!==s){shipAboardLeave();P.vx-=b.v.x;P.vy-=b.v.y;P.vz-=b.v.z;}
  else P.yaw+=shipYawStep(A.hy,hy);   /* a turn the seat has not seen yet (the ship set between frames) */
  const qi={w:b.q.w,x:-b.q.x,y:-b.q.y,z:-b.q.z},v=R.qrot(qi,R.v3(P.vx,P.vy,P.vz)),p0=R.toWorld(b,hit.lp);
  /* pass 1, ship space: the ship's own blocks. Sneaking holds the player on whichever they stand on: the ship (here) or
     the world (pass 2) */
  const e={x:hit.lp.x,y:hit.lp.y,z:hit.lp.z,hw:P.hw,h:P.h,vx:v.x,vy:v.y,vz:v.z,onGround:P.onGround,bsrc:shipAboardSrc(s)};
  const w={x:p0.x,y:p0.y,z:p0.z,hw:P.hw,h:P.h,vx:0,vy:0,vz:0,onGround:P.onGround};
  const onShip=supported(e),onWorld=supported(w);
  moveBody(e,v.x*dt,v.y*dt,v.z*dt,P.sneak&&!onWorld);
  /* pass 2, world space: that move against the world's blocks */
  const d=R.qrot(b.q,R.v3(e.x-hit.lp.x,e.y-hit.lp.y,e.z-hit.lp.z)),wv=R.qrot(b.q,R.v3(e.vx,e.vy,e.vz));
  w.vx=wv.x;w.vy=wv.y;w.vz=wv.z;
  moveBody(w,d.x,d.y,d.z,P.sneak&&!onShip);
  P.x=w.x;P.y=w.y;P.z=w.z;P.vx=w.vx;P.vy=w.vy;P.vz=w.vz;P.onGround=e.onGround||w.onGround;
  SHIPS.aboard={ship:s,lp:R.toShip(b,R.v3(w.x,w.y,w.z)),x:w.x,y:w.y,z:w.z,hy};
  return true;
}
/* a load (applySave, last): a player saved standing in a ship's field is aboard it from the first frame, so the ship carries
   them at once and its velocity is not taken off theirs (the save keeps none: they were still against the deck) */
function shipAboardResume(){
  SHIPS.aboard=null;if(!SHIPS.list.length||!P||P.dead||P.ride)return;
  const hit=shipAboardFind();if(!hit)return;
  SHIPS.aboard={ship:hit.s,lp:hit.lp,x:P.x,y:P.y,z:P.z,hy:shipHeading(hit.s.body.q)};
}
/* the block d below the player's feet (updatePlayer: soul sand, ice, a trampoline): aboard and not moved since, the ship's
   own block there first, so a deck's blocks work underfoot as the ground's do; else the world's (src: srcGet's) */
function shipFootGet(src,d){
  const A=SHIPS.aboard;
  if(A&&P&&A.ship.dim===DIM&&SHIPS.list.includes(A.ship)&&P.x===A.x&&P.y===A.y&&P.z===A.z){
    const l=A.lp,id=A.ship.grid.get(Math.floor(l.x),Math.floor(l.y-d),Math.floor(l.z));if(id!==B.AIR)return id;}
  return srcGet(src,Math.floor(P.x),Math.floor(P.y-d),Math.floor(P.z));
}
/* after the ships move: the player aboard keeps their place in ship space and turns with the ship. Anything else that
   moved the player since their own move (a teleport, a dimension change, a ride) ends it */
function shipAboardSeat(){
  const A=SHIPS.aboard;if(!A)return;
  if(!P||P.dead||P.ride||A.ship.dim!==DIM||!SHIPS.list.includes(A.ship)||Math.abs(P.x-A.x)+Math.abs(P.y-A.y)+Math.abs(P.z-A.z)>1e-9){
    if(P&&P.ride)SHIPS.aboard=null;else shipAboardLeave();return;}
  const R=SHP_RIGID,b=A.ship.body,p=R.toWorld(b,A.lp),hy=shipHeading(b.q);
  P.yaw+=shipYawStep(A.hy,hy);A.hy=hy;
  P.x=A.x=p.x;P.y=A.y=p.y;P.z=A.z=p.z;
  updateCamera();
}
VOX_EX.push({SHIP_MAG,shipMagField,shipInField,shipAboardSrc,shipAboardFind,shipMoveAboard,shipAboardSeat,shipAboardLeave,shipFootGet,shipAboardResume});
