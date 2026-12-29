import * as THREE from 'three';

// Square parts still share the room’s unit cube for instancing.
export function joinery({box,mesh,geo}){
  return (p,x,y,z,w,h,d,m,r)=>{
    if(!r)return box(x,y,z,w,h,d,m,p);
    const geometry=geo(new THREE.BoxGeometry(w,h,d,4,4,4));
    const {position:pos,normal:n}=geometry.attributes;
    const edge=new THREE.Vector3(w/2-r,h/2-r,d/2-r),lo=edge.clone().negate();
    const a=new THREE.Vector3(),b=new THREE.Vector3();
    for(let i=0;i<pos.count;i++){
      a.fromBufferAttribute(pos,i);
      // Place the inner edge loops one radius from the outside. This keeps
      // both the grain and the bevel straight even on long, thin boards.
      for(const k of ['x','y','z']){
        const half=edge[k]+r, t=Math.round(2*a[k]/half);
        a[k]=Math.abs(t)===2?Math.sign(t)*half:t*edge[k];
      }
      b.copy(a).clamp(lo,edge);a.sub(b).normalize();
      n.setXYZ(i,a.x,a.y,a.z);b.addScaledVector(a,r);pos.setXYZ(i,b.x,b.y,b.z);
    }
    return mesh(geometry,m,x,y,z,p);
  };
}
