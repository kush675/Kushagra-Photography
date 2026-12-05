import * as THREE from 'three';
import { GLTFLoader } from './gear-gltf-loader.js';
import {MeshoptDecoder} from './gear-meshopt-decoder.js';
import {addReferenceDetails} from './gear-details.js';

export async function createCameraModel() {
  const [gltf,measurements]=await Promise.all([
    new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(new URL('./sony-a7v-tripo.glb',import.meta.url).href),
    fetch(new URL('./gear-measurements.json',import.meta.url)).then(r=>{if(!r.ok)throw new Error('Camera reference details unavailable');return r.json();})
  ]);
  const model=gltf.scene;
  const root=new THREE.Group();root.name='Sony alpha7 V — Tripo H3.5 reconstruction';root.add(model);
  const bounds=new THREE.Box3().setFromObject(model),size=bounds.getSize(new THREE.Vector3()),center=bounds.getCenter(new THREE.Vector3());
  model.position.sub(center);model.scale.multiplyScalar(130.3/size.x);model.position.multiplyScalar(130.3/size.x);
  root.userData={provenance:'Tripo Studio H3.5 from four supplied photographs; reference-based refinements.',sourceGeneration:'51687682-e3bb-4b71-8617-b087022c8b35',sourceBounds:size.toArray(),ready:Promise.resolve()};
  model.traverse(o=>{if(o.isMesh){o.castShadow=true;o.receiveShadow=true;if(o.material){for(const m of Array.isArray(o.material)?o.material:[o.material]){if(m.map)m.map.anisotropy=8;if(m.normalMap)m.normalMap.anisotropy=8;}}}});
  addReferenceDetails(root,measurements);
  return root;
}
