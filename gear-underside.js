import * as THREE from 'three';

export function addUndersideDetails(root,resources,{texture,mat,mesh,label,cylinder,ring},surface){
 const M=Math.PI,under=new THREE.Group();under.name='Details seated directly in the original underside';root.add(under);
 const paint=mat({color:0x1b1b1d,roughness:.78,metalness:0}),black=mat({color:0x080809,roughness:.78,metalness:0});
 const steel=mat({color:0xbfc3c7,metalness:1,roughness:.24,envMapIntensity:1.4}),darkSteel=mat({color:0x111214,metalness:.10,roughness:.78});
 const seamMaterial=mat({color:0x080809,roughness:.85,metalness:0});
 const ix=(x,z)=>[Math.round((x-surface.minX)/surface.step),Math.round((z-surface.minZ)/surface.step)];
 function sample(x,z){
  const gx=(x-surface.minX)/surface.step,gz=(z-surface.minZ)/surface.step,x0=Math.floor(gx),z0=Math.floor(gz),tx=gx-x0,tz=gz-z0;
  const get=(a,b)=>a>=0&&b>=0&&a<surface.width&&b<surface.height?surface.values[b*surface.width+a]:null;
  const q=[get(x0,z0),get(x0+1,z0),get(x0,z0+1),get(x0+1,z0+1)];
  if(q.every(v=>v!==null))return q[0]*(1-tx)*(1-tz)+q[1]*tx*(1-tz)+q[2]*(1-tx)*tz+q[3]*tx*tz;
  const [a,b]=ix(x,z);let best=null,dist=Infinity;for(let j=-2;j<=2;j++)for(let i=-2;i<=2;i++){const v=get(a+i,b+j),d=(a+i-gx)**2+(b+j-gz)**2;if(v!==null&&d<dist){dist=d;best=v;}}return best;
 }
 function line(points,name,radius=.027,material=seamMaterial){
  const fitted=points.map(p=>{const y=sample(p.x,p.y);return y===null?null:new THREE.Vector3(p.x,y-.010,p.y);});
  let run=[];const flush=()=>{if(run.length>1){const path=new THREE.CatmullRomCurve3(run,false,'centripetal');const o=mesh(new THREE.TubeGeometry(path,Math.max(8,run.length*2),radius,5,false),material,name,[0,0,0],undefined,under);o.castShadow=false;}run=[];};
  for(const p of fitted){if(p)run.push(p);else flush();}flush();
 }
 const roundedPath=(x,z,w,h,r)=>{const p=new THREE.Path();p.moveTo(x+r,z);p.lineTo(x+w-r,z);p.quadraticCurveTo(x+w,z,x+w,z+r);p.lineTo(x+w,z+h-r);p.quadraticCurveTo(x+w,z+h,x+w-r,z+h);p.lineTo(x+r,z+h);p.quadraticCurveTo(x,z+h,x,z+h-r);p.lineTo(x,z+r);p.quadraticCurveTo(x,z,x+r,z);return p.getPoints(30);};
 // Only surface seams remain: there is no added base slab or hatch slab.
 line(roundedPath(-23,-17,77,27,2.4),'Recessed main underside panel seam');
 const hatch=new THREE.Path();hatch.moveTo(-56.3,-13);hatch.lineTo(-33.5,-13);hatch.quadraticCurveTo(-31.5,-13,-31.5,-11);hatch.lineTo(-31.5,10);hatch.bezierCurveTo(-31.5,18,-38.5,27,-46.2,28);hatch.bezierCurveTo(-54.0,28.6,-58.0,23,-58.0,15);hatch.lineTo(-58,-11);hatch.quadraticCurveTo(-58,-13,-56.3,-13);
 line(hatch.getPoints(40),'Battery compartment fitted perimeter seam',.032);
 const latchY=sample(-45.2,9.5)??-45.14;
 mesh(new THREE.BoxGeometry(9.2,.10,13.3),black,'Battery latch internal shadow backing',[-45.2,latchY+.82,9.5],undefined,under);
 const recess=new THREE.Shape();const lx=-3.8,lz=-5.8,lw=7.6,ld=11.6,lr=1.0;recess.moveTo(lx+lr,lz);recess.lineTo(lx+lw-lr,lz);recess.quadraticCurveTo(lx+lw,lz,lx+lw,lz+lr);recess.lineTo(lx+lw,lz+ld-lr);recess.quadraticCurveTo(lx+lw,lz+ld,lx+lw-lr,lz+ld);recess.lineTo(lx+lr,lz+ld);recess.quadraticCurveTo(lx,lz+ld,lx,lz+ld-lr);recess.lineTo(lx,lz+lr);recess.quadraticCurveTo(lx,lz,lx+lr,lz);
 mesh(new THREE.ExtrudeGeometry(recess,{depth:.20,bevelEnabled:true,bevelSize:.10,bevelThickness:.08,bevelSegments:3,curveSegments:32}),black,'Battery latch recessed well',[-45.2,latchY+.65,9.5],[M/2,0,0],under);
 const slider=mesh(new THREE.BoxGeometry(4.75,.34,8.65),paint,'Battery latch slider inside its recess',[-45.2,latchY+.23,9.6],undefined,under);slider.castShadow=false;
 for(let i=0;i<4;i++)mesh(new THREE.BoxGeometry(3.4,.016,.20),black,'Battery latch grip groove',[-45.2,latchY+.049,7.1+i*1.5],undefined,under).castShadow=false;
 function bottomText(text,w,h,x,z){const o=label(text,w,h,[x,0,z],[M/2,0,M/2],{color:'#737478'},under);const g=new THREE.PlaneGeometry(w,h,12,3);o.updateMatrix();g.applyMatrix4(o.matrix);const p=g.getAttribute('position');for(let i=0;i<p.count;i++)p.setY(i,(sample(p.getX(i),p.getZ(i))??latchY)-.018);g.computeVertexNormals();resources.geometries.delete(o.geometry);o.geometry.dispose();o.geometry=g;resources.geometries.add(g);o.position.set(0,0,0);o.rotation.set(0,0,0);o.updateMatrix();}
 bottomText('LOCK',5.8,1.45,-51.6,9.6);bottomText('OPEN',5.8,1.45,-38.6,9.6);
 const socketY=sample(12,1.5)??-44.628;
 ring(4.10,2.95,.17,steel,'Flush tripod stainless threaded surround',[12,socketY+.025,1.5],[M/2,0,0],under);
 mesh(new THREE.CylinderGeometry(2.95,2.95,2.65,96,1,true),mat({color:0x34373a,metalness:.65,roughness:.4,side:THREE.DoubleSide}),'Internal tripod socket bore',[12,socketY+1.19,1.5],undefined,under);
 cylinder(2.94,.05,black,'Tripod socket internal floor',[12,socketY+2.55,1.5],[0,0,0],64,under);
 for(let i=0;i<5;i++)mesh(new THREE.TorusGeometry(2.90,.055,8,96),steel,'Recessed tripod thread '+i,[12,socketY+.14+i*.46,1.5],[M/2,0,0],under);
 const groove=mat({color:0x303034,roughness:.85,metalness:0});
 for(let j=0;j<14;j++){const z=-16.5+j*1.90;for(const [x0,x1] of Math.abs(z-1.5)<4.4?[[-2.95,7.85],[17.95,28.55]]:[[-2.95,28.55]]){const g=new THREE.PlaneGeometry(x1-x0,.14,24,1);g.rotateX(M/2);g.translate((x0+x1)/2,0,z);const p=g.getAttribute('position');for(let k=0;k<p.count;k++)p.setY(k,(sample(p.getX(k),p.getZ(k))??socketY)-.012);g.computeVertexNormals();mesh(g,groove,'Fine engraved underside channel',[0,0,0],undefined,under).castShadow=false;}}
 line(roundedPath(-22.45,-3.25,17.5,12.5,.7),'Inset identification area outline',.018);
 const screwPoints=[[-21.4,10.5],[5.5,10.5],[18.9,10.5],[49.7,10.5],[-17.4,-11.6],[2.9,-11.6],[23.0,-11.6],[49.8,-11.6],[-56.3,-12.6],[-48.6,-12.7],[-55.0,24.0]];
 const fits=[];
 for(const [x,z] of screwPoints){const y=sample(x,z);if(y===null)continue;fits.push({x,z,surfaceY:y,headFrontY:y+.055});
  mesh(new THREE.CylinderGeometry(1.39,1.39,.48,48,1,true),mat({color:0x111214,roughness:.66,metalness:.12,side:THREE.DoubleSide}),'Underside screw recessed wall',[x,y+.23,z],undefined,under);
  cylinder(1.70,.04,black,'Underside screw recess internal floor',[x,y+.43,z],[0,0,0],40,under);
  cylinder(1.09,.14,darkSteel,'Inset underside assembly screw',[x,y+.125,z],[0,0,0],48,under);
  for(const a of [-.65,.92])mesh(new THREE.BoxGeometry(1.45,.016,.18),black,'Recessed screw cross slot',[x,y+.047,z],[0,a,0],under);
 }
 root.userData.undersideFit={mainSlab:false,hatchSlab:false,canonicalSurface:true,seamOutset:.037,socketSurfaceY:socketY,screwFits:fits};
 return under;
}
