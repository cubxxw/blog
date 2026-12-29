// Room metres, before allowing for a visitor's body. The shared centre
// opening remains a straight path out onto the terrace.
const bounds=(minX,maxX,minZ,maxZ)=>({minX,maxX,minZ,maxZ});
const common=[
  bounds(-7.2,-6.65,-4.8,5.8),bounds(6.65,7.2,-4.8,5.8),
  bounds(-6.3,-3.675,-4.4,-1.1), // counter or tansu
  bounds(-6.45,-5.35,1.95,4.45), // window seat
  bounds(5.6,6.2,-3.92,-3.32), // floor plant
];
const porto=[
  bounds(-2.73,-1.51,-1.56,-.6), // radio stand
  bounds(-7,-1.05,-5.02,-4.29),bounds(1.05,7,-5.02,-4.29),
  bounds(-4.94,-3.76,-4.3,-4.03),bounds(3.76,4.94,-4.3,-4.03), // shutters
  bounds(-3.96,-2.38,.45,2.23),bounds(-2.30,-1.75,1.06,1.57), // banquette, bentwood chair
  bounds(-.78,.38,.82,1.98), // marble table
  bounds(2.42,4.88,-2.98,-2.02),bounds(3.42,3.88,-1.67,-1.23), // desk, chair
];
const nagawa=[
  bounds(.71,1.93,-1.25,-.31), // stereo cabinet
  bounds(-7,-1.05,-4.72,-4.11),bounds(1.05,7,-4.72,-4.11), // shoji and sill
  bounds(-3.315,-1.165,-4.30,-3.79), // cedar bookcase
  bounds(-3.96,-2.08,.15,2.47),bounds(-1.15,.75,.765,2.035), // tatami platforms
  bounds(2.32,4.21,-2.78,-1.18), // hearth and slate
  bounds(5.39,6.31,-.23,2.13),bounds(4.62,5.06,.73,1.17), // desk, chair
];
const coastRoom=[...common,...porto],snowRoom=[...common,...nagawa];
// The resident's route survives room changes, so every segment must be
// walkable in both layouts. Visitors only collide with the visible room.
export const WORLD_COLLIDERS=Object.freeze([...common,...porto,...nagawa]);
const visitorRadius=.22;
const overlaps=(x,z,b)=>x>b.minX-visitorRadius&&x<b.maxX+visitorRadius&&z>b.minZ-visitorRadius&&z<b.maxZ+visitorRadius;

function clearLanding(position,colliders){
  const {x,z}=position;
  if(!colliders.some(b=>overlaps(x,z,b)))return position;
  // A room switch can put us inside the new furniture. Find the nearest
  // free edge or corner on the same side of the window, even where two
  // pieces meet. Never push the reader through the wall onto the deck.
  const xs=[x],zs=[z];
  for(const b of colliders){
    xs.push(b.minX-visitorRadius,b.maxX+visitorRadius);
    zs.push(b.minZ-visitorRadius,b.maxZ+visitorRadius);
  }
  let best=position,distance=Infinity;
  for(const u of xs)for(const v of zs){
    if(Math.abs(u)>6.4||v>9||v< -11||(v< -4.5)!==(z< -4.5))continue;
    const d=(x-u)**2+(z-v)**2;
    if(d<distance&&!colliders.some(b=>overlaps(u,v,b))){
      best={...position,x:u,z:v};distance=d;
    }
  }
  return best;
}

export function cafeWalk(theme,position,yaw,input,seconds) {
  const colliders=theme==='mountain'?snowRoom:coastRoom;
  return stepWalk(clearLanding(position,colliders),yaw,input,seconds,colliders);
}

export function stepWalk(position,yaw,input,seconds,colliders=WORLD_COLLIDERS) {
  let f=input.forward||0,r=input.right||0; const length=Math.hypot(f,r);
  if(!length)return {...position}; f/=length;r/=length;
  const distance=Math.min(Math.max(seconds,0),.04)*2.4;
  const dx=(-Math.sin(yaw)*f+Math.cos(yaw)*r)*distance;
  const dz=(-Math.cos(yaw)*f-Math.sin(yaw)*r)*distance;
  const clear=(x,z)=>!colliders.some(b=>overlaps(x,z,b));
  let x=Math.max(-6.4,Math.min(6.4,position.x+dx)),z=position.z;
  if(!clear(x,z))x=position.x;
  const nextZ=Math.max(-11.5,Math.min(9,position.z+dz));
  if(clear(x,nextZ))z=nextZ;
  return {x,z};
}
export function travelPose(a,b,progress) {
  if(progress<=0)return {...a};if(progress>=1)return {...b};
  const t=progress*progress*(3-2*progress), out={};
  for(const key of ['x','y','z','pitch','fov'])out[key]=a[key]+(b[key]-a[key])*t;
  const delta=Math.atan2(Math.sin(b.yaw-a.yaw),Math.cos(b.yaw-a.yaw));
  out.yaw=a.yaw+delta*t;return out;
}
export function screenFit({width,height}) {
  const scale=Math.min(3.1/width,1.8/height),visibleFraction=.82;
  const distance=(height*scale)/(2*Math.tan(38*Math.PI/360)*visibleFraction);
  return {scale,distance,visibleFraction};
}
