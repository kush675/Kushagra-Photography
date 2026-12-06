import * as THREE from 'three';
import {GLTFLoader} from './gear-gltf-loader.js';
import {MeshoptDecoder} from './gear-meshopt-decoder.js';
import {addReferenceDetails} from './gear-details.js';
import {addConformingMarks} from './gear-conforming-marks.js';
import {createKitLensModel} from './gear-lens.js';
import {addRearControls} from './gear-rear-controls.js';

export async function createCameraModel() {
 const loader=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
 const fullUrl=new URL('./sony-a7v-tripo.glb?v=11',import.meta.url).href;
 const json=url=>fetch(url).then(r=>{if(!r.ok)throw new Error('Camera reference details unavailable');return r.json();});
 const [gltf,measurements,surface,lens]=await Promise.all([
  loader.loadAsync(fullUrl),
  json(new URL('./gear-measurements.json?v=11',import.meta.url)),
  json(new URL('./gear-underside-surface.json?v=11',import.meta.url)),
  createKitLensModel()
 ]);
 const noise=new Uint8Array(128*128*4);let seed=1751;for(let i=0;i<noise.length;i+=4){seed=(Math.imul(seed,1664525)+1013904223)>>>0;const v=120+(seed&15);noise[i]=noise[i+1]=noise[i+2]=v;noise[i+3]=255;}
 const paintGrain=new THREE.DataTexture(noise,128,128);paintGrain.wrapS=paintGrain.wrapT=THREE.RepeatWrapping;paintGrain.repeat.set(48,48);paintGrain.needsUpdate=true;
 function collect(object){const resources=new Set();object.traverse(o=>{if(o.geometry)resources.add(o.geometry);for(const m of Array.isArray(o.material)?o.material:o.material?[o.material]:[]){resources.add(m);for(const v of Object.values(m))if(v?.isTexture)resources.add(v);}});return resources;}
 function disposeObject(object,keep){const retained=keep?collect(keep):new Set();for(const resource of collect(object))if(!retained.has(resource))resource.dispose();object.clear();}
 function prepare(model){
  // Every photograph measurement and added component uses this original frame.
  // Re-centering each simplified mesh separately displaced the body by0.484mm.
  model.position.set(0,-.6928509473800659/2*130.3,0);model.scale.setScalar(130.3);
  model.traverse(o=>{if(o.isMesh){o.castShadow=true;o.receiveShadow=true;for(const m of Array.isArray(o.material)?o.material:o.material?[o.material]:[]){if(m.map)m.map.anisotropy=8;if(m.normalMap)m.normalMap.anisotropy=8;if(m.name==='Brushed silver strap hardware')m.envMapIntensity=1.45;if(m.name==='Connected underside body paint'){m.bumpMap=paintGrain;m.bumpScale=.012;m.needsUpdate=true;}}}});return model;
 }
 const root=new THREE.Group();root.name='Sony alpha7 V — corrected Tripo reconstruction';
 root.userData={provenance:'Tripo H3.5 with reference-checked mechanical refinements.',sourceGeneration:'51687682-e3bb-4b71-8617-b087022c8b35',resolution:'full',ready:Promise.resolve(),canonicalFrame:{scale:130.3,center:[0,.6928509473800659/2,0]}};
 const initialBody=prepare(gltf.scene),initialGroup=new THREE.Group();initialGroup.name='Camera body and flush markings';initialGroup.add(initialBody);root.add(initialGroup);
 addReferenceDetails(root,measurements,surface);
 addRearControls(initialGroup,root.userData.detailResources);
 const firstMarks=addConformingMarks(initialGroup,initialGroup,measurements,root.userData.detailResources);root.userData.markingStats=firstMarks.stats;
 lens.name='Sony FE 28–70mm F3.5–5.6 OSS II · Tripo reconstruction';
 lens.position.set(126,8.5,0);lens.rotation.x=THREE.MathUtils.degToRad(28);root.add(lens);
 root.userData.ready=Promise.all([root.userData.ready,lens.userData.ready]);
 root.userData.kitLens={model:'SEL28702',diameterMm:72.5,lengthMm:83,position:lens.position.toArray(),tiltDegrees:28,provenance:lens.userData.provenance};
 root.userData.dispose=()=>{disposeObject(root);};
 return root;
}
