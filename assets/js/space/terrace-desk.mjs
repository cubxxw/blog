// The desk, its chair and the computer are authored together in room metres.
// Pivot at the original desk's footprint so its feet stay on the floor.
const porto = {x:3.65,z:-2.5,yaw:0,scale:.79};
const nagawa = {x:5.85,z:.95,yaw:-Math.PI/2,scale:.76};

function frame(theme) {
  const desk=theme==='mountain'?nagawa:porto;
  const {x,z,yaw,scale}=desk;
  const nx=Math.sin(yaw),nz=Math.cos(yaw);
  // The expanded desktop sits in front of the keyboard, just before the
  // chair. Its world-space size and viewing distance come from screenFit.
  return {desk,nx,nz,x:x+nx*scale,y:1.89*scale,z:z+nz*scale};
}

export function mountWritingDesk({THREE,group,screen,theme}) {
  const {desk,x,y,z}=frame(theme);
  group.rotation.set(0,desk.yaw,0);
  group.scale.setScalar(desk.scale);
  const pivot=new THREE.Vector3(3.65,0,-2.5).multiplyScalar(desk.scale).applyQuaternion(group.quaternion);
  group.position.set(desk.x,0,desk.z).sub(pivot);
  group.updateMatrixWorld(true);
  // The screen is a sibling in the scene. Keep the live DOM and its scale.
  if(screen){
    screen.position.set(x,y,z);
    screen.rotation.set(0,desk.yaw,0);
    screen.updateMatrixWorld(true);
  }
}

export function deskPose(theme,fit) {
  const {desk,nx,nz,x,y,z}=frame(theme);
  return {x:x+nx*fit.distance,y,z:z+nz*fit.distance,yaw:desk.yaw,pitch:0,fov:38};
}
