import * as THREE from 'three';
import {RoundedBoxGeometry} from './gear-rounded-box.js';
import {addTopControls} from './gear-top-controls.js';

export function addReferenceDetails(root,measurements){
 const M=Math.PI,resources={geometries:new Set(),materials:new Set(),textures:new Set()};
 const controlsRoot=new THREE.Group();controlsRoot.name='Top controls rebuilt from the top photograph';root.add(controlsRoot);
 const texture=(w,h,paint)=>{const c=document.createElement('canvas');c.width=w;c.height=h;paint(c.getContext('2d'),w,h);const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=8;resources.textures.add(t);return t;};
 const mat=o=>{const m=new THREE.MeshStandardMaterial(o);resources.materials.add(m);return m;};
 const grain=texture(256,256,(c,w,h)=>{const d=c.createImageData(w,h);let seed=3927;for(let i=0;i<d.data.length;i+=4){seed=(Math.imul(seed,1664525)+1013904223)>>>0;const v=120+(seed&15);d.data[i]=d.data[i+1]=d.data[i+2]=v;d.data[i+3]=255;}c.putImageData(d,0,0);});grain.colorSpace=THREE.NoColorSpace;grain.wrapS=grain.wrapT=THREE.RepeatWrapping;
 const body=mat({color:0x202224,roughness:.78,metalness:0,bumpMap:grain,bumpScale:.025});
 const rubber=mat({color:0x0b0c0d,roughness:.87,metalness:0});
 const black=mat({color:0x08090a,roughness:.78,metalness:0});
 const satin=mat({color:0x151719,roughness:.63,metalness:.08});
 const metal=mat({color:0xb8babc,roughness:.36,metalness:.9});
 const darkMetal=mat({color:0x232527,roughness:.57,metalness:.15});
 const red=mat({color:0x9b291d,roughness:.63,metalness:0});
 function mesh(g,m,name,pos=[0,0,0],rot=[0,0,0],parent=controlsRoot){resources.geometries.add(g);const o=new THREE.Mesh(g,m);o.name=name;o.position.set(...pos);o.rotation.set(...rot);o.castShadow=true;o.receiveShadow=true;parent.add(o);return o;}
 const rounded=(w,h,d,r,m,n,p,rot,parent)=>mesh(new RoundedBoxGeometry(w,h,d,4,r),m,n,p,rot,parent);
 const box=(w,h,d,m,n,p,rot,parent)=>mesh(new THREE.BoxGeometry(w,h,d),m,n,p,rot,parent);
 const cylinder=(r,h,m,n,p,rot=[M/2,0,0],seg=64,parent)=>mesh(new THREE.CylinderGeometry(r,r,h,seg),m,n,p,rot,parent);
 const ring=(ro,ri,d,m,n,p,rot=[0,0,0],parent)=>{const s=new THREE.Shape();s.absarc(0,0,ro,0,2*M,false);const h=new THREE.Path();h.absarc(0,0,ri,0,2*M,true);s.holes.push(h);return mesh(new THREE.ExtrudeGeometry(s,{depth:d,bevelEnabled:true,bevelSegments:3,bevelSize:.025,bevelThickness:.025,curveSegments:64}),m,n,p,rot,parent);};
 function label(text,w,h,pos,rot=[0,0,0],options={},parent=controlsRoot){
  const map=texture(512,192,(c,cw,ch)=>{c.clearRect(0,0,cw,ch);c.fillStyle=options.color||'#e2e3df';c.font=`${options.weight||500} 140px Arial,sans-serif`;c.textAlign='center';c.textBaseline='middle';const measured=c.measureText(text).width;c.save();c.translate(cw/2,ch/2);c.scale(cw*.91/Math.max(1,measured),1);c.fillText(text,0,6);c.restore();});
  const m=mat({map,transparent:true,depthWrite:false,roughness:.78,metalness:0,polygonOffset:true,polygonOffsetFactor:-2});
  const o=mesh(new THREE.PlaneGeometry(w,h),m,'Marking · '+text,pos,rot,parent);o.castShadow=false;return o;
 }
 addTopControls({root:controlsRoot,resources,texture,mat,mesh,rounded,box,cylinder,ring,label,materials:{body,rubber,black,satin,metal,darkMetal,red},M});
 for(const o of controlsRoot.children){
  const n=o.name,p=o.position;
  if(/P A S M|Still|Mode collar|Selector tab|Fixed mode/.test(n)){p.x+=10.1;p.y-=3.1;p.z-=5.8;}
  else if(n==='Inner rear dial seated spindle')p.set(-31.60,25.50,-14.70);
  else if(n==='Inner rear command wheel')p.set(-31.60,27.55,-14.70);
  else if(n==='Outer rear dial seated spindle')p.set(-51.30,25.50,-10.95);
  else if(n==='Outer rear command wheel with centre lock')p.set(-51.30,27.60,-10.95);
  else if(n.startsWith('C2 ')||n==='Marking · C2'){p.x+=5.62;p.y-=4.85;p.z-=8.8;}
  else if(n.startsWith('Record ')){p.x+=7.0;p.y-=5.05;p.z-=8.7;}
  else if(n==='Seated power switch and shutter assembly'){p.set(-39.40,22.40,21.05);const plinth=o.getObjectByName('Shutter shoulder integrated plinth');if(plinth)o.remove(plinth);for(const text of ['OFF','ON']){const mark=o.getObjectByName('Marking · '+text);if(mark)mark.position.y=2.10;}}
  else if(n==='Sensor focal plane mark')p.set(45.8,25.36,8.4);
  else if(n==='Marking · α7 V')p.set(45.5,24.85,-19.5);
 }

 // Replace the inferred sensor face with the exact colour crop from the supplied
 // front photograph. It is a recessed glass surface, never a loading poster.
 const optical=new THREE.Group();optical.name='Reference sensor and E mount inscription';root.add(optical);
 const sensorMap=new THREE.TextureLoader().load(new URL('./gear-sensor-film.png',import.meta.url).href);sensorMap.colorSpace=THREE.SRGBColorSpace;sensorMap.anisotropy=8;resources.textures.add(sensorMap);
 const sensorMat=new THREE.MeshPhysicalMaterial({map:sensorMap,roughness:.24,metalness:.08,clearcoat:.35,clearcoatRoughness:.18});resources.materials.add(sensorMat);
 mesh(new THREE.PlaneGeometry(35.4,23.6),sensorMat,'Full frame optical sensor glass',[11.988,-6.30,10.90],undefined,optical);
 const band=new THREE.Shape(),a0=69*M/180,a1=111*M/180;
 band.absarc(0,0,27.1,a0,a1,false);band.lineTo(22.8*Math.cos(a1),22.8*Math.sin(a1));band.absarc(0,0,22.8,a1,a0,true);band.closePath();
 mesh(new THREE.ExtrudeGeometry(band,{depth:.25,bevelEnabled:false,curveSegments:64}),metal,'Clean engraved mount name panel',[11.988,-6.30,19.72],undefined,optical);
 label('E-mount',11.5,1.8,[11.988,18.65,20.02],[0,0,0],{color:'#e3e4df'},optical);
 // Contact plate, rails and fine electrical pins replace the empty AI hot shoe.
 const shoe=new THREE.Group();shoe.name='Multi interface hot shoe contacts';root.add(shoe);
 rounded(16.2,.50,19.7,.35,black,'Hot shoe spring plate',[10.4,42.95,-9.3],undefined,shoe);
 for(const x of [1.5,19.3])rounded(.85,.60,20.4,.2,darkMetal,'Hot shoe steel rail',[x,43.50,-9.3],undefined,shoe);
 cylinder(.94,.13,metal,'Hot shoe central contact',[10.4,43.34,-8.0],[0,0,0],32,shoe);
 const gold=mat({color:0xb99b5a,metalness:.78,roughness:.38});
 for(let i=0;i<24;i++)box(.29,.10,1.30,gold,'Hot shoe electrical contact '+(i+1),[5.20+i*.45,43.34,.1],undefined,shoe);
 for(const x of [4.1,16.6])cylinder(.55,.12,darkMetal,'Hot shoe fastener',[x,43.32,-15.1],[0,0,0],20,shoe);

 // Reprint distorted AI button text on small seated button faces, preserving
 // each control's measured location and surrounding original body geometry.
 const rear=new THREE.Group();rear.name='Corrected rear button legends';root.add(rear);
 const back=[0,M,0];
 const specs=[['C3',3.15,3.9],['C1',2.8,3.4],['AF-ON',3.55,5.4],['AEL',2.9,4.0],['Fn',2.40,3.2]];
 for(const [text,r,w] of specs){const p=measurements.rearMarkings[text].mm;
  cylinder(r,1.0,rubber,text+' seated face',[p[0],p[1],p[2]-.35],[M/2,0,0],64,rear);
  label(text,w,1.65,[p[0],p[1],p[2]-.87],back,{},rear);
 }
 const menu=measurements.rearMarkings.MENU.mm;
 rounded(8.4,3.9,.85,1.5,rubber,'Menu seated key face',[menu[0],menu[1],menu[2]-.28],undefined,rear);
 label('MENU',7.3,1.75,[menu[0],menu[1],menu[2]-.73],back,{weight:600},rear);
 for(const [text,w,h] of [['DISP',5.3,1.75],['ISO',3.2,1.6],['C4',2.9,1.5]]){const p=measurements.rearMarkings[text].mm;rounded(w+.6,h+.45,.5,.20,body,text+' print seat',[p[0],p[1],p[2]-.15],undefined,rear);label(text,w,h,[p[0],p[1],p[2]-.42],back,{},rear);}
 for(const name of ['play','delete']){const p=measurements.rearMarkings[name].mm;
  cylinder(2.55,1.0,rubber,name+' seated face',[p[0],p[1],p[2]-.35],[M/2,0,0],48,rear);
  const t=texture(256,256,(c,w,h)=>{c.clearRect(0,0,w,h);c.strokeStyle=c.fillStyle='#e2e3df';c.lineWidth=14;c.lineJoin='round';
   if(name==='play'){c.strokeRect(40,56,177,145);c.beginPath();c.moveTo(99,87);c.lineTo(165,129);c.lineTo(99,172);c.closePath();c.fill();}
   else{c.strokeRect(70,77,116,137);c.beginPath();c.moveTo(54,64);c.lineTo(202,64);c.moveTo(98,48);c.lineTo(158,48);c.moveTo(109,96);c.lineTo(109,191);c.moveTo(148,96);c.lineTo(148,191);c.stroke();}});
  const o=mesh(new THREE.PlaneGeometry(3.3,3.3),mat({map:t,transparent:true,roughness:.78,metalness:0,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2}),name+' icon',[p[0],p[1],p[2]-.87],back,rear);o.castShadow=false;
 }

 // Underside geometry follows the actual bottom photograph: a recessed panel,
 // battery hatch, slider, threaded tripod socket, grooves and assembly screws.
 const under=new THREE.Group();under.name='Underside rebuilt from the bottom photograph';root.add(under);
 const plateShape=new THREE.Shape();const x0=-41,y0=-15,w=82,h=30,r=2.5;
 plateShape.moveTo(x0+r,y0);plateShape.lineTo(x0+w-r,y0);plateShape.quadraticCurveTo(x0+w,y0,x0+w,y0+r);plateShape.lineTo(x0+w,y0+h-r);plateShape.quadraticCurveTo(x0+w,y0+h,x0+w-r,y0+h);plateShape.lineTo(x0+r,y0+h);plateShape.quadraticCurveTo(x0,y0+h,x0,y0+h-r);plateShape.lineTo(x0,y0+r);plateShape.quadraticCurveTo(x0,y0,x0+r,y0);
 const hole=new THREE.Path();hole.absarc(12-16.9,1.5+3.5,2.95,0,2*M,true);plateShape.holes.push(hole);
 const plateGeometry=new THREE.ExtrudeGeometry(plateShape,{depth:.58,bevelEnabled:true,bevelSegments:3,bevelSize:.10,bevelThickness:.08,curveSegments:64});
 mesh(plateGeometry,body,'Bottom plate with real tripod opening',[16.9,-44.45,-3.5],[M/2,0,0],under);
 function batteryOutline(inset){const s=new THREE.Shape(),l=-58.5+inset,rr=-32.1-inset,b=-13.4+inset;s.moveTo(l+2,b);s.lineTo(rr-2,b);s.quadraticCurveTo(rr,b,rr,b+2);s.lineTo(rr,10.0);s.bezierCurveTo(rr,18,-38,27.0-inset,-46.1,29.0-inset);s.bezierCurveTo(-54.5,30.0-inset,l,24,l,15);s.lineTo(l,b+2);s.quadraticCurveTo(l,b,l+2,b);return s;}
 for(const [inset,d,y,m,name] of [[0,.3,-44.9,black,'Battery hatch perimeter seal'],[.45,.28,-45.12,body,'Battery compartment hatch']])mesh(new THREE.ExtrudeGeometry(batteryOutline(inset),{depth:d,bevelEnabled:true,bevelSegments:3,bevelSize:.14,bevelThickness:.08,curveSegments:48}),m,name,[0,y,0],[M/2,0,0],under);
 rounded(7.4,.65,11.5,1.1,black,'Battery latch recessed track',[-45.2,-45.60,9.5],undefined,under);
 rounded(4.8,.48,8.7,.6,darkMetal,'Battery latch locking slider',[-45.2,-46.08,9.6],undefined,under);
 label('LOCK',5.8,1.45,[-51.6,-45.48,9.6],[M/2,0,M/2],{color:'#8b8d8e'},under);
 label('OPEN',5.8,1.45,[-38.6,-45.48,9.6],[M/2,0,M/2],{color:'#8b8d8e'},under);
 ring(4.10,2.95,.30,metal,'Tripod stainless threaded surround',[12,-45.29,1.5],[M/2,0,0],under);
 const bore=new THREE.CylinderGeometry(2.95,2.95,2.5,64,1,true);
 mesh(bore,mat({color:0x25272a,metalness:.55,roughness:.58,side:THREE.DoubleSide}),'Recessed tripod socket wall',[12,-44.1,1.5],[0,0,0],under);
 cylinder(2.9,.2,black,'Deep tripod socket floor',[12,-42.8,1.5],[0,0,0],64,under);
 for(let j=0;j<4;j++)mesh(new THREE.TorusGeometry(2.91,.075,8,64),metal,'Tripod internal thread '+j,[12,-45.0+j*.46,1.5],[M/2,0,0],under);
 const groove=mat({color:0x414345,roughness:.82,metalness:0});
 for(let j=0;j<14;j++){const z=-16.5+j*1.90;
  if(Math.abs(z-1.5)<4.4){for(const [x,width] of [[2.6,10.5],[23.2,10.5]])box(width,.025,.17,groove,'Fine underside channel',[x,-45.30,z],undefined,under);}
  else box(31.5,.025,.17,groove,'Fine underside channel',[12.8,-45.30,z],undefined,under);
 }
 rounded(17.5,.05,12.5,.8,darkMetal,'Inset blank identification plate',[-13.7,-45.30,3.0],undefined,under);
 const screwPoints=[[-21.4,10.5],[5.5,10.5],[18.9,10.5],[49.7,10.5],[-17.4,-11.6],[2.9,-11.6],[23.0,-11.6],[49.8,-11.6],[-56.3,-12.6],[-48.6,-12.7],[-55.0,24.0]];
 for(const [x,z] of screwPoints){
  cylinder(1.48,.20,black,'Underside screw recess',[x,-45.33,z],[0,0,0],40,under);
  cylinder(1.09,.16,darkMetal,'Underside screw head',[x,-45.48,z],[0,0,0],40,under);
  for(const a of [-.65,.92])box(1.45,.04,.20,black,'Screw cross slot',[x,-45.58,z],[0,a,0],under);
 }
 root.userData.manualDetailParts=0;for(const g of [controlsRoot,optical,shoe,rear,under])g.traverse(o=>{if(o.isMesh)root.userData.manualDetailParts++;});
 root.userData.detailResources=resources;
 return {controlsRoot,shoe,rear,under};
}
