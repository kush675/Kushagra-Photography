import * as THREE from 'three';
import {GLTFLoader} from './gear-gltf-loader.js';
import {MeshoptDecoder} from './gear-meshopt-decoder.js';

const PI=Math.PI,TAU=PI*2;
export const KIT_LENS_FRAME=Object.freeze({diameter:72.5,length:83,frontY:41.5,rearY:-41.5,frontGlassRadius:16.9,frontGlassCrownY:37.2,rearFlangeY:-39.45});

function resourceSets(){return {geometries:new Set(),materials:new Set(),textures:new Set()};}
function canvasTexture(resources,w,h,paint){
 const c=document.createElement('canvas');c.width=w;c.height=h;paint(c.getContext('2d'),w,h);
 const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=8;resources.textures.add(t);return t;
}
function machiningTextures(resources){
 const size=512,grain=new Uint8Array(size*size*4),direction=new Uint8Array(size*size*4);
 let seed=4811;
 for(let y=0;y<size;y++)for(let x=0;x<size;x++){
  const dx=x-size/2,dy=y-size/2,r=Math.max(1,Math.hypot(dx,dy)),i=(y*size+x)*4;
  seed=(Math.imul(seed,1664525)+1013904223)>>>0;
  const v=128+Math.sin(r*6.7)*3+(seed&3);grain[i]=grain[i+1]=grain[i+2]=v;grain[i+3]=255;
  direction[i]=128-dy/r*127;direction[i+1]=128+dx/r*127;direction[i+2]=255;direction[i+3]=255;
 }
 const texture=data=>{const t=new THREE.DataTexture(data,size,size);t.colorSpace=THREE.NoColorSpace;t.needsUpdate=true;resources.textures.add(t);return t;};
 return {grain:texture(grain),direction:texture(direction)};
}
function arcText(ctx,text,radius,start,end,size,weight=500){
 ctx.save();ctx.font=`${weight} ${size}px Arial, sans-serif`;ctx.textAlign='center';ctx.textBaseline='middle';
 const chars=[...text],advances=chars.map(c=>ctx.measureText(c).width),total=advances.reduce((a,b)=>a+b,0);
 let used=0;
 for(let i=0;i<chars.length;i++){
  const a=start+(end-start)*(used+advances[i]/2)/total;
  ctx.save();ctx.translate(Math.sin(a)*radius,-Math.cos(a)*radius);ctx.rotate(a);ctx.fillText(chars[i],0,0);ctx.restore();used+=advances[i];
 }
 ctx.restore();
}
function frontEngraving(resources){
 return canvasTexture(resources,2048,2048,(c,w,h)=>{
  c.fillStyle='#17191b';c.fillRect(0,0,w,h);c.translate(w/2,h/2);const s=w/59;
  c.strokeStyle='rgba(155,158,160,.055)';c.lineWidth=.45;
  for(let r=19.2;r<28.5;r+=.065){c.beginPath();c.arc(0,0,r*s,0,TAU);c.stroke();}
  c.fillStyle='#d7d8d5';arcText(c,'FE 3.5-5.6/28-70 II',25.7*s,-.48,.48,1.66*s);
  arcText(c,'Ø55',25.5*s,-2.12,-1.84,1.65*s);
  arcText(c,'0.3m/0.99ft-0.45m/1.48ft',25.5*s,1.53,2.96,1.47*s);
 });
}
function relativeMatrix(mesh,body){
 const chain=[];for(let node=mesh;node;node=node.parent){if(node.matrixAutoUpdate)node.updateMatrix();chain.push(node.matrix);if(node===body)break;}
 const matrix=new THREE.Matrix4();for(let i=chain.length-1;i>=0;i--)matrix.multiply(chain[i]);return matrix;
}
function lerpVertex(a,b,t){return {p:a.p.map((v,i)=>v+(b.p[i]-v)*t),n:a.n.map((v,i)=>v+(b.n[i]-v)*t),s:a.s+(b.s-a.s)*t,t:a.t+(b.t-a.t)*t};}
function clipPolygon(poly,key,bound,above){
 const out=[];for(let i=0;i<poly.length;i++){
  const a=poly[i],b=poly[(i+1)%poly.length],insideA=above?a[key]>=bound:a[key]<=bound,insideB=above?b[key]>=bound:b[key]<=bound;
  if(insideA)out.push(a);if(insideA!==insideB)out.push(lerpVertex(a,b,(bound-a[key])/(b[key]-a[key])));
 }return out;
}
function unwrap(angle,center){return Math.atan2(Math.sin(angle-center),Math.cos(angle-center));}

// Printed patches are clipped from the actual Tripo barrel triangles. They have
// no slab, backing rectangle, or camera-facing plane, and follow its curvature.
export function buildLensInkSurfaces(body,specs){
 const started=performance.now(),buckets=specs.map(()=>({p:[],n:[],uv:[]}));
 const point=new THREE.Vector3(),normal=new THREE.Vector3();let candidates=0,sourceTriangles=0;
 body.traverse(object=>{
  if(!object.isMesh||!object.geometry?.attributes.position)return;
  const geometry=object.geometry,pa=geometry.attributes.position,na=geometry.attributes.normal,index=geometry.index;
  const matrix=relativeMatrix(object,body),normalMatrix=new THREE.Matrix3().getNormalMatrix(matrix),world=new Float32Array(pa.count*3),normals=new Float32Array(pa.count*3);
  for(let i=0;i<pa.count;i++){
   point.fromBufferAttribute(pa,i).applyMatrix4(matrix);world.set([point.x,point.y,point.z],i*3);
   if(na)normal.fromBufferAttribute(na,i).applyNormalMatrix(normalMatrix);else normal.set(point.x,0,point.z).normalize();normals.set([normal.x,normal.y,normal.z],i*3);
  }
  const count=index?index.count:pa.count;sourceTriangles+=count/3;
  for(let i=0;i<count;i+=3){
   const ids=[index?index.getX(i):i,index?index.getX(i+1):i+1,index?index.getX(i+2):i+2],ys=ids.map(k=>world[k*3+1]);
   const low=Math.min(...ys),high=Math.max(...ys);if(high<-36.5||low>-12.0)continue;
   for(let j=0;j<specs.length;j++){
    const spec=specs[j];if(high<spec.y-spec.height/2||low>spec.y+spec.height/2)continue;
    const vertices=ids.map(k=>{const off=k*3,p=[world[off],world[off+1],world[off+2]],n=[normals[off],normals[off+1],normals[off+2]];return {p,n,s:unwrap(Math.atan2(p[0],p[2]),spec.angle)*spec.radius,t:p[1]-spec.y};});
    // A triangle across the opposite angular seam does not cross this label.
    // Clipping it as a wide strip would print another label on the far side.
    if(Math.max(...vertices.map(v=>v.s))-Math.min(...vertices.map(v=>v.s))>PI*spec.radius)continue;
    if(vertices.every(v=>v.s<-spec.width/2)||vertices.every(v=>v.s>spec.width/2))continue;
    if(vertices.some(v=>Math.hypot(v.p[0],v.p[2])<spec.radius*.75))continue;
    let radialDot=0;for(const v of vertices){const radius=Math.hypot(v.p[0],v.p[2]);radialDot+=(v.p[0]*v.n[0]+v.p[2]*v.n[2])/radius;}
    if(radialDot<1.2)continue;candidates++;
    let poly=vertices;for(const [key,bound,above] of [['s',-spec.width/2,true],['s',spec.width/2,false],['t',-spec.height/2,true],['t',spec.height/2,false]]){poly=clipPolygon(poly,key,bound,above);if(poly.length<3)break;}
    if(poly.length<3)continue;const bucket=buckets[j];
    for(let k=1;k<poly.length-1;k++)for(const v of [poly[0],poly[k],poly[k+1]]){
     const length=Math.hypot(...v.n)||1,n=v.n.map(q=>q/length);bucket.p.push(...v.p.map((q,c)=>q+n[c]*.012));bucket.n.push(...n);bucket.uv.push(v.s/spec.width+.5,v.t/spec.height+.5);
    }
   }
  }
 });
 const geometries=buckets.map(b=>{const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(b.p,3));g.setAttribute('normal',new THREE.Float32BufferAttribute(b.n,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(b.uv,2));return g;});
 return {geometries,stats:{sourceTriangles,candidateTriangles:candidates,patchTriangles:geometries.reduce((n,g)=>n+g.attributes.position.count/3,0),missing:specs.filter((s,i)=>!geometries[i].attributes.position.count).map(s=>s.name),offsetMm:.012,buildMs:Math.round(performance.now()-started)}};
}

function barrelSpecifications(){
 const text=(name,value,width,height,y,angle=0,radius=31,size=1.9)=>({name,value,width,height,y,angle,radius,size});
 return [
  text('Main model and stabilization','FE 3.5-5.6/28-70 II   Optical SteadyShot',44,3.3,-32.2,0,31,1.65),
  text('E mount identification','E-mount  ●',21,3.2,-32.2,PI,31,1.85),
  text('Sony rear collar mark','SONY',12,3.7,-34.0,PI/2,31,2.55),
  text('Manufacturer collar legend','SONY CORP.\nMade in Thailand  SEL28702',35,6.1,-29.1,PI/2,31,1.47),
  text('Regulatory collar legend','EAC  CE  UKCA\nInterchangeable Lens',34,5.8,-31.6,-PI/2,31,1.55),
  ...[['70',-.55],['50',0],['35',.48],['28',.72]].map(([v,a])=>text('Focal length '+v,v,4.4,3.4,-16.25,a,35.5,2.05)),
  {name:'Fixed focal length index',value:'index',width:1.1,height:2.3,y:-19.6,angle:0,radius:34.7,size:0}
 ];
}
function addBarrelInk(body,group,resources){
 const specs=barrelSpecifications(),{geometries,stats}=buildLensInkSurfaces(body,specs);
 for(let i=0;i<specs.length;i++){
  const spec=specs[i],g=geometries[i];resources.geometries.add(g);if(!g.attributes.position.count)continue;
  const map=canvasTexture(resources,1024,Math.max(128,Math.round(1024*spec.height/spec.width)),(c,w,h)=>{
   c.clearRect(0,0,w,h);c.fillStyle='#d3d4d1';c.textAlign='center';c.textBaseline='middle';
   if(spec.value==='index'){c.fillRect(w*.36,h*.12,w*.28,h*.76);return;}
   c.font=`${spec.value==='SONY'?700:500} ${spec.size/spec.height*h}px ${spec.value==='SONY'?'Georgia, serif':'Arial, sans-serif'}`;const rows=spec.value.split('\n'),step=h*.37;
   rows.forEach((line,k)=>{c.save();c.translate(w/2,h/2+(k-(rows.length-1)/2)*step);const measured=c.measureText(line).width;c.scale(Math.min(1,w*.96/measured),1);c.fillText(line,0,0);c.restore();});
  });
  const material=new THREE.MeshStandardMaterial({map,transparent:true,depthWrite:false,roughness:.76,metalness:0,polygonOffset:true,polygonOffsetFactor:-1});resources.materials.add(material);
  const mesh=new THREE.Mesh(g,material);mesh.name='Flush lens ink · '+spec.name;mesh.castShadow=false;group.add(mesh);
 }
 return stats;
}

export function lensWindowRepairGeometry(){
 // A narrow back-side sector closes a generated rectangular cut-out. It joins
 // the original zoom/focus grips and preserves their separate smooth seam.
 const halfAngle=.55,theta0=PI-halfAngle,theta1=PI+halfAngle,segments=360;
 const heights=[-8.8,-8.5,-8,-6,-4,0,4,8,12,14.3,14.4,14.55,14.7,14.9,15.2,16.2,16.35,16.6,16.7,17,17.4,17.8,18.2,18.4,18.7,19,20,24,28,31.7,32,32.4,32.7];
 const profile=[[-8.8,35.86],[14.4,35.86],[14.65,35.72],[15,35.60],[16.35,35.60],[16.7,35.80],[17.4,35.92],[18.4,35.98],[19,35.94],[31.7,35.91],[32.7,35.67]];
 const smooth=x=>{x=Math.max(0,Math.min(1,x));return x*x*(3-2*x);};
 function radius(theta,y){
  let base=profile[profile.length-1][1];for(let i=0;i<profile.length-1;i++){const a=profile[i],b=profile[i+1];if(y<=b[0]){base=a[1]+(b[1]-a[1])*smooth((y-a[0])/(b[0]-a[0]));break;}}
  const broad=1-smooth((y-14.35)/.40),focus=smooth((y-18.3)/.70)*(1-smooth((y-32.0)/.70));
  return base+.28*Math.max(broad,focus)*(.5+.5*Math.cos(theta*256));
 }
 const positions=[],uv=[],indices=[],stride=segments+1,rows=heights.length,outerCount=stride*rows;
 for(const inner of [false,true])for(let j=0;j<rows;j++)for(let i=0;i<=segments;i++){
  const theta=theta0+(theta1-theta0)*i/segments,y=heights[j],r=inner?35.05:radius(theta,y);
  positions.push(r*Math.sin(theta),y,r*Math.cos(theta));uv.push(i/segments,(y-heights[0])/(heights[rows-1]-heights[0]));
 }
 for(let j=0;j<rows-1;j++)for(let i=0;i<segments;i++){
  const a=j*stride+i,b=a+1,c=a+stride,d=c+1;indices.push(a,b,c,b,d,c);
  indices.push(a+outerCount,c+outerCount,b+outerCount,b+outerCount,c+outerCount,d+outerCount);
 }
 const quad=(a,b,c,d)=>indices.push(a,b,c,a,c,d);
 for(let j=0;j<rows-1;j++){
  let a=j*stride,c=(j+1)*stride;quad(a,c,c+outerCount,a+outerCount);
  a+=segments;c+=segments;quad(a,a+outerCount,c+outerCount,c);
 }
 for(let i=0;i<segments;i++){
  quad(i,i+outerCount,i+1+outerCount,i+1);
  const a=(rows-1)*stride+i;quad(a,a+1,a+1+outerCount,a+outerCount);
 }
 const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));geometry.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));geometry.setIndex(indices);geometry.computeVertexNormals();
 geometry.userData={localTripoWindowRepair:true,axis:'Y',angleCenter:PI,halfAngle,axialRange:[heights[0],heights[rows-1]],ribCountAroundBarrel:256,sourceCut:{halfAngle:.50,axialRange:[-8.5,32.4],minRadius:30.0},preservedBarrelCircumferenceFraction:1-(2*halfAngle)/TAU};
 return geometry;
}

export function addKitLensDetails(root,body,resources=resourceSets()){
 const group=new THREE.Group();group.name='Reference fitted FE 28–70 II optics, mount and ink';root.add(group);
 const mat=options=>{const m=new THREE.MeshStandardMaterial(options);resources.materials.add(m);return m;};
 const physical=options=>{const m=new THREE.MeshPhysicalMaterial(options);resources.materials.add(m);return m;};
 const mesh=(geometry,material,name,parent=group)=>{resources.geometries.add(geometry);const o=new THREE.Mesh(geometry,material);o.name=name;o.castShadow=true;o.receiveShadow=true;parent.add(o);return o;};
 const lathe=(name,profile,material,segments=160)=>mesh(new THREE.LatheGeometry(profile.map(([r,y])=>new THREE.Vector2(r,y)),segments),material,name);
 const dark=mat({color:0x060709,roughness:.91,metalness:0}),satin=mat({color:0x151719,roughness:.58,metalness:.05}),gold=mat({color:0xc1a15b,roughness:.30,metalness:.92,envMapIntensity:1.35});
 const repairGrainData=new Uint8Array(128*128*4);let grainSeed=1839;for(let i=0;i<repairGrainData.length;i+=4){grainSeed=(Math.imul(grainSeed,1664525)+1013904223)>>>0;const v=124+(grainSeed&7);repairGrainData[i]=repairGrainData[i+1]=repairGrainData[i+2]=v;repairGrainData[i+3]=255;}
 const repairGrain=new THREE.DataTexture(repairGrainData,128,128);repairGrain.wrapS=repairGrain.wrapT=THREE.RepeatWrapping;repairGrain.repeat.set(12,36);repairGrain.needsUpdate=true;resources.textures.add(repairGrain);
 const repairPaint=mat({color:new THREE.Color().setRGB(.013,.014,.0155),roughness:.82,metalness:0,bumpMap:repairGrain,bumpScale:.005});
 const repair=mesh(lensWindowRepairGeometry(),repairPaint,'Reference matched ribbed sector closing the Tripo window');
 const machining=machiningTextures(resources),silver=physical({color:0xc5c9cd,roughness:.24,metalness:1,bumpMap:machining.grain,bumpScale:.0015,anisotropy:.72,anisotropyMap:machining.direction,envMapIntensity:1.65});
 const screw=physical({color:0xaeb4bb,roughness:.23,metalness:1,envMapIntensity:1.55});
 const collarPaint=mat({color:new THREE.Color().setRGB(.012,.013,.0145),roughness:.63,metalness:.06});
 const mountCarrier=lathe('Continuous black collar to silver mount carrier',[[27.8,-37.05],[28.48,-37.05],[28.64,-36.96],[29.10,-36.82],[30.40,-36.34],[30.75,-36.12],[30.76,-36.02],[30.65,-35.94],[27.8,-35.94],[27.8,-37.05]],collarPaint,192);
 mountCarrier.userData={sourceCollarRadiusMm:30.75,sourceCutY:-36.45,flangeBackY:-36.71,minimumY:-37.05,continuousRevolvedSkirt:true};
 const frontMap=frontEngraving(resources),engraved=mat({color:0xffffff,map:frontMap,roughness:.62,metalness:.10});
 // Only the shallow smooth front trim is refitted. Both ribbed grip rings and
 // the entire barrel under it remain the generated, reference-based geometry.
 const bezelMap=canvasTexture(resources,1536,1536,(c,w,h)=>{c.fillStyle='#111315';c.fillRect(0,0,w,h);const s=w/73;c.translate(w/2,h/2);c.fillStyle='#ae4632';c.fillRect(-.14*s,-31.16*s,.28*s,.50*s);});
 const bezelPaint=mat({color:0xffffff,map:bezelMap,roughness:.49,metalness:.09});
 const bezel=lathe('Continuous rounded front filter and hood bezel',[[28.3,32.70],[35.65,32.70],[35.85,32.90],[35.90,33.35],[35.83,34.15],[34.42,35.75],[34.25,36.70],[34.05,37.0],[33.40,37.45],[33.18,37.75],[33.18,38.25],[32.95,38.39],[33.18,38.56],[33.18,39.85],[32.90,40.30],[31.85,41.15],[31.50,41.50],[30.20,41.50],[29.92,41.22],[29.80,40.86],[28.50,40.86],[28.30,40.62],[28.30,32.70]],bezelPaint,192);
 const bp=bezel.geometry.attributes.position,bu=bezel.geometry.attributes.uv;for(let i=0;i<bp.count;i++)bu.setXY(i,.5-bp.getX(i)/73,.5+bp.getZ(i)/73);
 const annulus=lathe('Flush circular front lens engraving',[[18.4,37.7],[28.45,37.7],[28.6,38.0],[28.6,39.5],[28.38,39.75],[18.85,39.75],[18.4,39.3],[18.4,37.7]],engraved);
 const uv=annulus.geometry.attributes.uv,p=annulus.geometry.attributes.position;for(let i=0;i<p.count;i++)uv.setXY(i,.5-p.getX(i)/59,.5+p.getZ(i)/59);
 lathe('Recessed front objective retaining ring',[[16.85,35.7],[18.4,35.7],[18.5,38.0],[18.25,38.3],[17.35,38.3],[16.85,37.8],[16.85,35.7]],satin);
 for(const [radius,y] of [[17.8,34.9],[16.65,31.7],[15.8,28.7],[14.8,25.1]])lathe('Internal optical baffle '+y,[[radius-.5,y-1.1],[radius+1.1,y-1.1],[radius+1.1,y+.4],[radius-.5,y+.4],[radius-.5,y-1.1]],dark,128);
 const coating=physical({color:0x08070e,roughness:.045,metalness:.15,transmission:.06,ior:1.52,thickness:3.6,attenuationColor:new THREE.Color(0x07130d),attenuationDistance:2.0,clearcoat:.85,clearcoatRoughness:.045,iridescence:.95,iridescenceIOR:1.38,iridescenceThicknessMinimum:180,iridescenceThicknessMaximum:370,envMapIntensity:.38});
 function optic(name,radius,edgeY,crownY,backCenterY,material,front=true){
  const points=[[0,backCenterY]],steps=32;
  const direction=front?1:-1;
  for(let i=1;i<=steps;i++){const r=radius*i/steps;points.push([r,backCenterY+(edgeY-direction*.36-backCenterY)*(r/radius)**2]);}
  points.push([radius,edgeY]);for(let i=steps-1;i>=0;i--){const r=radius*i/steps;points.push([r,edgeY+(crownY-edgeY)*(1-(r/radius)**2)]);}
  if(!front)points.reverse();return lathe(name,points,material,192);
 }
 optic('Curved transmissive front objective',16.9,36.0,37.2,34.8,coating);
 const innerCoating=physical({color:0x030607,roughness:.075,metalness:.10,transmission:.025,ior:1.55,thickness:1.8,attenuationColor:new THREE.Color(0x06150d),attenuationDistance:1.5,clearcoat:.70,iridescence:.75,iridescenceThicknessMinimum:160,iridescenceThicknessMaximum:310,envMapIntensity:.25});
 optic('Recessed second optical element',12.8,28.0,28.65,26.8,innerCoating);
 const iris=new THREE.Group();iris.name='Seven blade circular aperture';group.add(iris);
 for(let i=0;i<7;i++){
  const a=i*TAU/7,b=(i+1)*TAU/7,shape=new THREE.Shape();shape.moveTo(4.8*Math.cos(a),4.8*Math.sin(a));shape.lineTo(14.5*Math.cos(a-.08),14.5*Math.sin(a-.08));shape.absarc(0,0,14.5,a-.08,b+.08,false);shape.lineTo(4.8*Math.cos(b),4.8*Math.sin(b));shape.quadraticCurveTo(4.25*Math.cos((a+b)/2),4.25*Math.sin((a+b)/2),4.8*Math.cos(a),4.8*Math.sin(a));
  const blade=mesh(new THREE.ShapeGeometry(shape,32),mat({color:i%2?0x111417:0x171b1d,roughness:.56,metalness:.35,side:THREE.DoubleSide}),'Aperture blade '+(i+1),iris);blade.rotation.x=-PI/2;blade.position.y=22.0+i*.012;
 }
 // This deep absorbing group also renders into the opaque refraction buffer.
 // Otherwise layered transmissive materials sample the white studio behind it.
 const deepCoating=physical({color:0x030708,roughness:.13,metalness:.10,transmission:0,ior:1.54,thickness:8.0,attenuationColor:new THREE.Color(0x081d14),attenuationDistance:1.9,clearcoat:.65,clearcoatRoughness:.1,iridescence:.35,iridescenceThicknessMinimum:190,iridescenceThicknessMaximum:330,envMapIntensity:.3});
 optic('Deep strongly attenuating optical group',11.5,-11.70,-10.95,-14.70,deepCoating);
 // The rear flange is a real ring with three bored screw seats, rather than a
 // gray disk covering the optical throat. Its back overlaps the Tripo collar.
 const screwAngles=[45,165,285].map(a=>a*PI/180),face=new THREE.Shape();face.absarc(0,0,28.6,0,TAU,false);
 const hole=new THREE.Path();hole.absarc(0,0,20.05,0,TAU,true);face.holes.push(hole);
 for(const a of screwAngles){const h=new THREE.Path();h.absarc(25.0*Math.cos(a),25.0*Math.sin(a),1.34,0,TAU,true);face.holes.push(h);}
 const lockingBore=new THREE.Path();lockingBore.absarc(25.0*Math.cos(-.21),25.0*Math.sin(-.21),.91,0,TAU,true);face.holes.push(lockingBore);
 const flange=mesh(new THREE.ExtrudeGeometry(face,{depth:2.62,bevelEnabled:true,bevelSize:.12,bevelThickness:.12,bevelSegments:5,curveSegments:160}),silver,'Machined silver E mount flange with three bored seats');flange.rotation.x=PI/2;flange.position.y=-36.71;
 const fp=flange.geometry.attributes.position,fu=flange.geometry.attributes.uv;for(let i=0;i<fp.count;i++)fu.setXY(i,fp.getX(i)/60+.5,fp.getY(i)/60+.5);
 const boreBacking=mesh(new THREE.CylinderGeometry(.90,.90,.20,48),dark,'Small mount locking bore cavity');boreBacking.position.set(25*Math.cos(-.21),-38.92,25*Math.sin(-.21));
 lathe('Rear flange continuous polished inner bevel',[[19.8,-39.4],[20.15,-39.4],[20.35,-39.12],[20.35,-36.9],[19.8,-36.9],[19.8,-39.4]],silver);
 const backplate=new THREE.Shape();backplate.absarc(0,0,20.15,0,TAU,false);const rectangle=new THREE.Path();rectangle.moveTo(-14.2,-11.7);rectangle.lineTo(-14.2,11.7);rectangle.lineTo(14.2,11.7);rectangle.lineTo(14.2,-11.7);rectangle.closePath();backplate.holes.push(rectangle);
 const throat=mesh(new THREE.ExtrudeGeometry(backplate,{depth:1.0,bevelEnabled:true,bevelSize:.24,bevelThickness:.16,bevelSegments:4,curveSegments:128}),dark,'Rectangular rear optical throat within round mount');throat.rotation.x=PI/2;throat.position.y=-37.1;
 for(const [x,z,w,d] of [[-14.2,0,.65,23.4],[14.2,0,.65,23.4],[0,-11.7,28.4,.65],[0,11.7,28.4,.65]]){const wall=mesh(new THREE.BoxGeometry(w,9.4,d),dark,'Deep rectangular rear baffle wall');wall.position.set(x,-32.9,z);}
 const rearTrap=new THREE.Shape();rearTrap.moveTo(-14.2,-11.7);rearTrap.lineTo(14.2,-11.7);rearTrap.lineTo(14.2,11.7);rearTrap.lineTo(-14.2,11.7);rearTrap.closePath();const trapOpening=new THREE.Path();trapOpening.absarc(0,0,9.2,0,TAU,true);rearTrap.holes.push(trapOpening);
 const trap=mesh(new THREE.ExtrudeGeometry(rearTrap,{depth:.55,bevelEnabled:true,bevelSize:.08,bevelThickness:.08,bevelSegments:3,curveSegments:96}),dark,'Deep rectangular optical light trap');trap.rotation.x=PI/2;trap.position.y=-28.20;
 lathe('Black rear objective retaining bevel',[[8.85,-29.5],[9.65,-29.5],[9.65,-28.1],[8.85,-28.1],[8.85,-29.5]],satin,128);
 const rearGlass=physical({color:0x06070c,roughness:.055,metalness:.12,transmission:.04,ior:1.52,thickness:2.2,attenuationColor:new THREE.Color(0x080c18),attenuationDistance:1.6,clearcoat:.85,clearcoatRoughness:.055,iridescence:.9,iridescenceThicknessMinimum:170,iridescenceThicknessMaximum:330,envMapIntensity:.4});
 optic('Recessed curved rear optical element',8.9,-29.8,-30.45,-28.7,rearGlass,false);
 for(const a of screwAngles){const x=25*Math.cos(a),z=25*Math.sin(a),well=mesh(new THREE.CylinderGeometry(1.30,1.30,.24,64),dark,'Recessed mount screw counterbore');well.position.set(x,-39.16,z);
  const head=lathe('Seated cross head mount screw',[[0,-.10],[.98,-.10],[1.11,-.01],[1.11,.10],[.98,.16],[0,.16]],screw,64);head.position.set(x,-39.38,z);head.rotation.z=PI;
  for(const angle of [a+.24,a+.24+PI/2]){const slot=mesh(new THREE.BoxGeometry(1.28,.018,.20),dark,'Recessed mount screw cross slot');slot.position.set(x,-39.552,z);slot.rotation.y=angle;slot.castShadow=false;}
 }
 for(let i=0;i<3;i++){
  const a=(72+i*120)*PI/180,b=a+38*PI/180,tab=new THREE.Shape();tab.absarc(0,0,24.05,a,b,false);tab.lineTo(20.5*Math.cos(b),20.5*Math.sin(b));tab.absarc(0,0,20.5,b,a,true);tab.closePath();
  const o=mesh(new THREE.ExtrudeGeometry(tab,{depth:1.88,bevelEnabled:true,bevelSize:.10,bevelThickness:.10,bevelSegments:4,curveSegments:48}),silver,'Silver E mount bayonet tab '+(i+1));o.rotation.x=PI/2;o.position.y=-39.45;
 }
 // Ten rectangular pads sit on only one curved carrier arc, as in both rear refs.
 const contactArc=new THREE.Shape(),arcStart=-140*PI/180,arcEnd=-43*PI/180;contactArc.absarc(0,0,20.05,arcStart,arcEnd,false);contactArc.lineTo(17.55*Math.cos(arcEnd),17.55*Math.sin(arcEnd));contactArc.absarc(0,0,17.55,arcEnd,arcStart,true);contactArc.closePath();
 const carrier=mesh(new THREE.ExtrudeGeometry(contactArc,{depth:.80,bevelEnabled:true,bevelSize:.05,bevelThickness:.05,bevelSegments:3,curveSegments:64}),dark,'Curved rear electrical contact carrier');carrier.rotation.x=PI/2;carrier.position.y=-37.65;
 for(let i=0;i<10;i++){
  const a=(-42+i*9.0)*PI/180,x=18.75*Math.sin(a),z=-18.75*Math.cos(a),pad=mesh(new THREE.BoxGeometry(1.55,.11,2.00),gold,'Gold lens contact '+(i+1));pad.position.set(x,-38.50,z);pad.rotation.y=-a;pad.userData.contactIndex=i+1;
 }
 const markings=addBarrelInk(body,group,resources);
 root.userData.lensDetails={worldReflections:true,curvedTransmissiveGlass:true,deepOpticalAttenuation:true,rectangularRearLightTrap:true,continuousRoundedFrontBezel:true,continuousRearMountCarrier:true,localWindowRepair:repair.geometry.userData,apertureBlades:7,mountScrews:3,electricalContacts:10,flushCircumferentialInk:true,sourceBarrelPreserved:true,markings,...KIT_LENS_FRAME};
 return {group,resources,markings};
}

export async function createKitLensModel(){
 const loader=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
 const gltf=await loader.loadAsync(new URL('./sony-fe2870-ii-tripo.glb?v=11',import.meta.url).href),root=new THREE.Group(),resources=resourceSets();
 root.name='Sony FE 28–70mm F3.5–5.6 OSS II — Tripo reconstruction';
 const body=gltf.scene;body.name='Preserved Tripo FE 28–70 II barrel';body.traverse(o=>{if(!o.isMesh)return;o.castShadow=true;o.receiveShadow=true;for(const m of Array.isArray(o.material)?o.material:[o.material]){if(m?.map)m.map.anisotropy=8;if(m?.normalMap)m.normalMap.anisotropy=8;}});root.add(body);
 root.userData={provenance:'Tripo H3.5 multi-view reconstruction with reference fitted optics and markings.',sourceGeneration:'04dbf584-9feb-4352-99ed-ac41e66e8d17',canonicalFrame:KIT_LENS_FRAME,ready:Promise.resolve()};
 const details=addKitLensDetails(root,body,resources);root.userData.ready=Promise.resolve(details);
 root.userData.dispose=()=>{const all=new Set([...resources.geometries,...resources.materials,...resources.textures]);root.traverse(o=>{if(o.geometry)all.add(o.geometry);for(const m of Array.isArray(o.material)?o.material:o.material?[o.material]:[]){all.add(m);for(const v of Object.values(m))if(v?.isTexture)all.add(v);}});for(const item of all)item.dispose();root.clear();};
 return root;
}
