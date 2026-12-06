import * as THREE from 'three';
import {DecalGeometry} from './gear-decal-geometry.js';

// All dimensions are millimetres in the camera's canonical model coordinates.
// These are ink footprints, not geometry for additional button caps or plates.
function markingSpecifications(measurements) {
  const rear = [
    ['C3',4.0,2.0,1.85], ['MENU',7.3,2.0,1.85],
    ['C1',3.6,2.0,1.85], ['AF-ON',6.0,2.0,1.75],
    ['AEL',4.2,2.0,1.75], ['Fn',3.3,2.0,1.85],
    ['DISP',5.5,1.9,1.65], ['ISO',2.8,1.8,1.55],
    ['C4',2.9,1.8,1.55], ['play',3.4,3.0,0], ['delete',3.9,4.0,0]
  ];
  return rear.map(([text,width,height,fontSize]) => {
    const center = [...measurements.rearMarkings[text].mm];
    if (text === 'DISP') center[1] += .65;
    return {text,width,height,fontSize,center,depth:1.7,
      normal:[0,0,-1],u:[-1,0,0],v:[0,1,0]};
  }).concat([{
    text:'drive',width:3.1,height:6.0,fontSize:0,
    center:[-21.5,-21.5,-26.28],depth:2.8,
    normal:[0,0,-1],u:[-1,0,0],v:[0,1,0]
  },{
    text:'OPEN',width:9.5,height:5.1,fontSize:2.65,
    center:[-59.70,-13.4,-8.2],depth:1.0,
    // Text reads downwards on the grip side, as on the product photograph.
    normal:[-1,0,0],u:[0,-1,0],v:[0,0,1]
  }]);
}

function bodyRelativeMatrix(mesh, body) {
  // Do not include root's later viewer-centering translation. This also works
  // while the incoming full-detail body has not yet been attached to root.
  const chain = [];
  for (let node=mesh; node; node=node.parent) {
    if (node.matrixAutoUpdate) node.updateMatrix();
    chain.push(node.matrix);
    if (node === body) break;
  }
  const result = new THREE.Matrix4();
  for (let i=chain.length-1;i>=0;i--) result.multiply(chain[i]);
  return result;
}

/** Build conforming surface patches without Canvas or WebGL (also used for QA). */
export function buildMarkSurfaces(body, measurements) {
  const started = performance.now();
  const specs = markingSpecifications(measurements);
  const buckets = specs.map(() => ({positions:[],normals:[]}));
  const stats = {labels:specs.length,sourceTriangles:0,candidateTriangles:0,
    decalTriangles:0,missing:[],offsetMm:.015,buildMs:0};
  const vec = new THREE.Vector3(), normal = new THREE.Vector3();
  const min = new THREE.Vector3(), max = new THREE.Vector3();
  const boxes = specs.map(spec => {
    const half = spec.text === 'OPEN'
      ? [spec.depth/2,spec.width/2,spec.height/2]
      : [spec.width/2,spec.height/2,spec.depth/2];
    return spec.center.map((v,i) => [v-half[i],v+half[i]]);
  });
  body.traverse(object => {
    if (!object.isMesh || !object.geometry?.attributes.position) return;
    const geometry = object.geometry, position = geometry.attributes.position;
    const sourceNormal = geometry.attributes.normal, index = geometry.index;
    const matrix = bodyRelativeMatrix(object,body);
    const normalMatrix = new THREE.Matrix3().getNormalMatrix(matrix);
    // Transform positions once per mesh. Avoid 12 full-mesh raycasts or running
    // the decal clipper on millions of triangles for each tiny piece of ink.
    const world = new Float32Array(position.count*3);
    for (let i=0;i<position.count;i++) {
      vec.fromBufferAttribute(position,i).applyMatrix4(matrix);
      world[i*3]=vec.x;world[i*3+1]=vec.y;world[i*3+2]=vec.z;
    }
    const count = index ? index.count : position.count;
    stats.sourceTriangles += count/3;
    for (let i=0;i<count;i+=3) {
      const a=index?index.getX(i):i, b=index?index.getX(i+1):i+1,
        c=index?index.getX(i+2):i+2;
      const ia=a*3,ib=b*3,ic=c*3;
      min.set(Math.min(world[ia],world[ib],world[ic]),
        Math.min(world[ia+1],world[ib+1],world[ic+1]),
        Math.min(world[ia+2],world[ib+2],world[ic+2]));
      max.set(Math.max(world[ia],world[ib],world[ic]),
        Math.max(world[ia+1],world[ib+1],world[ic+1]),
        Math.max(world[ia+2],world[ib+2],world[ic+2]));
      // Most of the camera is neither the rear print region nor the grip latch.
      if (!(max.z<-24.2&&max.y>-40&&min.y<21&&max.x>-54&&min.x<53)
          && !(min.x<-59.1&&max.y>-19&&min.y<-8&&max.z>-11&&min.z<-5)) continue;
      for (let j=0;j<specs.length;j++) {
        const box=boxes[j];
        if (max.x<box[0][0]||min.x>box[0][1]||max.y<box[1][0]
            ||min.y>box[1][1]||max.z<box[2][0]||min.z>box[2][1]) continue;
        const spec=specs[j], bucket=buckets[j];
        let dot=0;
        if (sourceNormal) {
          for (const vertex of [a,b,c]) {
            normal.fromBufferAttribute(sourceNormal,vertex).applyNormalMatrix(normalMatrix);
            dot+=normal.x*spec.normal[0]+normal.y*spec.normal[1]+normal.z*spec.normal[2];
          }
        } else {
          const ab=new THREE.Vector3(world[ib]-world[ia],world[ib+1]-world[ia+1],world[ib+2]-world[ia+2]);
          const ac=new THREE.Vector3(world[ic]-world[ia],world[ic+1]-world[ia+1],world[ic+2]-world[ia+2]);
          normal.crossVectors(ab,ac).normalize();
          dot=3*(normal.x*spec.normal[0]+normal.y*spec.normal[1]+normal.z*spec.normal[2]);
        }
        if (dot<.7) continue;
        stats.candidateTriangles++;
        for (const vertex of [a,b,c]) {
          const p=vertex*3;
          bucket.positions.push(world[p],world[p+1],world[p+2]);
          if (sourceNormal) normal.fromBufferAttribute(sourceNormal,vertex).applyNormalMatrix(normalMatrix);
          bucket.normals.push(normal.x,normal.y,normal.z);
        }
      }
    }
  });
  const geometries = specs.map((spec,i) => {
    const bucket=buckets[i], subset=new THREE.BufferGeometry();
    subset.setAttribute('position',new THREE.Float32BufferAttribute(bucket.positions,3));
    subset.setAttribute('normal',new THREE.Float32BufferAttribute(bucket.normals,3));
    const dummy=new THREE.Mesh(subset);dummy.matrixAutoUpdate=false;
    const basis=new THREE.Matrix4().makeBasis(new THREE.Vector3(...spec.u),
      new THREE.Vector3(...spec.v),new THREE.Vector3(...spec.normal));
    const rotation=new THREE.Euler().setFromRotationMatrix(basis);
    const decal=new DecalGeometry(dummy,new THREE.Vector3(...spec.center),rotation,
      new THREE.Vector3(spec.width,spec.height,spec.depth));
    subset.dispose();
    const p=decal.attributes.position,n=decal.attributes.normal;
    for (let k=0;k<p.count;k++) {
      normal.fromBufferAttribute(n,k).normalize();
      p.setXYZ(k,p.getX(k)+normal.x*.015,p.getY(k)+normal.y*.015,p.getZ(k)+normal.z*.015);
    }
    p.needsUpdate=true;decal.computeBoundingBox();decal.computeBoundingSphere();
    stats.decalTriangles+=p.count/3;
    if (!p.count) stats.missing.push(spec.text);
    return decal;
  });
  stats.buildMs=Math.round(performance.now()-started);
  return {specs,geometries,stats};
}

function paintMark(context,spec) {
  const c=context;
  c.fillStyle=c.strokeStyle='#e8e9e5';c.lineCap='round';c.lineJoin='round';
  if (spec.text==='play') {
    c.lineWidth=.15;c.strokeRect(-1.10,-.76,2.2,1.52);
    c.beginPath();c.moveTo(-.38,-.46);c.lineTo(.54,0);c.lineTo(-.38,.46);c.closePath();c.fill();
  } else if (spec.text==='delete') {
    c.scale(1.4,1.4);
    c.lineWidth=.14;c.strokeRect(-.65,-.55,1.30,1.52);
    c.beginPath();c.moveTo(-.85,-.76);c.lineTo(.85,-.76);
    c.moveTo(-.35,-.96);c.lineTo(.35,-.96);
    for(const x of [-.23,.23]){c.moveTo(x,-.27);c.lineTo(x,.71);}c.stroke();
  } else if (spec.text==='drive') {
    c.scale(1.2,1.2);
    c.lineWidth=.18;
    c.beginPath();c.arc(0,-1.37,.83,-Math.PI*.80,Math.PI*.77);c.stroke();
    c.beginPath();c.moveTo(-.59,-2.12);c.lineTo(-.77,-1.68);c.lineTo(-.31,-1.70);
    c.moveTo(0,-1.92);c.lineTo(0,-1.37);c.lineTo(.38,-1.12);c.stroke();
    c.lineWidth=.17;
    c.strokeRect(-.74,.76,1.30,1.10);
    c.beginPath();c.moveTo(-.39,1.96);c.lineTo(.82,1.96);c.lineTo(.82,.99);c.stroke();
  } else {
    c.font=`500 ${spec.fontSize}px Arial, sans-serif`;
    c.textAlign='center';c.textBaseline='middle';
    if (spec.text==='OPEN') {
      c.fillText('OPEN',0,-.85);c.lineWidth=.23;
      c.beginPath();c.moveTo(-3.45,1.08);c.lineTo(3.40,1.08);c.lineTo(3.40,2.05);
      c.moveTo(2.96,1.62);c.lineTo(3.40,2.05);c.lineTo(3.84,1.62);c.stroke();
    } else c.fillText(spec.text,0,.05);
  }
}

/** Add a single transparent ink mesh fitted to the current LOD's own surface. */
export function addConformingMarks(root,body,measurements,resources) {
  const {specs,geometries,stats}=buildMarkSurfaces(body,measurements);
  const columns=4,rows=Math.ceil(specs.length/columns),cellWidth=512,cellHeight=256;
  const canvas=document.createElement('canvas');canvas.width=columns*cellWidth;canvas.height=rows*cellHeight;
  const context=canvas.getContext('2d');
  const positions=[],normals=[],uvs=[];
  for (let i=0;i<specs.length;i++) {
    const spec=specs[i],col=i%columns,row=Math.floor(i/columns),geometry=geometries[i];
    context.save();context.translate((col+.5)*cellWidth,(row+.5)*cellHeight);
    context.scale(cellWidth/spec.width,cellHeight/spec.height);paintMark(context,spec);context.restore();
    const p=geometry.attributes.position,n=geometry.attributes.normal,uv=geometry.attributes.uv;
    for (let j=0;j<p.count;j++) {
      positions.push(p.getX(j),p.getY(j),p.getZ(j));normals.push(n.getX(j),n.getY(j),n.getZ(j));
      uvs.push((col+uv.getX(j))/columns,(rows-1-row+uv.getY(j))/rows);
    }
    geometry.dispose();
  }
  const texture=new THREE.CanvasTexture(canvas);texture.colorSpace=THREE.SRGBColorSpace;texture.anisotropy=8;
  const material=new THREE.MeshStandardMaterial({map:texture,transparent:true,
    alphaTest:.02,depthWrite:false,roughness:.83,metalness:0,
    polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1});
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  geometry.setAttribute('normal',new THREE.Float32BufferAttribute(normals,3));
  geometry.setAttribute('uv',new THREE.Float32BufferAttribute(uvs,2));
  geometry.computeBoundingBox();geometry.computeBoundingSphere();
  const group=new THREE.Group();group.name='Flush reference ink on existing camera surfaces';
  const ink=new THREE.Mesh(geometry,material);ink.name='Conforming button legends and OPEN arrow';
  ink.castShadow=false;ink.receiveShadow=true;group.add(ink);root.add(group);
  group.userData={markings:specs.map(s=>({text:s.text,center:s.center,width:s.width,height:s.height})),...stats};
  resources?.geometries?.add(geometry);resources?.materials?.add(material);resources?.textures?.add(texture);
  let disposed=false;
  return {group,stats,dispose(){
    if(disposed)return;disposed=true;group.removeFromParent();geometry.dispose();material.dispose();texture.dispose();
    resources?.geometries?.delete(geometry);resources?.materials?.delete(material);resources?.textures?.delete(texture);
  }};
}

function relativeToRoot(object,root){
 const chain=[];
 for(let node=object;node&&node!==root;node=node.parent){
  if(node.matrixAutoUpdate)node.updateMatrix();chain.push(node.matrix);
 }
 const matrix=new THREE.Matrix4();
 for(let i=chain.length-1;i>=0;i--)matrix.multiply(chain[i]);
 return matrix;
}

/** Project every free body/metal legend onto its own actual supporting triangles.
 * Pure geometry entry point allows contact and normals to be audited without WebGL.
 */
export function buildManualMarkSurfaces(root,resources){
 const start=performance.now(),specs=[];
 root.traverse(object=>{
  const mark=object.userData?.projectedLabel;if(!mark)return;
  const matrix=relativeToRoot(object,root),rotation=new THREE.Matrix3().getNormalMatrix(matrix);
  const center=new THREE.Vector3().setFromMatrixPosition(matrix);
  const normal=new THREE.Vector3(0,0,1).applyMatrix3(rotation).normalize();
  const u=new THREE.Vector3(1,0,0).transformDirection(matrix),v=new THREE.Vector3(0,1,0).transformDirection(matrix);
  const support=mark.support==='body'?null:object.parent;
  const bounds=new THREE.Box3(),corner=new THREE.Vector3();
  for(const x of [-1,1])for(const y of [-1,1])for(const z of [-1,1]){
   corner.copy(center).addScaledVector(u,x*mark.width/2).addScaledVector(v,y*mark.height/2).addScaledVector(normal,z*8);
   bounds.expandByPoint(corner);
  }
  specs.push({...mark,object,matrix,center,normal,u,v,support,bounds,bucket:{positions:[],normals:[]}});
 });
 const stats={method:'existing support triangle projection',offsetMm:.008,labels:[],
  sourceTriangles:0,candidateTriangles:0,decalTriangles:0,missing:[],buildMs:0};
 const point=new THREE.Vector3(),normal=new THREE.Vector3(),low=new THREE.Vector3(),high=new THREE.Vector3();
 const sourceMeshes=[];
 root.traverse(object=>{if(object.isMesh&&object.geometry?.attributes.position&&!object.userData?.projectedLabel)sourceMeshes.push(object);});
 for(const object of sourceMeshes){
  const targets=specs.filter(spec=>{
   if(!spec.support)return !resources.geometries.has(object.geometry);
   for(let node=object;node&&node!==root;node=node.parent)if(node===spec.support)return true;
   return false;
  });
  if(!targets.length)continue;
  const geometry=object.geometry,p=geometry.attributes.position,n=geometry.attributes.normal,index=geometry.index;
  const matrix=relativeToRoot(object,root),normalMatrix=new THREE.Matrix3().getNormalMatrix(matrix);
  const world=new Float32Array(p.count*3),worldNormal=new Float32Array(p.count*3);
  for(let i=0;i<p.count;i++){
   point.fromBufferAttribute(p,i).applyMatrix4(matrix);point.toArray(world,i*3);
   if(n)normal.fromBufferAttribute(n,i).applyNormalMatrix(normalMatrix);else normal.set(0,0,0);
   normal.toArray(worldNormal,i*3);
  }
  const count=index?index.count:p.count;stats.sourceTriangles+=count/3;
  for(let i=0;i<count;i+=3){
   const ids=[index?index.getX(i):i,index?index.getX(i+1):i+1,index?index.getX(i+2):i+2];
   const [a,b,c]=ids.map(v=>v*3);
   low.set(Math.min(world[a],world[b],world[c]),Math.min(world[a+1],world[b+1],world[c+1]),Math.min(world[a+2],world[b+2],world[c+2]));
   high.set(Math.max(world[a],world[b],world[c]),Math.max(world[a+1],world[b+1],world[c+1]),Math.max(world[a+2],world[b+2],world[c+2]));
   for(const spec of targets){
    const bounds=spec.bounds;
    if(high.x<bounds.min.x||low.x>bounds.max.x||high.y<bounds.min.y||low.y>bounds.max.y||high.z<bounds.min.z||low.z>bounds.max.z)continue;
    let dot=0;for(const id of ids){normal.fromArray(worldNormal,id*3);dot+=normal.dot(spec.normal);}
    if(dot<.9)continue;
    stats.candidateTriangles++;
    for(const id of ids){const offset=id*3;for(let k=0;k<3;k++){
     spec.bucket.positions.push(world[offset+k]);spec.bucket.normals.push(worldNormal[offset+k]);
    }}
   }
  }
 }
 const raycaster=new THREE.Raycaster(),probe=new THREE.Vector3(),opposite=new THREE.Vector3();
 const geometries=specs.map(spec=>{
  const subset=new THREE.BufferGeometry();subset.setAttribute('position',new THREE.Float32BufferAttribute(spec.bucket.positions,3));
  subset.setAttribute('normal',new THREE.Float32BufferAttribute(spec.bucket.normals,3));subset.computeBoundingSphere();
  const temporaryMaterial=new THREE.MeshBasicMaterial({side:THREE.FrontSide});
  const support=new THREE.Mesh(subset,temporaryMaterial);support.updateMatrixWorld();
  const contacts=[];opposite.copy(spec.normal).negate();
  for(const x of [-.45,0,.45])for(const y of [-.45,0,.45]){
   probe.copy(spec.center).addScaledVector(spec.u,x*spec.width).addScaledVector(spec.v,y*spec.height).addScaledVector(spec.normal,8);
   raycaster.set(probe,opposite);raycaster.near=0;raycaster.far=16;
   const hit=raycaster.intersectObject(support,false)[0];
   if(hit)contacts.push(hit.point.clone().sub(spec.center).dot(spec.normal));
  }
  const minimum=contacts.length?Math.min(...contacts):0,maximum=contacts.length?Math.max(...contacts):0;
  const center=spec.center.clone().addScaledVector(spec.normal,(minimum+maximum)/2);
  const basis=new THREE.Matrix4().makeBasis(spec.u,spec.v,spec.normal),orientation=new THREE.Euler().setFromRotationMatrix(basis);
  const decal=new DecalGeometry(support,center,orientation,new THREE.Vector3(spec.width,spec.height,Math.max(.12,maximum-minimum+.16)));
  const p=decal.attributes.position,n=decal.attributes.normal;
  let minOutward=1,maxOutward=-1;
  for(let i=0;i<p.count;i++){
   normal.fromBufferAttribute(n,i).normalize();const dot=normal.dot(spec.normal);minOutward=Math.min(minOutward,dot);maxOutward=Math.max(maxOutward,dot);
   p.setXYZ(i,p.getX(i)+normal.x*.008,p.getY(i)+normal.y*.008,p.getZ(i)+normal.z*.008);
  }
  // Independently measure the finished patch against the original support
  // triangles, rather than inferring contact merely from the requested offset.
  const face=new THREE.Triangle(),sample=new THREE.Vector3(),closest=new THREE.Vector3();
  let minimumDistance=Infinity,maximumDistance=0,maximumNormalOffsetError=0;
  const vertices=subset.attributes.position;
  for(let i=0;i<p.count;i++){
   sample.fromBufferAttribute(p,i);let nearest=Infinity;
   for(let j=0;j<vertices.count;j+=3){
    face.a.fromBufferAttribute(vertices,j);face.b.fromBufferAttribute(vertices,j+1);face.c.fromBufferAttribute(vertices,j+2);
    face.closestPointToPoint(sample,closest);nearest=Math.min(nearest,sample.distanceToSquared(closest));
   }
   const distance=Math.sqrt(nearest);minimumDistance=Math.min(minimumDistance,distance);maximumDistance=Math.max(maximumDistance,distance);
   maximumNormalOffsetError=Math.max(maximumNormalOffsetError,Math.abs(distance-.008));
  }
  subset.dispose();temporaryMaterial.dispose();
  decal.computeBoundingBox();decal.computeBoundingSphere();
  stats.decalTriangles+=p.count/3;
  if(!p.count)stats.missing.push(spec.text);
  stats.labels.push({text:spec.text,sourceAnchor:spec.center.toArray(),support:spec.support?.name||'original Tripo body',
   triangles:p.count/3,probeHits:contacts.length,probeTotal:9,originalPlaneSignedGapRangeMm:[-maximum,-minimum],
   offsetMm:.008,outwardNormalDotRange:[minOutward,maxOutward],
   verifiedVertices:p.count,supportDistanceRangeMm:[minimumDistance,maximumDistance],
   maximumContactOffsetErrorMm:maximumNormalOffsetError,
   bounds:{min:decal.boundingBox.min.toArray(),max:decal.boundingBox.max.toArray()}});
  return decal;
 });
 stats.buildMs=Math.round(performance.now()-start);return {specs,geometries,stats};
}

export function fitManualMarkings(root,resources){
 const {specs,geometries,stats}=buildManualMarkSurfaces(root,resources);
 for(let i=0;i<specs.length;i++){
  const spec=specs[i],geometry=geometries[i],object=spec.object;
  geometry.applyMatrix4(spec.matrix.clone().invert());
  resources.geometries.delete(object.geometry);object.geometry.dispose();object.geometry=geometry;resources.geometries.add(geometry);
  object.visible=geometry.attributes.position.count>0;object.receiveShadow=true;
  object.material.polygonOffsetFactor=-1;object.material.polygonOffsetUnits=-1;
  object.userData.surfaceInk={method:'clipped actual support triangles',offsetMm:.008,
   outwardNormal:spec.normal.toArray(),support:spec.support?.name||'original Tripo body'};
 }
 return stats;
}
