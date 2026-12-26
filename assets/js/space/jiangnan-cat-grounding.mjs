// Only the room's load-bearing wood and rug participate. A paw spans the board
// joints; the narrow rounded rug edge still uses its real triangle surface.
export function createCatSupport({THREE,floor,rug}){
  floor.updateWorldMatrix(true,true);rug.updateWorldMatrix(true,true);
  const floorBounds=new THREE.Box3().setFromObject(floor),rugBounds=new THREE.Box3().setFromObject(rug);
  const inset=(rug.geometry.parameters.options?.bevelSize||0)*2;
  const rugTop={minX:rugBounds.min.x+inset,maxX:rugBounds.max.x-inset,minZ:rugBounds.min.z+inset,maxZ:rugBounds.max.z-inset};
  const floorY=floorBounds.max.y,rugY=rugBounds.max.y;
  const ray=new THREE.Raycaster(new THREE.Vector3(),new THREE.Vector3(0,-1,0),0,1);
  return {floorY,rugY,rugTop,sample(x,z){
    if(x<rugBounds.min.x||x>rugBounds.max.x||z<rugBounds.min.z||z>rugBounds.max.z)return floorY;
    if(x>=rugTop.minX&&x<=rugTop.maxX&&z>=rugTop.minZ&&z<=rugTop.maxZ)return rugY;
    ray.ray.origin.set(x,rugY+.1,z);return Math.max(floorY,ray.intersectObject(rug,false)[0]?.point.y??-Infinity);
  }};
}

// The cushion is static. Index its upward-facing triangles once, so each
// vertical paw sample only checks the triangles overlapping its floor cell.
export function createCushionSampler(THREE,mesh){
  mesh.updateWorldMatrix(true,false);
  const {position}=mesh.geometry.attributes,index=mesh.geometry.index;
  const points=Array.from({length:position.count},(_,i)=>new THREE.Vector3()
    .fromBufferAttribute(position,i).applyMatrix4(mesh.matrixWorld));
  const {min,max}=new THREE.Box3().setFromPoints(points);
  const size=16,cells=Array.from({length:size*size},()=>[]);
  const cell=(value,low,high)=>Math.min(size-1,Math.floor(size*(value-low)/(high-low)));
  const col=x=>cell(x,min.x,max.x),row=z=>cell(z,min.z,max.z);
  for(let i=0;i<index.count;i+=3){
    const a=points[index.getX(i)],b=points[index.getX(i+1)],c=points[index.getX(i+2)];
    const bx=b.x-a.x,bz=b.z-a.z,cx=c.x-a.x,cz=c.z-a.z;
    const det=bx*cz-bz*cx;
    if(det>=-1e-12)continue;
    const triangle={a,bx,bz,cx,cz,by:b.y-a.y,cy:c.y-a.y,inverse:1/det};
    const left=col(Math.min(a.x,b.x,c.x)),right=col(Math.max(a.x,b.x,c.x));
    const back=row(Math.min(a.z,b.z,c.z)),front=row(Math.max(a.z,b.z,c.z));
    for(let z=back;z<=front;z++)for(let x=left;x<=right;x++)cells[z*size+x].push(triangle);
  }
  return (x,z)=>{
    if(!(x>=min.x&&x<=max.x&&z>=min.z&&z<=max.z))return -Infinity;
    let top=-Infinity;
    for(const {a,bx,bz,cx,cz,by,cy,inverse} of cells[row(z)*size+col(x)]){
      const dx=x-a.x,dz=z-a.z;
      const b=(dx*cz-dz*cx)*inverse,c=(bx*dz-bz*dx)*inverse;
      if(b>=-1e-8&&c>=-1e-8&&b+c<=1+1e-8)top=Math.max(top,a.y+b*by+c*cy);
    }
    return top;
  };
}

// A single body offset deliberately retains the supplied rig's small front/rear
// sole mismatch. It does not move foot bones or claim an inverse-kinematics gait.
export function createCatGrounder({THREE,model,anchor,shadow,owned,support}){
  const levels=[support?.floorY,support?.rugY,...Object.values(support?.rugTop||{})];
  if(typeof support?.sample!=='function'||levels.length!==6||!levels.every(Number.isFinite))return null;
  let mesh;model.traverse(o=>{if(o.isSkinnedMesh&&!mesh)mesh=o;});if(!mesh)return null;
  anchor.updateMatrixWorld(true);mesh.skeleton.update();
  const point=new THREE.Vector3(),attributes=mesh.geometry.attributes,groups=[];
  const skin=(index,out)=>mesh.getVertexPosition(index,out).applyMatrix4(mesh.matrixWorld);
  for(const name of ['L_Foot','R_Foot','L_BFoot','R_BFoot']){
    const foot=model.getObjectByName(name);if(!foot)continue;
    const bones=new Set();foot.traverse(o=>{const i=mesh.skeleton.bones.indexOf(o);if(i>=0)bones.add(i);});
    const unique=new Map();
    for(let i=0;i<attributes.position.count;i++){
      let weight=0;for(let k=0;k<4;k++)if(bones.has(attributes.skinIndex.array[i*4+k]))weight+=attributes.skinWeight.array[i*4+k];
      if(weight<=.25)continue;
      const key=[...attributes.position.array.subarray(i*3,i*3+3),...attributes.skinIndex.array.subarray(i*4,i*4+4),...attributes.skinWeight.array.subarray(i*4,i*4+4)].join(':');
      if(!unique.has(key))unique.set(key,{index:i,position:new THREE.Vector3()});
    }
    const points=[...unique.values()];if(points.length)groups.push({points,baseline:Math.min(...points.map(p=>skin(p.index,point).y))});
  }
  if(!groups.length)return null;
  const rugMaterial=shadow.material.clone(),rugShadow=new THREE.Mesh(shadow.geometry,rugMaterial),bounds={...support.rugTop};
  rugShadow.name='cat-soft-shadow-rug';rugShadow.rotation.copy(shadow.rotation);anchor.add(rugShadow);owned.add(rugMaterial);
  rugMaterial.onBeforeCompile=shader=>{
    shader.uniforms.rugClip={value:new THREE.Vector4(bounds.minX,bounds.maxX,bounds.minZ,bounds.maxZ)};
    shader.vertexShader='varying vec2 vCatSupportXZ;\n'+shader.vertexShader;
    shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvCatSupportXZ=(modelMatrix*vec4(transformed,1.)).xz;');
    shader.fragmentShader='varying vec2 vCatSupportXZ;\nuniform vec4 rugClip;\n'+shader.fragmentShader;
    shader.fragmentShader=shader.fragmentShader.replace('#include <clipping_planes_fragment>','#include <clipping_planes_fragment>\nif(vCatSupportXZ.x<rugClip.x||vCatSupportXZ.x>rugClip.y||vCatSupportXZ.y<rugClip.z||vCatSupportXZ.y>rugClip.w)discard;');
  };
  rugMaterial.customProgramCacheKey=()=> 'cat-support-rug-clip-v1';
  rugShadow.onBeforeRender=()=>{rugMaterial.opacity=shadow.material.opacity;};
  shadow.geometry.computeBoundingBox();const size=shadow.geometry.boundingBox.getSize(new THREE.Vector3()),radius=Math.hypot(size.x,size.y)/2;
  let height=null,disposed=false;
  function reset(){if(!disposed)anchor.position.y=0;}
  function apply(dt=0,bob=0,resting=false){
    if(disposed)return;
    anchor.updateMatrixWorld(true);mesh.skeleton.update();let target=-Infinity;
    for(const g of groups){
      let minimum=Infinity;for(const p of g.points){skin(p.index,p.position);minimum=Math.min(minimum,p.position.y);}
      const lift=resting?0:Math.max(0,minimum-g.baseline-bob);
      for(const p of g.points){let surface;try{surface=support.sample(p.position.x,p.position.z);}catch{continue;}
        if(Number.isFinite(surface))target=Math.max(target,lift-p.position.y+surface);
      }
    }
    if(Number.isFinite(target))height=height===null||!(dt>0)?target:Math.max(THREE.MathUtils.lerp(height,target,1-Math.exp(-dt*10)),target);
    anchor.position.y=height??0;
    support.contact?.(anchor.position.x,anchor.position.z);
    shadow.position.y=support.floorY+.0002-anchor.position.y;rugShadow.position.y=support.rugY+.0002-anchor.position.y;
    rugShadow.visible=anchor.position.x+radius>bounds.minX&&anchor.position.x-radius<bounds.maxX&&anchor.position.z+radius>bounds.minZ&&anchor.position.z-radius<bounds.maxZ;
  }
  return {reset,apply,dispose(){reset();disposed=true;rugShadow.removeFromParent();rugShadow.onBeforeRender=null;support=null;groups.length=0;}};
}
