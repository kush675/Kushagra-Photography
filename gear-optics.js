import * as THREE from 'three';

export function addOpticalHardware(root,resources,{texture,mat,mesh,label,cylinder,ring}){
 const M=Math.PI,C=[11.988,-6.30],group=new THREE.Group();group.name='Machined mount and coated optical sensor';root.add(group);
 const grain=texture(512,512,(c,w,h)=>{const p=c.createImageData(w,h);let seed=91;for(let y=0;y<h;y++)for(let x=0;x<w;x++){seed=(Math.imul(seed,1664525)+1013904223)>>>0;const radius=Math.hypot(x-w/2,y-h/2),v=127+3*Math.sin(radius*2.8)+(seed&3);const i=(y*w+x)*4;p.data[i]=p.data[i+1]=p.data[i+2]=v;p.data[i+3]=255;}c.putImageData(p,0,0);});grain.colorSpace=THREE.NoColorSpace;
 const machining=texture(256,256,(c,w,h)=>{const p=c.createImageData(w,h);for(let y=0;y<h;y++)for(let x=0;x<w;x++){const dx=x-w/2,dy=y-h/2,r=Math.max(1,Math.hypot(dx,dy)),i=(y*w+x)*4;p.data[i]=127.5-dy/r*127.5;p.data[i+1]=127.5+dx/r*127.5;p.data[i+2]=255;p.data[i+3]=255;}c.putImageData(p,0,0);});machining.colorSpace=THREE.NoColorSpace;
 const silver=new THREE.MeshPhysicalMaterial({color:0xc8cbce,metalness:1,roughness:.27,bumpMap:grain,bumpScale:.002,anisotropy:.78,anisotropyMap:machining,envMapIntensity:1.8});resources.materials.add(silver);
 const copper=mat({color:0xd36a24,metalness:.91,roughness:.22,envMapIntensity:1.7});
 const dark=mat({color:0x090a0b,roughness:.76,metalness:.05});
 const screw=mat({color:0x9da3a9,metalness:1,roughness:.29,envMapIntensity:1.35});
 const gold=mat({color:0xbca560,metalness:.9,roughness:.3});
 // Both rings turn back into the housing; the planar face and six real
 // counterbores replace the distorted generated annulus and baked lighting.
 ring(32.0,20.15,2.5,dark,'Mount seat integrated into the front shell',[C[0],C[1],11.90],undefined,group);
 ring(30.12,28.40,4.75,copper,'Continuous copper E mount collar',[C[0],C[1],14.05],undefined,group);
 const face=new THREE.Shape();face.absarc(0,0,28.65,0,2*M,false);
 const aperture=new THREE.Path();aperture.absarc(0,0,21.80,0,2*M,true);face.holes.push(aperture);
 const angles=[135,45,-11,-51,-129,-169];
 for(const a of angles){const t=a*M/180,h=new THREE.Path();h.absarc(Math.cos(t)*25.3,Math.sin(t)*25.3,1.30,0,2*M,true);face.holes.push(h);}
 const turned=new THREE.ExtrudeGeometry(face,{depth:4.25,bevelEnabled:true,bevelThickness:.20,bevelSize:.22,bevelSegments:6,curveSegments:128});
 const uv=turned.getAttribute('uv'),p=turned.getAttribute('position');for(let i=0;i<p.count;i++)uv.setXY(i,p.getX(i)/64+.5,p.getY(i)/64+.5);
 mesh(turned,silver,'Smooth machined silver E mount',[C[0],C[1],15.15],undefined,group);
 for(const a of angles){const t=a*M/180,x=C[0]+Math.cos(t)*25.3,y=C[1]+Math.sin(t)*25.3;
  cylinder(1.22,.12,dark,'Mount screw counterbore shadow',[x,y,19.22],[M/2,0,0],48,group);
  cylinder(1.02,.15,screw,'Recessed stainless mount screw',[x,y,19.34],[M/2,0,0],64,group);
  for(const r of [a*.017+.4,a*.017+.4+M/2])mesh(new THREE.BoxGeometry(1.12,.16,.025),dark,'Recessed screw cross slot',[x,y,19.43],[0,0,r],group);
 }
 const contacts=new THREE.Shape();contacts.absarc(0,0,21.6,208*M/180,332*M/180,false);contacts.lineTo(18.75*Math.cos(332*M/180),18.75*Math.sin(332*M/180));contacts.absarc(0,0,18.75,332*M/180,208*M/180,true);contacts.closePath();
 mesh(new THREE.ExtrudeGeometry(contacts,{depth:.55,bevelEnabled:true,bevelSize:.05,bevelThickness:.05,curveSegments:64}),dark,'Recessed electronic contact carrier',[C[0],C[1],15.25],undefined,group);
 for(let i=0;i<13;i++){const a=(-144+i*9)*M/180;cylinder(.31,.20,gold,'E mount electrical contact '+(i+1),[C[0]+20.15*Math.cos(a),C[1]+20.15*Math.sin(a),16.0],[M/2,0,0],24,group);}
 label('E-mount',11.5,1.65,[C[0],18.63,19.62],[0,0,0],{color:'#d7dadd'},group);
 let readyResolve;const ready=new Promise(resolve=>{readyResolve=resolve;});
 const sensorMap=new THREE.TextureLoader().load(new URL('./gear-sensor-film.png',import.meta.url).href,()=>readyResolve(),undefined,()=>readyResolve());sensorMap.colorSpace=THREE.SRGBColorSpace;sensorMap.anisotropy=8;resources.textures.add(sensorMap);
 const coating=new THREE.MeshPhysicalMaterial({map:sensorMap,color:0xdbe6f3,metalness:.52,roughness:.105,clearcoat:1,clearcoatRoughness:.065,iridescence:.68,iridescenceIOR:1.45,iridescenceThicknessMinimum:245,iridescenceThicknessMaximum:390,envMapIntensity:1.7});resources.materials.add(coating);
 mesh(new THREE.BoxGeometry(38.4,26.5,.70),dark,'Recessed sensor carrier',[C[0],C[1],10.48],undefined,group);
 mesh(new THREE.PlaneGeometry(35.4,23.6,4,4),coating,'Reflective full frame sensor coating',[C[0],C[1],10.90],undefined,group);
 root.userData.opticalHardware={smoothSilverGeometry:true,sourceTextureOnMetal:false,mountFaceZ:19.6,ringBackZ:14.05,sensorIridescence:.68,sensorClearcoat:1,worldReflections:true};
 return {group,ready};
}
