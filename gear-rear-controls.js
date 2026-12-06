import * as THREE from 'three';

// The wheel keeps its scanned outer knurling. Only the distorted centre key and
// flat delete key are replaced, in the same canonical millimetre coordinates.
export function addRearControls(parent,resources) {
 const group=new THREE.Group();group.name='Reference fitted rear control keys';parent.add(group);
 const material=options=>{const m=new THREE.MeshStandardMaterial(options);resources?.materials.add(m);return m;};
 const cap=material({color:0x16181a,roughness:.64,metalness:.04});
 const collar=material({color:0x202225,roughness:.59,metalness:.08});
 const deletePaint=material({color:0x1b1d20,roughness:.54,metalness:.04});
 function turned(name,profile,center,mat){
  const geometry=new THREE.LatheGeometry(profile.map(([r,h])=>new THREE.Vector2(r,h)),128);
  resources?.geometries.add(geometry);
  const mesh=new THREE.Mesh(geometry,mat);mesh.name=name;mesh.position.set(...center);
  mesh.rotation.x=-Math.PI/2;mesh.castShadow=true;mesh.receiveShadow=true;group.add(mesh);return mesh;
 }
 const hub=[-33.15,-21.86,-27.30];
 turned('Continuous recessed select key surround',[[3.27,0],[4.50,0],[4.63,.12],[4.63,.45],[4.54,.64],[4.37,.75],[3.27,.75],[3.22,.64],[3.22,.18],[3.27,0]],hub,collar);
 turned('Single rounded wheel confirmation key',[[0,0],[2.85,0],[3.02,.10],[3.13,.32],[3.13,.77],[3.06,1.00],[2.90,1.14],[0,1.14]],hub,cap);
 const deletion=[-38.9528,-37.1059,-26.25];
 turned('Seated C4 delete key surround',[[0,0],[3.23,0],[3.39,.08],[3.42,.17],[3.33,.28],[0,.28]],deletion,collar);
 // A continuous sidewall and rolled shoulder give the key a real press surface.
 // Its underside overlaps the seated surround; the bin mark stays on the crown.
 const deleteKey=turned('Rounded physical C4 delete button',[[0,.05],[2.34,.05],[2.59,.14],[2.73,.31],[2.76,.43],[2.76,.97],[2.70,1.14],[2.58,1.30],[2.42,1.38],[0,1.38]],deletion,deletePaint);
 deleteKey.userData={pressKey:true,sidewallHeightMm:.54,shoulderBevelMm:.41,faceRadiusMm:2.42,crownZ:-27.63};
 group.userData={singleConfirmationKey:true,confirmationCenter:hub,confirmationCrownZ:-28.44,
  physicalDeleteKey:true,deleteCenter:deletion,deleteCrownZ:-27.63,labelsOnButtonSurface:true};
 return group;
}
