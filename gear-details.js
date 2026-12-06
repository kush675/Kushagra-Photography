import * as THREE from 'three';
import {RoundedBoxGeometry} from './gear-rounded-box.js';
import {addTopControls} from './gear-top-controls.js';
import {addOpticalHardware} from './gear-optics.js';
import {addUndersideDetails} from './gear-underside.js';
import {fitManualMarkings} from './gear-conforming-marks.js';

export function addReferenceDetails(root,measurements,surface){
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
  const map=texture(512,192,(c,cw,ch)=>{
   c.clearRect(0,0,cw,ch);c.fillStyle=c.strokeStyle=options.color||'#e2e3df';
   if(options.icon){
    c.save();c.translate(cw/2,ch/2);c.scale(cw/w,ch/h);
    if(options.icon==='focal'){c.lineWidth=.28;c.beginPath();c.arc(0,0,1.20,0,2*M);c.stroke();c.fillRect(-2.5,-.14,5,.28);}
    if(options.icon==='index')c.fillRect(-w*.46,-h*.46,w*.92,h*.92);
    c.restore();
   }else{
    c.font=`${options.weight||500} 140px ${options.font||'Arial,sans-serif'}`;c.textAlign='center';c.textBaseline='middle';
    const measured=c.measureText(text).width;c.save();c.translate(cw/2,ch/2);c.scale(cw*.91/Math.max(1,measured),1);c.fillText(text,0,6);c.restore();
   }
  });
  const m=mat({map,transparent:true,depthWrite:false,roughness:.78,metalness:0,polygonOffset:true,polygonOffsetFactor:-2});
  const o=mesh(new THREE.PlaneGeometry(w,h),m,'Marking · '+text,pos,rot,parent);o.castShadow=false;
  // Underside labels are fitted to their measured surface in gear-underside.
  if(!parent.name.startsWith('Details seated directly'))o.userData.projectedLabel={text:text||options.icon,width:w,height:h,support:options.support||'parent'};
  return o;
 }
 addTopControls({root:controlsRoot,resources,texture,mat,mesh,rounded,box,cylinder,ring,label,materials:{body,rubber,black,satin,metal,darkMetal,red},M});
 for(const o of controlsRoot.children){
  const n=o.name,p=o.position;
  if(/P A S M|Still|Mode collar|Selector tab|Fixed mode/.test(n)){p.x+=10.1;p.y-=3.1;p.z-=5.8;}
  else if(n==='Inner rear dial seated spindle')p.set(-31.60,25.50,-14.70);
  else if(n==='Inner rear command wheel')p.set(-31.60,27.55,-14.70);
  else if(n==='Outer rear dial seated spindle')p.set(-51.30,25.50,-10.95);
  else if(n==='Outer rear command wheel with centre lock')p.set(-51.30,27.60,-10.95);
  else if(n.startsWith('C2 ')||n==='Marking · C2'){p.x+=5.62;p.y-=5.15;p.z-=8.8;}
  else if(n.startsWith('Record ')){p.x+=7.0;p.y-=5.05;p.z-=8.7;}
  else if(n==='Seated power switch and shutter assembly'){p.set(-39.40,22.40,21.05);const plinth=o.getObjectByName('Shutter shoulder integrated plinth');if(plinth)o.remove(plinth);for(const text of ['OFF','ON']){const mark=o.getObjectByName('Marking · '+text);if(mark)mark.position.y=2.10;}}
  else if(n==='Sensor focal plane mark')p.set(45.8,24.54,8.4);
  else if(n==='Marking · α7 V')p.set(45.5,24.85,-19.5);
 }

 const optics=addOpticalHardware(root,resources,{texture,mat,mesh,label,cylinder,ring});
 root.userData.ready=Promise.all([root.userData.ready,optics.ready]);
 // Contact plate, rails and fine electrical pins replace the empty AI hot shoe.
 const shoe=new THREE.Group();shoe.name='Multi interface hot shoe contacts';root.add(shoe);
 rounded(16.2,.50,19.7,.35,black,'Hot shoe spring plate',[10.4,42.95,-9.3],undefined,shoe);
 for(const x of [1.5,19.3])rounded(.85,.60,20.4,.2,darkMetal,'Hot shoe steel rail',[x,43.50,-9.3],undefined,shoe);
 cylinder(.94,.13,metal,'Hot shoe central contact',[10.4,43.34,-8.0],[0,0,0],32,shoe);
 const gold=mat({color:0xb99b5a,metalness:.78,roughness:.38});
 for(let i=0;i<24;i++)box(.29,.10,1.30,gold,'Hot shoe electrical contact '+(i+1),[5.20+i*.45,43.34,.1],undefined,shoe);
 for(const x of [4.1,16.6])cylinder(.55,.12,darkMetal,'Hot shoe fastener',[x,43.32,-15.1],[0,0,0],20,shoe);

 const under=addUndersideDetails(root,resources,{texture,mat,mesh,label,cylinder,ring},surface);
 // Fit after the final control translations, and only against the real support.
 root.userData.manualMarkingFit=fitManualMarkings(root,resources);
 root.userData.manualDetailParts=0;for(const g of [controlsRoot,optics.group,shoe,under])g.traverse(o=>{if(o.isMesh)root.userData.manualDetailParts++;});
 root.userData.detailResources=resources;
 return {controlsRoot,shoe,under};
}
