import * as THREE from 'three';
import { RoundedBoxGeometry } from './gear-rounded-box.js';

export const cameraInfo = Object.freeze({
  name: 'Sony α7 V', model: 'ILCE-7M5', width:130.3, height:96.4, depth:82.4,
  reconstruction: true, frontAxis: '+Z', upAxis: '+Y', units:'millimetres'
});

// A geometric reconstruction from the supplied views. Every surface is a mesh;
// the large surfaces remain actual geometry. Printed brand marks and a small leather material sample are extracted from the supplied references.
export function createCameraModel() {
  const root = new THREE.Group(); root.name='Sony α7 V — reconstructed body';
  root.userData={...cameraInfo, provenance:'Reconstructed from the supplied front, rear, top, side and underside photographs.'};
  const resources={geometries:new Set(),materials:new Set(),textures:new Set()};
  const texture = (w,h,paint)=>{const c=document.createElement('canvas');c.width=w;c.height=h;paint(c.getContext('2d'),w,h);const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=8;resources.textures.add(t);return t;};
  let seed=86491;const random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
  const ready=[];let disposed=false;
  const paintGrain=texture(512,512,(c,w,h)=>{const d=c.createImageData(w,h);for(let i=0;i<d.data.length;i+=4){const v=Math.round(114+random()*28);d.data[i]=d.data[i+1]=d.data[i+2]=v;d.data[i+3]=255;}c.putImageData(d,0,0);});
  paintGrain.colorSpace=THREE.NoColorSpace;paintGrain.wrapS=paintGrain.wrapT=THREE.RepeatWrapping;
  const grain=texture(512,512,(c,w,h)=>{c.fillStyle='#777';c.fillRect(0,0,w,h);for(let i=0;i<7000;i++){const v=Math.floor(80+random()*80);c.fillStyle=`rgb(${v},${v},${v})`;c.beginPath();c.ellipse(random()*w,random()*h,2+random()*4,2+random()*3,random()*6.28,0,6.28);c.fill();}});
  grain.colorSpace=THREE.NoColorSpace;grain.wrapS=grain.wrapT=THREE.RepeatWrapping;
  function referenceMaterialMap(filename,fallback){
    const t=new THREE.CanvasTexture(fallback.image);t.colorSpace=THREE.NoColorSpace;t.wrapS=t.wrapT=THREE.RepeatWrapping;t.anisotropy=8;resources.textures.add(t);
    if(typeof Image!=='undefined')ready.push(new Promise(resolve=>{const image=new Image();image.decoding='async';image.onload=()=>{if(!disposed){t.image=image;t.needsUpdate=true;}resolve();};image.onerror=()=>resolve();image.src=new URL(filename,import.meta.url).href;}));
    return t;
  }
  const leatherRelief=referenceMaterialMap('./gear-leather-relief.png',grain);
  const leatherRoughness=referenceMaterialMap('./gear-leather-roughness.png',grain);
  const leatherAlbedo=referenceMaterialMap('./gear-leather-albedo.png',grain);leatherAlbedo.colorSpace=THREE.SRGBColorSpace;
  const mat=(options)=>{const m=new THREE.MeshStandardMaterial(options);resources.materials.add(m);return m;};
  const physical=(options)=>{const m=new THREE.MeshPhysicalMaterial(options);resources.materials.add(m);return m;};
  const body=physical({color:0x242628,roughness:.74,metalness:0,bumpMap:paintGrain,bumpScale:.085,clearcoat:0,specularIntensity:.28});body.userData.metricTile=12;
  const plainBody=mat({color:0x242628,roughness:.74,metalness:0});
  const leather=physical({color:0xffffff,map:leatherAlbedo,roughness:.93,roughnessMap:leatherRoughness,metalness:0,bumpMap:leatherRelief,bumpScale:.7,clearcoat:0,specularIntensity:.24});leather.userData.metricTile=36;
  leather.color.setRGB(1.6,1.6,1.6,THREE.LinearSRGBColorSpace);
  const rubber=mat({color:0x08090a,roughness:.8,metalness:0});
  const black=mat({color:0x050607,roughness:.69,metalness:.04});
  const satin=physical({color:0x141619,roughness:.39,metalness:.2,clearcoat:.12,clearcoatRoughness:.31});
  const brushedSteel=texture(512,512,(c,w,h)=>{c.fillStyle='#b0b0b0';c.fillRect(0,0,w,h);for(let i=0;i<1400;i++){const v=140+Math.round(random()*80);c.strokeStyle=`rgba(${v},${v},${v},.35)`;c.lineWidth=.2+random()*.6;c.beginPath();c.arc(w/2,h/2,i*.24,0,Math.PI*2);c.stroke();}});brushedSteel.colorSpace=THREE.NoColorSpace;brushedSteel.wrapS=brushedSteel.wrapT=THREE.RepeatWrapping;
  const metal=physical({color:0xbfc2c5,roughness:.29,roughnessMap:brushedSteel,bumpMap:brushedSteel,bumpScale:.006,metalness:1,clearcoat:.04,clearcoatRoughness:.2});metal.userData.metricTile=64;
  const darkMetal=mat({color:0x282b2d,roughness:.36,metalness:.82});
  const orange=physical({color:0xc6520e,roughness:.23,metalness:.96,clearcoat:.3,clearcoatRoughness:.22});
  const gold=mat({color:0xac8535,roughness:.28,metalness:.95});
  const red=mat({color:0x87251c,roughness:.38,metalness:.13});
  function metricUV(geometry,tile){
    const position=geometry.attributes.position,normal=geometry.attributes.normal;
    const uv=new Float32Array(position.count*2);
    for(let i=0;i<position.count;i++){const nx=Math.abs(normal.getX(i)),ny=Math.abs(normal.getY(i)),nz=Math.abs(normal.getZ(i));let u,v;
      if(nz>=nx&&nz>=ny){u=position.getX(i);v=position.getY(i);}else if(nx>=ny){u=position.getZ(i);v=position.getY(i);}else{u=position.getX(i);v=position.getZ(i);}
      uv[i*2]=u/tile;uv[i*2+1]=v/tile;
    }geometry.setAttribute('uv',new THREE.BufferAttribute(uv,2));return geometry;
  }
  function mesh(g,m,name,pos=[0,0,0],rot=[0,0,0],parent=root){const mapped=(Array.isArray(m)?m:[m]).find(material=>material.userData.metricTile);if(mapped)metricUV(g,mapped.userData.metricTile);resources.geometries.add(g);const o=new THREE.Mesh(g,m);o.name=name;o.position.set(...pos);o.rotation.set(...rot);o.castShadow=true;o.receiveShadow=true;parent.add(o);return o;}
  function rounded(w,h,d,r,m,name,pos,rot,parent){return mesh(new RoundedBoxGeometry(w,h,d,3,r),m,name,pos,rot,parent);}
  function box(w,h,d,m,name,pos,rot,parent){return mesh(new THREE.BoxGeometry(w,h,d),m,name,pos,rot,parent);}
  function cylinder(r,h,m,name,pos,rot=[Math.PI/2,0,0],segments=64,parent){return mesh(new THREE.CylinderGeometry(r,r,h,segments),m,name,pos,rot,parent);}
  function ring(ro,ri,d,m,name,pos,rot=[0,0,0],parent){const s=new THREE.Shape();s.absarc(0,0,ro,0,Math.PI*2,false);const hole=new THREE.Path();hole.absarc(0,0,ri,0,Math.PI*2,true);s.holes.push(hole);if(name==='Machined silver bayonet ring'){for(const angle of [36,139,184,228,310]){const a=angle*Math.PI/180,p=new THREE.Path();p.absarc(26.7*Math.cos(a),26.7*Math.sin(a),1.5,0,Math.PI*2,true);s.holes.push(p);}}const bevel=name==='Machined silver bayonet ring'?.24:Math.min(.12,d*.18);return mesh(new THREE.ExtrudeGeometry(s,{depth:d,bevelEnabled:true,bevelSegments:4,bevelSize:bevel,bevelThickness:bevel,curveSegments:96}),m,name,pos,rot,parent);}
  function roundPath(x,y,w,h,r){const s=new THREE.Shape();s.moveTo(x+r,y);s.lineTo(x+w-r,y);s.quadraticCurveTo(x+w,y,x+w,y+r);s.lineTo(x+w,y+h-r);s.quadraticCurveTo(x+w,y+h,x+w-r,y+h);s.lineTo(x+r,y+h);s.quadraticCurveTo(x,y+h,x,y+h-r);s.lineTo(x,y+r);s.quadraticCurveTo(x,y,x+r,y);return s;}
  const labelCache=new Map();
  function label(text,w,h,pos,rot=[0,0,0],options={}){
    const key=JSON.stringify([text,options]);let m=labelCache.get(key);
    if(!m){const mapWidth=options.mapWidth||(text==='SONY'?1024:[...text].length<=2?256:512);const mapHeight=Math.min(mapWidth,Math.max(64,Math.round(mapWidth*h/w)));const t=texture(mapWidth,mapHeight,(c,cw,ch)=>{c.clearRect(0,0,cw,ch);c.fillStyle=options.color||'#d9dbdc';c.textAlign='center';c.textBaseline='alphabetic';c.font=`${options.weight||500} ${ch*.75}px ${options.font||'Arial, sans-serif'}`;const metrics=c.measureText(text),actualWidth=Math.max(1,metrics.width),ascent=metrics.actualBoundingBoxAscent||ch*.56,descent=metrics.actualBoundingBoxDescent||ch*.08;c.save();c.translate(cw/2,ch/2);c.scale(cw*.92/actualWidth,ch*.8/(ascent+descent));c.fillText(text,0,(ascent-descent)*.5);c.restore();});if(options.image&&typeof Image!=='undefined')ready.push(new Promise(resolve=>{const image=new Image();image.decoding='async';image.onload=()=>{if(!disposed){t.image=image;t.needsUpdate=true;}resolve();};image.onerror=()=>resolve();image.src=new URL(options.image,import.meta.url).href;}));m=new THREE.MeshStandardMaterial({map:t,transparent:true,roughness:.8,metalness:0,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2});resources.materials.add(m);labelCache.set(key,m);}
    const o=mesh(new THREE.PlaneGeometry(w,h),m,'Marking · '+text,pos,rot);o.castShadow=false;return o;
  }
  const M=Math.PI, front=[0,0,0], back=[0,M,0], top=[-M/2,0,0], left=[0,-M/2,0], right=[0,M/2,0], bottom=[M/2,0,0];

  // The opening is cut through the body, so the recessed sensor can be viewed at any angle.
  const silhouette=roundPath(-64.5,-45,129,72,5.5);const mountHole=new THREE.Path();mountHole.absarc(11,-6,27.5,0,2*M,true);silhouette.holes.push(mountHole);
  mesh(new THREE.ExtrudeGeometry(silhouette,{depth:40.5,steps:1,bevelEnabled:true,bevelSegments:3,bevelSize:.6,bevelThickness:.6,curveSegments:28}),[body,plainBody],'Magnesium body with open mount',[0,0,-20.5]);
  rounded(128,71,4.4,3.2,body,'Rear body plate',[0,-9.5,-23]);
  rounded(127,2,39,1,black,'Top seam',[0,26,-.5]);
  rounded(128,2.8,42,1.2,rubber,'Lower body edge',[0,-45.2,-.2]);

  // Continuous lofted superellipse. The upper front has the actual finger recess;
  // the lower grip grows into the rounded palm support instead of a rounded cube.
  function gripGeometry(){
    const rings=50,segments=96,positions=[],uv=[],indices=[];
    const profile=[[-45,35,15.5],[-42,40.5,17.1],[-28,43.5,17.5],[-14,44,17.5],[-3,39,17.2],[7,36.3,17],[15,39.5,17.1],[23,44,17.5],[29,43,17.1],[31,39,15.7]];
    function shapeAt(y){let i=0;while(i<profile.length-2&&y>profile[i+1][0])i++;const a=profile[i],b=profile[i+1],f=THREE.MathUtils.smoothstep(y,a[0],b[0]);return [THREE.MathUtils.lerp(a[1],b[1],f),THREE.MathUtils.lerp(a[2],b[2],f)];}
    for(let j=0;j<=rings;j++){const y=-45+j/rings*76,[forward,rx]=shapeAt(y),rear=-20.5,cz=(forward+rear)/2,rz=(forward-rear)/2;for(let i=0;i<=segments;i++){const a=i/segments*Math.PI*2,cos=Math.cos(a),sin=Math.sin(a),n=3.2;positions.push(-47.5+Math.sign(cos)*Math.pow(Math.abs(cos),2/n)*rx,y,cz+Math.sign(sin)*Math.pow(Math.abs(sin),2/n)*rz);uv.push(i/segments*155/36,(y+45)/36);}}
    for(let j=0;j<rings;j++)for(let i=0;i<segments;i++){const a=j*(segments+1)+i,b=a+segments+1;indices.push(a,b,a+1,b,b+1,a+1);}
    const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));geometry.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));geometry.setIndex(indices);geometry.computeVertexNormals();geometry.userData.continuousUV=true;return geometry;
  }
  const gripSurface=gripGeometry();resources.geometries.add(gripSurface);const grip=new THREE.Mesh(gripSurface,leather);grip.name='Anatomical hand grip with finger recess';grip.castShadow=grip.receiveShadow=true;root.add(grip);
  rounded(34.8,10.5,59,3.8,body,'Sloping grip shoulder',[-48,26.5,10.6],[.035,0,0]);
  rounded(25,12,4.2,4.2,leather,'Rear thumb rest',[-49,17.5,-25.7],[0,0,-.13]);
  rounded(29,49,2,3.2,leather,'Rear leather panel',[-49,-14,-26]);
  rounded(17,58,1.5,3,leather,'Front right body covering',[54,-10,21.4]);

  // Sloping EVF housing, independent hotshoe and rear rubber eyecup.
  const hump=new THREE.Shape();hump.moveTo(-17,26);hump.lineTo(-15,40);hump.lineTo(-7,48.8);hump.quadraticCurveTo(-5,50,0,50);hump.lineTo(25,50);hump.quadraticCurveTo(28,49.5,30,45);hump.lineTo(36,27);hump.closePath();
  const humpGeometry=new THREE.ExtrudeGeometry(hump,{depth:42,bevelEnabled:true,bevelSegments:5,bevelSize:1.35,bevelThickness:1,curveSegments:32});
  const hp=humpGeometry.attributes.position;
  for(let i=0;i<hp.count;i++){const x=hp.getX(i),y=hp.getY(i),z=hp.getZ(i),height=THREE.MathUtils.clamp((y-26)/24,0,1);hp.setX(i,9+(x-9)*.91);hp.setZ(i,z*(1-height*.16));}humpGeometry.computeVertexNormals();
  mesh(humpGeometry,body,'Tapered viewfinder housing',[0,0,-22.4]);
  label('SONY',26,26/5.5,[9,39.3,17.5],[-.28,0,0],{font:'Georgia, serif',weight:700,image:'./gear-sony-wordmark.png'});
  label('α',7.5,7.5/1.368,[50.3,17,22.2],front,{font:'Georgia, serif',weight:500,image:'./gear-alpha-mark.png'});label('7',3.9,3.9/.857,[50.3,10.2,22.2],front,{weight:500,image:'./gear-seven-mark.png'});
  const shoe = new THREE.Group();shoe.name='Multi-interface accessory shoe';shoe.position.set(10.5,50.7,-7);root.add(shoe);
  box(19.5,1.4,19,black,'Hotshoe base',[0,0,0],[0,0,0],shoe);
  box(1.5,2.6,17,metal,'Hotshoe left rail',[-9.2,1.6,0],[0,0,0],shoe);box(1.5,2.6,17,metal,'Hotshoe right rail',[9.2,1.6,0],[0,0,0],shoe);
  box(15.5,.7,15,darkMetal,'Hotshoe contact plate',[0,1.05,0],[0,0,0],shoe);
  for(let i=0;i<9;i++)box(.75,.35,2.5,gold,'Hotshoe gold contact '+i,[-6+i*1.5,1.6,7.1],[0,0,0],shoe);
  const eyecupShape=roundPath(-17.8,-13,35.6,26,6.8);const eyeHole=roundPath(-12.8,-9.3,25.6,18.6,3.2);eyecupShape.holes.push(new THREE.Path(eyeHole.getPoints(40).reverse()));
  mesh(new THREE.ExtrudeGeometry(eyecupShape,{depth:7.8,bevelEnabled:true,bevelSegments:4,bevelSize:.65,bevelThickness:.65,curveSegments:30}),rubber,'Hollow moulded rubber eyecup',[10.5,36.3,-36.6]);
  rounded(26.5,18.5,1.3,3.7,black,'Eyecup optical housing',[10.5,36.7,-30.7]);
  const evfMap=texture(256,192,(c,w,h)=>{const g=c.createLinearGradient(0,0,w,h);g.addColorStop(0,'#05120d');g.addColorStop(.55,'#111a24');g.addColorStop(.72,'#1b3d2c');g.addColorStop(1,'#040708');c.fillStyle=g;c.fillRect(0,0,w,h);c.fillStyle='rgba(129,152,110,.22)';c.beginPath();c.ellipse(w*.6,h*.6,w*.22,h*.27,.5,0,2*M);c.fill();});
  const evfMat=new THREE.MeshPhysicalMaterial({map:evfMap,color:0x71887b,roughness:.13,metalness:.2,clearcoat:1,clearcoatRoughness:.07});resources.materials.add(evfMat);
  rounded(18,12.5,.7,1.6,evfMat,'Viewfinder optical glass',[10.5,36.8,-31.6]);
  rounded(12,4,3,1.5,rubber,'Eyecup lower pad',[10.5,23.2,-35]);
  cylinder(3.5,2,black,'Dioptre adjustment wheel',[30.2,35.9,-26],[0,0,M/2],24);

  // Orange E-mount, silver bayonet, recess, contact pins and 35.9 × 23.9 sensor.
  ring(30.4,28.6,2.1,orange,'Anodised copper-orange E-mount',[11,-6,21.1]);
  ring(28.85,24.4,3.7,metal,'Machined silver bayonet ring',[11,-6,23.2]);
  ring(24.42,23.2,1.3,darkMetal,'Inner bayonet seating',[11,-6,26.9]);
  const tube=mesh(new THREE.CylinderGeometry(24.0,24.0,15.5,128,1,true),new THREE.MeshStandardMaterial({color:0x020304,roughness:1,metalness:0,side:THREE.DoubleSide}),'Mount interior barrel',[11,-6,14.4],[M/2,0,0]);resources.materials.add(tube.material);tube.castShadow=false;tube.receiveShadow=false;
  rounded(42,29.5,2.2,1.6,black,'Sensor chamber',[11,-6,5]);
  rounded(38,26,1.3,.45,darkMetal,'Sensor metal carrier',[11,-6,7.6]);
  const sensorMap=texture(768,512,(c,w,h)=>{const g=c.createLinearGradient(0,0,w,h);g.addColorStop(0,'#3b3566');g.addColorStop(.36,'#2b4057');g.addColorStop(.7,'#244b51');g.addColorStop(1,'#325447');c.fillStyle=g;c.fillRect(0,0,w,h);c.fillStyle='rgba(16,24,43,.13)';for(let x=0;x<w;x+=3)c.fillRect(x,0,1,h);for(let y=0;y<h;y+=3)c.fillRect(0,y,w,1);});
  const sensorMat=new THREE.MeshPhysicalMaterial({map:sensorMap,roughness:.11,metalness:.08,iridescence:.32,iridescenceIOR:1.38,iridescenceThicknessMinimum:230,iridescenceThicknessMaximum:290,clearcoat:1,clearcoatRoughness:.08});resources.materials.add(sensorMat);
  box(35.9,23.9,.45,sensorMat,'Full-frame image sensor',[11,-6,8.64]);
  rounded(37,.35,.5,.1,metal,'Sensor lower edge',[11,-18.2,9.1]);
  for(let i=0;i<10;i++){const a=(224+i*8)*M/180;cylinder(.55,1.1,gold,'Mount signal pin '+(i+1),[11+21.3*Math.cos(a),-6+21.3*Math.sin(a),22.2],undefined,12);}
  for(const angle of [36,139,184,228,310]){const a=angle*M/180;const x=11+26.7*Math.cos(a),y=-6+26.7*Math.sin(a);cylinder(1.36,1.2,darkMetal,'Bayonet screw shank',[x,y,26.2],undefined,32);cylinder(1.18,.38,metal,'Recessed silver screw head',[x,y,26.64],undefined,32);box(1.6,.18,.08,black,'Screw slot',[x,y,26.86],[0,0,a]);box(.18,1.6,.08,black,'Screw cross slot',[x,y,26.87],[0,0,a]);}
  for(const a of [M*.12,M*.79,M*1.48]){const lug=new THREE.Shape();lug.absarc(0,0,24.05,a,a+.43,false);lug.absarc(0,0,22.7,a+.43,a,true);lug.closePath();mesh(new THREE.ExtrudeGeometry(lug,{depth:1.1,bevelEnabled:false,curveSegments:24}),darkMetal,'Bayonet locking tab',[11,-6,26.7]);}
  label('E-mount',12,2,[11,20.7,27.15]);
  cylinder(1.25,.35,mat({color:0xdfe3e5,roughness:.6}),'White lens alignment index',[11,23.3,26.6],undefined,20);
  rounded(6.5,11,3.6,2.6,black,'Lens release button',[-16.5,-28.5,22.6],[0,0,-.45]);
  cylinder(2.5,1.2,black,'Front focus assist lamp',[-21,23,23.1],undefined,28);
  cylinder(1.2,.3,mat({color:0x55423b,roughness:.25}),'Assist lamp lens',[-21,23,23.8],undefined,20);
  rounded(14,5,3.3,2.1,darkMetal,'Front grip command wheel',[-48,24,41.8],[0,0,.06]);
  for(let i=0;i<12;i++)box(.4,4,.5,black,'Front wheel groove '+i,[-54+i,24,43.6]);

  // Real raised knurled dials, not a graphic printed onto the top of a box.
  function knurledDial(x,y,z,r,height,name,mode=false){
    const group=new THREE.Group();group.name=name;group.position.set(x,y,z);root.add(group);
    cylinder(r,height,satin,name+' core',[0,0,0],[0,0,0],64,group);
    cylinder(r-.7,.7,body,name+' crown',[0,height/2+.22,0],[0,0,0],64,group);
    const teethG=new THREE.BoxGeometry(.3,height*.76,.42),teeth=new THREE.InstancedMesh(teethG,satin,96);resources.geometries.add(teethG);teeth.name=name+' knurled rim';const d=new THREE.Object3D();for(let i=0;i<96;i++){const a=i/96*2*M;d.position.set(Math.cos(a)*(r-.08),0,Math.sin(a)*(r-.08));d.rotation.y=-a;d.updateMatrix();teeth.setMatrixAt(i,d.matrix);}group.add(teeth);teeth.castShadow=true;
    if(mode){
      const disk=texture(1024,1024,(c,w,h)=>{c.clearRect(0,0,w,h);const labels=['P','A','S','M','1','2','3','AUTO'];for(let i=0;i<labels.length;i++){const a=-M/2+i/8*2*M;c.save();c.translate(w/2+Math.cos(a)*w*.34,h/2+Math.sin(a)*h*.34);c.rotate(a+M/2);if(i===7){c.fillStyle='#4c9e98';c.fillRect(-92,-42,184,84);}c.fillStyle='#eceeeb';c.textAlign='center';c.textBaseline='alphabetic';c.font=i===7?'500 60px Arial':'500 88px Arial';c.fillText(labels[i],0,0);c.restore();}});const m=new THREE.MeshStandardMaterial({map:disk,transparent:true,roughness:.7,depthWrite:false});resources.materials.add(m);mesh(new THREE.PlaneGeometry(r*1.95,r*1.95),m,'Mode dial markings',[0,height/2+.65,0],top,group);
      cylinder(2.1,1.1,black,'Mode lock release',[0,height/2+.7,0],[0,0,0],24,group);
    }
    return group;
  }
  knurledDial(-18,30.8,-1,10.1,6.2,'Mode selection dial',true);
  ring(11,9.8,1.6,black,'Still/movie/S&Q collar',[-18,26.6,-1],top);
  label('S&Q',5,1.7,[-10.4,27.9,2.5],top);label('●',1.8,1.8,[-27.7,27.9,1.8],top,{color:'#d0d0cc'});
  knurledDial(-42.2,30.2,-12.2,7.5,4.5,'Exposure command dial');
  knurledDial(-57.1,29.9,-6.2,7.1,5,'Rear command dial');
  cylinder(1.7,1.4,black,'Rear command dial central lock',[-57.1,33.2,-6.2],[0,0,0],24);
  const shutterBase=rounded(22,3,25,6,satin,'Shutter switch plinth',[-49,34.1,34.5],[.13,0,0]);
  cylinder(7.4,2.1,darkMetal,'Power switch ring',[-49,36,35],[0,0,0],64);
  cylinder(5.7,1.3,satin,'Shutter release',[-49,37.4,35],[0,0,0],64);
  box(3,1.2,4,black,'Power switch lever',[-43.3,36.2,38.5],[0,-.4,0]);
  label('ON',3,1.5,[-56.2,35.2,32.1],top);label('OFF',3.8,1.5,[-56.7,35.2,37],top);
  cylinder(3.7,1.3,black,'Top custom button C2',[-32,29.4,14],[0,0,0],32);label('C2',4.4,2.6,[-32,30.15,14],top);
  cylinder(4.1,1.1,black,'Video record button',[-48,31.3,9.5],[0,0,0],32);ring(2.9,2.4,.35,red,'Record red ring',[-48,32,9.5],top);
  label('α7 V',10,2.9,[48.8,28.1,-14.7],top,{font:'Georgia, serif'});
  label('⦿',5,3,[48,28.15,8],top);

  // Four-axis LCD assembly, bezel and hinge; screen is real glass over a dark panel.
  rounded(79.4,53.3,4.4,2.1,black,'Articulating rear display outer frame',[14,-12.2,-28.4]);
  rounded(75.4,49.6,.8,1.2,rubber,'LCD raised inner bezel',[14,-11.8,-31]);
  const screenMap=texture(1024,768,(c,w,h)=>{const g=c.createLinearGradient(0,0,w,h);g.addColorStop(0,'#202326');g.addColorStop(.48,'#151719');g.addColorStop(1,'#0b0d10');c.fillStyle=g;c.fillRect(0,0,w,h);});
  const screenMat=new THREE.MeshPhysicalMaterial({map:screenMap,color:0x707678,roughness:.12,metalness:0,clearcoat:1,clearcoatRoughness:.06});resources.materials.add(screenMat);
  rounded(70.5,43.8,.5,.7,screenMat,'Rear LCD glass',[14,-10.4,-31.65]);
  label('SONY',9,1.8,[14,-36,-31.5],back,{font:'Georgia, serif',weight:700});
  rounded(5.6,48,5.1,1.6,body,'Display articulated hinge',[55.4,-12,-28.4]);
  for(const y of [-27,-12,3])cylinder(2.9,5.8,satin,'LCD hinge knuckle',[55.5,y,-28.5],[0,0,0],28);
  rounded(48,2.5,3.6,1,body,'Display tilt hinge',[13,15,-27.2]);

  function rearButton(x,y,r,text,name){cylinder(r,1.8,rubber,name,[x,y,-28.3],undefined,32);if(text)label(text,r*1.5,r*.9,[x,y,-29.35],back);}
  rearButton(53.4,22.1,4,'C3','Rear custom button C3');
  rounded(13,6,2,2.2,rubber,'Menu button',[39.8,22,-28.3]);label('MENU',9,2.4,[39.8,22,-29.5],back);
  rearButton(-23.6,22,3.9,'C1','Rear custom button C1');rearButton(-37,21,4.7,'AF-ON','AF-ON focus button');rearButton(-58,22,3.4,'AEL','Auto exposure lock button');
  rearButton(-37,7.5,4.8,'','Multi-selector joystick');
  const joyTexture=texture(128,128,(c,w,h)=>{c.fillStyle='#1a1c20';c.fillRect(0,0,w,h);c.fillStyle='#3a3c40';for(let y=8;y<h;y+=13)for(let x=8;x<w;x+=13){c.beginPath();c.arc(x+(y%2)*5,y,2.2,0,2*M);c.fill();}});const jm=mat({map:joyTexture,roughness:.85});mesh(new THREE.CircleGeometry(3.3,32),jm,'Joystick textured face',[-37,7.5,-29.32],back);
  rearButton(-37,-3.4,3.2,'Fn','Function button');
  cylinder(10.5,2.6,black,'Rear control-wheel base',[-39,-20,-28.4],undefined,64);
  ring(9.1,5,1.3,darkMetal,'Rear multi-control wheel',[-39,-20,-31],back);
  rearButton(-39,-20,4.2,'','Control-wheel centre select');
  for(let i=0;i<44;i++){const a=i/44*2*M;box(.28,1.3,.4,satin,'Rear wheel knurl '+i,[-39+8.15*Math.cos(a),-20+8.15*Math.sin(a),-32.4],[0,0,a-M/2]);}
  label('DISP',6.1,1.6,[-39,-8.4,-29.7],back);label('ISO',4.5,1.5,[-51,-20,-29.6],back);label('◁',2.5,2.1,[-27.2,-20,-29.6],back);label('⌄',2.7,2.1,[-39,-31.3,-29.6],back);
  rearButton(-29.3,-37,3.2,'▶','Playback button');rearButton(-44.4,-37,3.2,'▱','Delete / custom C4 button');label('C4',3.8,1.7,[-50.7,-34.5,-28.9],back);
  cylinder(1,.35,mat({color:0x8d1813,roughness:.3}),'Access indicator',[-56,-37,-27.4],undefined,16);

  // Body side doors and ports, visible seams, engraved port labels and strap lugs.
  rounded(1.7,58,29,2.3,leather,'Leather-covered memory-card door',[-65.6,-8,1.8]);
  rounded(1.2,16.5,7.1,1.8,black,'Memory-card release latch',[-66.7,-12,-8]);
  label('OPEN',7,2.1,[-67.45,-5.8,-8],left);
  for(let row=0;row<5;row++)for(let col=0;col<3;col++)rounded(.6,.8,.8,.15,rubber,'Card-latch raised dot',[-67.5,-9.2-row*1.4,-9.5+col*1.4]);
  // Connector flaps stay closed, matching the supplied product photographs.
  rounded(1.35,58,27,1.8,black,'Connector door backing',[65.35,-7.5,1.4]);
  rounded(1.2,18.5,26,1.5,body,'Upper audio connector cover',[66.05,12.5,1.4]);
  rounded(1.2,24.6,26,1.25,body,'USB and HDMI connector cover',[66.05,-10,1.4]);
  rounded(1.25,12.4,26,1.2,body,'Lower connector cover',[66.05,-29.7,1.4]);
  for(const y of [3,-22.8])box(.6,.48,24.7,black,'Port-cover narrow seam',[66.75,y,1.4]);
  rounded(.7,2.2,7,1,black,'Connector-cover opening notch',[66.9,-28.1,1.5]);
  for(const x of [-65.7,65.7]){
    const side=x<0?-1:1;
    rounded(2.6,6,8.3,1.7,metal,'Strap eyelet support',[x,22.5,2.5]);
    const torus=mesh(new THREE.TorusGeometry(3.7,.8,10,32),metal,'Metal strap eyelet',[x+side*2.2,22.5,2.6],[0,M/2,0]);torus.scale.y=.83;
    cylinder(1.2,.8,darkMetal,'Eyelet anchor screw',[x+side*1.5,22.4,2.5],[0,0,M/2],20);
  }
  // Underside: battery door, tripod socket, cooling ribs and generic product label.
  rounded(30,1.2,33,3.4,rubber,'Battery compartment door',[-47,-47.15,12]);
  rounded(12,.8,4,1.1,darkMetal,'Battery door latch',[-46,-47.9,3.7]);
  box(7,.35,1.3,black,'Battery latch slider',[-46,-48.4,3.7]);
  ring(4.5,2.6,.7,metal,'Tripod socket metal surround',[9,-47,-1.5],bottom);
  cylinder(2.65,2.2,black,'Recessed tripod socket',[9,-46.7,-1.5],[0,0,0],32);
  for(let i=0;i<8;i++)box(.5,.65,3.5,darkMetal,'Tripod thread detail',[6.2+i*.8,-47.4,-1.5]);
  for(let i=0;i<13;i++)rounded(.75,.3,21,.25,black,'Underside cooling rib '+i,[-20+i*2.35,-47.15,-3.5]);
  const labelMap=texture(1024,384,(c,w,h)=>{c.fillStyle='#17191b';c.fillRect(0,0,w,h);c.fillStyle='#969a9d';c.font='bold 45px Arial';c.fillText('SONY',32,72);c.font='32px Arial';c.fillText('Interchangeable Lens Digital Camera',32,127);c.fillText('MODEL ILCE-7M5',32,181);c.fillText('7.2V        E-mount        CE',32,240);c.font='24px Arial';c.fillText('Reconstructed product label',32,310);});const labelMat=mat({map:labelMap,roughness:.8});mesh(new THREE.PlaneGeometry(29,11),labelMat,'Generic underside product label',[32,-47.25,-3.5],bottom);
  // Source serial / QR details are deliberately not copied into the public model.
  for(const [x,z] of [[-59,-12],[-31,-12],[56,-12],[54,14],[24,14]]){cylinder(1.25,.35,darkMetal,'Underside assembly screw',[x,-47.2,z],[0,0,0],20);box(1.7,.16,.22,black,'Underside screw slot',[x,-47.5,z]);}
  root.userData.ready=Promise.all(ready);
  root.userData.resources=resources;
  root.userData.partCount=0;root.traverse(o=>{if(o.isMesh)root.userData.partCount++;});
  root.userData.dispose=()=>{disposed=true;for(const g of resources.geometries)g.dispose();for(const m of resources.materials)m.dispose();for(const t of resources.textures)t.dispose();};
  return root;
}
