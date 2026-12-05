import * as THREE from 'three';
import {GLTFLoader} from './gear-gltf-loader.js';
import {MeshoptDecoder} from './gear-meshopt-decoder.js';
import {addReferenceDetails} from './gear-details.js';

export async function createCameraModel() {
  const loader=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const fullUrl=new URL('./sony-a7v-tripo.glb',import.meta.url).href;
  const startupUrl=new URL('./sony-a7v-startup.glb',import.meta.url).href;
  const [gltf,measurements]=await Promise.all([
    loader.loadAsync(startupUrl).catch(()=>loader.loadAsync(fullUrl)),
    fetch(new URL('./gear-measurements.json',import.meta.url)).then(r=>{if(!r.ok)throw new Error('Camera reference details unavailable');return r.json();})
  ]);
  let cancelled=false;
  const disposeObject=object=>{const resources=new Set();object.traverse(o=>{if(o.geometry)resources.add(o.geometry);for(const m of Array.isArray(o.material)?o.material:o.material?[o.material]:[]){resources.add(m);for(const v of Object.values(m))if(v?.isTexture)resources.add(v);}});for(const resource of resources)resource.dispose();};
  function prepare(model){
    const bounds=new THREE.Box3().setFromObject(model),size=bounds.getSize(new THREE.Vector3()),center=bounds.getCenter(new THREE.Vector3());
    const scale=130.3/size.x;model.position.sub(center).multiplyScalar(scale);model.scale.multiplyScalar(scale);
    model.traverse(o=>{if(o.isMesh){o.castShadow=true;o.receiveShadow=true;for(const m of Array.isArray(o.material)?o.material:o.material?[o.material]:[]){if(m.map)m.map.anisotropy=8;if(m.normalMap)m.normalMap.anisotropy=8;}}});return model;
  }
  const initial=prepare(gltf.scene),root=new THREE.Group();root.name='Sony alpha7 V — Tripo H3.5 reconstruction';root.add(initial);
  root.userData={provenance:'Tripo Studio H3.5 from four supplied photographs; reference-based refinements.',sourceGeneration:'51687682-e3bb-4b71-8617-b087022c8b35',resolution:'startup',ready:Promise.resolve()};
  addReferenceDetails(root,measurements);
  root.userData.loadDetailed=async compile=>{
    const full=prepare((await loader.loadAsync(fullUrl)).scene);
    if(cancelled){disposeObject(full);return false;}
    try{await compile(full);}catch(error){disposeObject(full);throw error;}
    if(cancelled){disposeObject(full);return false;}
    root.add(full);root.remove(initial);root.userData.resolution='full';disposeObject(initial);return true;
  };
  root.userData.dispose=()=>{cancelled=true;disposeObject(root);};
  return root;
}
