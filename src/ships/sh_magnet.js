/* ---- Void Mode ships: the Floor Magnet (standing aboard) ---- */
/* sh_magnet.js: Phase 4 stage 5 (docs/VOID_MODE.md), the owner's answer (d1209-vm-gravity-aboard, d1209-vm-name-plate): a
   gravity plate block, the Floor Magnet, whose field switches the player into ship coordinates. Block 218 (B.SHIP_MAGNET).
   A ship with at least one Floor Magnet aboard has a field: its blocks' box, SHIP_MAG.pad blocks wider on each side and
   SHIP_MAG.above blocks taller (one block below). While the player stands in it, their move (updatePlayer, one line) is
   made in ship space with the game's own moveBody against the ship's grid, the world showing through every cell the grid
   leaves empty, and after the ships move (shipTick) the player keeps their place in ship space and turns with the ship.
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
/* the source the player moves against aboard, in ship space: the ship's own block in a cell, else the world's block there */
function shipAboardSrc(s){
  if(s.asrc)return s.asrc;
  const R=SHP_RIGID,g=s.grid;
  return s.asrc={get:(x,y,z)=>{const id=g.get(x,y,z);if(id!==B.AIR)return id;
    const p=R.toWorld(s.body,R.v3(x+0.5,y+0.5,z+0.5));return getBlock(Math.floor(p.x),Math.floor(p.y),Math.floor(p.z));},
    set:()=>{},chunk:()=>null};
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
  const qi={w:b.q.w,x:-b.q.x,y:-b.q.y,z:-b.q.z},v=R.qrot(qi,R.v3(P.vx,P.vy,P.vz));
  const e={x:hit.lp.x,y:hit.lp.y,z:hit.lp.z,hw:P.hw,h:P.h,vx:v.x,vy:v.y,vz:v.z,onGround:P.onGround,bsrc:shipAboardSrc(s)};
  moveBody(e,v.x*dt,v.y*dt,v.z*dt,P.sneak);
  const w=R.qrot(b.q,R.v3(e.vx,e.vy,e.vz)),p=R.toWorld(b,R.v3(e.x,e.y,e.z));
  P.x=p.x;P.y=p.y;P.z=p.z;P.vx=w.x;P.vy=w.y;P.vz=w.z;P.onGround=e.onGround;
  SHIPS.aboard={ship:s,lp:R.v3(e.x,e.y,e.z),x:p.x,y:p.y,z:p.z,hy};
  return true;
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
VOX_EX.push({SHIP_MAG,shipMagField,shipInField,shipAboardSrc,shipAboardFind,shipMoveAboard,shipAboardSeat,shipAboardLeave});
