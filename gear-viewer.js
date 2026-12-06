import * as THREE from 'three';
import { OrbitControls } from './gear-orbit-controls.js';
import { createCameraModel } from './gear-model.js';

const stage = document.querySelector('#gear-stage');
const canvas = document.querySelector('#gear-canvas');
const angleMenu = document.querySelector('.gear-angle-menu');
const initStarted = performance.now();
performance.mark('gear-module-ready');
const error = document.querySelector('#gear-error');
const status = document.querySelector('#gear-status');
const zoomOutput = document.querySelector('#gear-zoom-level');
const autoButton = document.querySelector('#gear-auto');
const presetButtons = [...document.querySelectorAll('.gear-presets button')];
const toolbarButtons = [...document.querySelectorAll('.gear-toolbar button')];
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
document.querySelector('#gear-retry').addEventListener('click', () => location.reload());

let renderer, scene, camera, controls, environmentMap, modelRoot, inspectionLight;
let resizeObserver, visibilityObserver;
let frameId = 0, visible = true, disposed = false, interacting = false;
let renderReady = false, detailsAvailable = false, detailsCompiled = false, detailFrameRendered = false;
let textureReadyPromise, detailedModel;
const originalMeshMaterials = new Map();
const lightweightMaterials = new Map();
let initialFitDistance = 300, radius = 80, fitDistance = 300;
let hasInteracted = false, previousTime = 0, settleFrames = 0;
const initialDirection = new THREE.Vector3(0, 0, 1);
const modelCorners = [];
const targets = {
  front: new THREE.Vector3(0, 0, 1),
  back: new THREE.Vector3(0, 0, -1),
  top: new THREE.Vector3(0, 1, -.001).normalize(),
  bottom: new THREE.Vector3(0, -1, .001).normalize(),
  grip: new THREE.Vector3(-1, 0, 0),
  ports: new THREE.Vector3(1, 0, 0)
};

const viewNames = { front:'Front camera', back:'Back', top:'Top', bottom:'Bottom', grip:'Grip side', ports:'Ports side' };
function announce(message) { status.textContent = message; }

function markDetailedFrame() {
  if (!detailsAvailable || !detailsCompiled || detailFrameRendered) return;
  if (modelRoot?.userData?.resolution === 'startup') return;
  detailFrameRendered = true;
  stage.dataset.detailReady = 'true';
  stage.dataset.detailReadyMs = String(Math.round(performance.now()));
  performance.mark('gear-detail-frame');
}

function lightweightMaterial(original) {
  if (lightweightMaterials.has(original)) return lightweightMaterials.get(original);
  const material = new THREE.MeshStandardMaterial({
    color:original.color || 0xffffff, map:original.map || null,
    roughness:original.roughness ?? .7, metalness:original.metalness ?? 0,
    emissive:original.emissive || 0x000000,
    transparent:original.transparent, opacity:original.opacity,
    alphaTest:original.alphaTest, side:original.side,
    depthWrite:original.depthWrite, depthTest:original.depthTest,
    polygonOffset:original.polygonOffset, polygonOffsetFactor:original.polygonOffsetFactor,
    polygonOffsetUnits:original.polygonOffsetUnits
  });
  material.toneMapped = original.toneMapped;
  lightweightMaterials.set(original, material);
  return material;
}

function prepareGeometryView() {
  // Cloning Object3D shares all geometry, textures, and original material resources.
  detailedModel = modelRoot.clone(true);
  modelRoot.traverse(object => {
    if (!object.isMesh || !object.material) return;
    originalMeshMaterials.set(object, object.material);
    object.material = Array.isArray(object.material)
      ? object.material.map(lightweightMaterial) : lightweightMaterial(object.material);
  });
  stage.dataset.quality = 'geometry';
}

async function upgradeDetailedView() {
  if (disposed || stage.dataset.ready === 'false') return;
  const compileStarted = performance.now();
  try {
    await Promise.all([renderer.compileAsync(detailedModel, camera, scene), textureReadyPromise]);
    if (disposed || stage.dataset.ready === 'false') return;
    originalMeshMaterials.forEach((material, object) => { object.material = material; });
    originalMeshMaterials.clear();
    lightweightMaterials.forEach(material => material.dispose());
    lightweightMaterials.clear();
    detailedModel.clear();
    detailedModel = null;
    detailsCompiled = true;
    stage.dataset.quality = 'detailed';
    stage.dataset.compileMs = String(Math.round(performance.now() - compileStarted));
    performance.mark('gear-materials-compiled');
    schedule(2);
    if (modelRoot.userData.loadDetailed) {
      stage.dataset.modelResolution = 'startup';
      const fullStarted = performance.now();
      const replaced = await modelRoot.userData.loadDetailed(object => renderer.compileAsync(object, camera, scene));
      if (disposed || !replaced) return;
      stage.dataset.modelResolution = 'full';
      stage.dataset.fullModelMs = String(Math.round(performance.now() - fullStarted));
      renderer.shadowMap.needsUpdate = true;
      schedule(2);
    }
  } catch (cause) {
    if (disposed) return;
    console.warn('Camera surface detail could not be prepared:', cause);
    stage.dataset.detailReady = 'fallback';
  }
}

function studioEnvironment() {
  const environment = new THREE.Scene();
  environment.background = new THREE.Color(0x919191);
  const panels = [];
  function softbox(width, height, position, intensity) {
    const geometry = new THREE.PlaneGeometry(width, height);
    const material = new THREE.MeshBasicMaterial({
      color:new THREE.Color().setRGB(intensity, intensity, intensity),
      side:THREE.DoubleSide,
      toneMapped:false
    });
    const panel = new THREE.Mesh(geometry, material);
    panel.position.set(...position);
    panel.lookAt(0, 0, 0);
    environment.add(panel);
    panels.push(panel);
  }
  // Neutral studio fill keeps polished silver from inheriting a baked black half.
  softbox(5.2, 4.8, [-2.5, 3.3, 6], 7);
  softbox(1.2, 5, [4.5, 1.5, 3], 4);
  softbox(5, 1.5, [-.5, 5, -1.3], 5);
  softbox(3, 4, [2, 2, -5], 5);
  environment.dispose = () => panels.forEach(panel => {
    panel.geometry.dispose();
    panel.material.dispose();
  });
  return environment;
}

function fail(message) {
  renderReady = false;
  error.hidden = false;
  stage.setAttribute('aria-busy', 'false');
  stage.dataset.ready = 'false';
  stage.classList.remove('is-ready');
  canvas.setAttribute('aria-hidden', 'true');
  canvas.tabIndex = -1;
  toolbarButtons.forEach(button => { button.disabled = true; });
  announce(message);
  if (frameId) cancelAnimationFrame(frameId);
  frameId = 0;
}

function updateReadout() {
  const distance = camera.position.distanceTo(controls.target);
  zoomOutput.value = `${Math.round(initialFitDistance / distance * 100)}%`;
  stage.dataset.distance = distance.toFixed(2);
  stage.dataset.azimuth = controls.getAzimuthalAngle().toFixed(4);
  stage.dataset.polar = controls.getPolarAngle().toFixed(4);
}

function fittedDistance(direction) {
  const verticalFov = THREE.MathUtils.degToRad(camera.fov);
  const tanVertical = Math.tan(verticalFov / 2);
  const tanHorizontal = tanVertical * camera.aspect;
  const right = new THREE.Vector3().crossVectors(camera.up, direction).normalize();
  const up = new THREE.Vector3().crossVectors(direction, right).normalize();
  let distance = 0;
  for (const corner of modelCorners) {
    const depth = corner.dot(direction);
    distance = Math.max(distance,
      depth + Math.abs(corner.dot(right)) / tanHorizontal,
      depth + Math.abs(corner.dot(up)) / tanVertical);
  }
  return Math.max(distance * 1.22, controls.minDistance * 1.2);
}

function schedule(frames = 1) {
  settleFrames = Math.max(settleFrames, frames);
  if (renderReady && !frameId && !disposed && visible && !document.hidden) frameId = requestAnimationFrame(render);
}

function trackInspectionLight() {
  inspectionLight.position.set(-.4, .6, 1).applyQuaternion(camera.quaternion).multiplyScalar(250).add(controls.target);
  inspectionLight.target.position.copy(controls.target);
}

function render(now) {
  frameId = 0;
  if (disposed || !visible || document.hidden) return;
  const delta = previousTime ? Math.min((now - previousTime) / 1000, .1) : 1 / 60;
  previousTime = now;
  const changed = controls.update(delta);
  trackInspectionLight();
  renderer.render(scene, camera);
  markDetailedFrame();
  updateReadout();
  settleFrames = Math.max(0, settleFrames - 1);
  if (controls.autoRotate || interacting || changed || settleFrames > 0) schedule();
}

function setAuto(enabled, announceChange = true) {
  controls.autoRotate = enabled;
  autoButton.setAttribute('aria-pressed', String(enabled));
  autoButton.textContent = enabled ? 'Pause rotation' : 'Auto rotate';
  if (announceChange) announce(enabled ? 'Automatic rotation on.' : 'Automatic rotation paused.');
  schedule(2);
}

function clearPreset() {
  stage.dataset.view = 'custom';
  presetButtons.forEach(button => button.setAttribute('aria-pressed', 'false'));
}

function stopForInteraction() {
  if (angleMenu) angleMenu.open = false;
  hasInteracted = true;
  if (controls.autoRotate) setAuto(false, false);
  clearPreset();
}

function setView(name) {
  setAuto(false, false);
  controls.reset();
  const damping = controls.enableDamping;
  controls.enableDamping = false;
  controls.target.set(0, 0, 0);
  const direction = targets[name] || initialDirection;
  fitDistance = fittedDistance(direction);
  initialFitDistance = fitDistance;
  camera.position.copy(direction).multiplyScalar(fitDistance);
  controls.update();
  controls.enableDamping = damping;
  hasInteracted = name !== 'front';
  if (angleMenu) angleMenu.open = false;
  stage.dataset.view = name;
  presetButtons.forEach(button => button.setAttribute('aria-pressed', String(button.dataset.view === name)));
  announce(`${viewNames[name] || 'Camera'} view.`);
  updateReadout();
  schedule(2);
}

function zoomBy(factor) {
  stopForInteraction();
  const offset = camera.position.clone().sub(controls.target);
  const nextDistance = THREE.MathUtils.clamp(offset.length() / factor, controls.minDistance, controls.maxDistance);
  camera.position.copy(controls.target).add(offset.setLength(nextDistance));
  controls.update();
  updateReadout();
  announce(`Zoom ${zoomOutput.value}.`);
  schedule(2);
}

function resize() {
  const { width, height } = stage.getBoundingClientRect();
  if (!width || !height || disposed) return;
  renderer.setSize(width, height, false);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  camera.aspect = width / height;
  camera.updateProjectionMatrix();
  fitDistance = fittedDistance(initialDirection);
  initialFitDistance = fitDistance;
  controls.maxDistance = Math.max(fitDistance * 2.3, 650);
  if (!hasInteracted) {
    controls.target.set(0, 0, 0);
    camera.position.copy(initialDirection).multiplyScalar(fitDistance);
    controls.update();
    controls.saveState();
  }
  schedule(2);
}

function dispose() {
  if (disposed) return;
  disposed = true;
  cancelAnimationFrame(frameId);
  frameId = 0;
  resizeObserver?.disconnect();
  visibilityObserver?.disconnect();
  controls?.dispose();
  if (modelRoot?.userData?.dispose) {
    modelRoot.userData.dispose();
    scene?.remove(modelRoot);
  }
  lightweightMaterials.forEach(material => material.dispose());
  lightweightMaterials.clear();
  originalMeshMaterials.clear();
  detailedModel?.clear();
  detailedModel = null;
  const resources = new Set();
  scene?.traverse(object => {
    if (object.geometry) resources.add(object.geometry);
    for (const material of Array.isArray(object.material) ? object.material : object.material ? [object.material] : []) {
      resources.add(material);
      for (const value of Object.values(material)) if (value?.isTexture) resources.add(value);
    }
  });
  resources.forEach(resource => resource.dispose());
  environmentMap?.dispose();
  renderer?.dispose();
}

async function initialize() {
try {
  const modelStarted = performance.now();
  renderer = new THREE.WebGLRenderer({ canvas, antialias:true, alpha:false, powerPreference:'high-performance' });
  renderer.setClearColor(0xffffff, 1);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = .98;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;

  scene = new THREE.Scene();
  const environment = studioEnvironment();
  const pmrem = new THREE.PMREMGenerator(renderer);
  environmentMap = pmrem.fromScene(environment, .025).texture;
  scene.environment = environmentMap;
  scene.environmentIntensity = .55;
  environment.dispose();
  pmrem.dispose();

  const model = await createCameraModel();
  modelRoot = model;
  stage.dataset.modelBuildMs = String(Math.round(performance.now() - modelStarted));
  const textureStarted = performance.now();
  // Texture maps refine the already visible geometry instead of blocking its first frame.
  textureReadyPromise = Promise.resolve(model?.userData?.ready).then(() => {
    if (disposed) return;
    detailsAvailable = true;
    stage.dataset.textureMs = String(Math.round(performance.now() - textureStarted));
    stage.dataset.textureReadyMs = String(Math.round(performance.now()));
    performance.mark('gear-textures-ready');
    schedule(2);
  }).catch(cause => {
    if (disposed) return;
    console.warn('Camera detail maps were unavailable:', cause);
    stage.dataset.detailReady = 'fallback';
    schedule(2);
  });
  stage.dataset.modelMs = String(Math.round(performance.now() - modelStarted));
  performance.mark('gear-model-ready');
  if (!model?.isObject3D) throw new Error('The camera model could not be created.');
  scene.add(model);
  const box = new THREE.Box3().setFromObject(model);
  const center = box.getCenter(new THREE.Vector3());
  model.position.sub(center);
  box.setFromObject(model);
  radius = box.getBoundingSphere(new THREE.Sphere()).radius;
  if (!Number.isFinite(radius) || radius <= 0) throw new Error('The camera model has invalid dimensions.');
  for (const x of [box.min.x, box.max.x])
    for (const y of [box.min.y, box.max.y])
      for (const z of [box.min.z, box.max.z]) modelCorners.push(new THREE.Vector3(x, y, z));
  stage.dataset.modelParts = String(model.children.length);
  stage.dataset.canonicalFrame = 'original';
  stage.dataset.rearMarkings = 'conforming-ink';
  stage.dataset.undersideSlab = 'absent';
  stage.dataset.sensorCoating = 'physical-iridescent';

  scene.add(new THREE.HemisphereLight(0xe1e4e7, 0x181818, .35));
  const keyLight = new THREE.DirectionalLight(0xffffff, 2.8);
  keyLight.position.set(-150, 170, 150);
  keyLight.castShadow = true;
  keyLight.shadow.mapSize.set(1024, 1024);
  keyLight.shadow.camera.left = -180;
  keyLight.shadow.camera.right = 180;
  keyLight.shadow.camera.top = 180;
  keyLight.shadow.camera.bottom = -180;
  keyLight.shadow.camera.near = 10;
  keyLight.shadow.camera.far = 600;
  keyLight.shadow.normalBias = .6;
  keyLight.shadow.bias = -.0002;
  keyLight.shadow.intensity = .35;
  scene.add(keyLight);
  const rimLight = new THREE.DirectionalLight(0xffffff, 1.4);
  rimLight.position.set(150, 100, -180);
  scene.add(rimLight);
  const fillLight = new THREE.DirectionalLight(0xffffff, .16);
  fillLight.position.set(80, -30, 160);
  scene.add(fillLight);
  inspectionLight = new THREE.DirectionalLight(0xffffff, 2.4);
  inspectionLight.castShadow = false;
  scene.add(inspectionLight, inspectionLight.target);


  camera = new THREE.PerspectiveCamera(32, 1, .2, 2000);
  camera.position.copy(initialDirection).multiplyScalar(350);
  controls = new OrbitControls(camera, canvas);
  controls.enableDamping = !reducedMotion;
  controls.dampingFactor = .085;
  controls.rotateSpeed = .65;
  controls.zoomSpeed = .8;
  controls.panSpeed = .65;
  controls.zoomToCursor = true;
  controls.minDistance = Math.max(72, radius * .75);
  controls.minPolarAngle = .001;
  controls.maxPolarAngle = Math.PI - .001;
  controls.autoRotate = false;
  controls.autoRotateSpeed = .65;
  controls.addEventListener('change', () => schedule());
  controls.addEventListener('start', () => { interacting = true; stopForInteraction(); schedule(); });
  controls.addEventListener('end', () => { interacting = false; schedule(12); });

  presetButtons.forEach(button => button.addEventListener('click', () => setView(button.dataset.view)));
  document.querySelector('#gear-reset').addEventListener('click', () => setView('front'));
  document.querySelector('#gear-plus').addEventListener('click', () => zoomBy(1.3));
  document.querySelector('#gear-minus').addEventListener('click', () => zoomBy(1 / 1.3));
  autoButton.addEventListener('click', () => setAuto(!controls.autoRotate));
  canvas.addEventListener('keydown', event => {
    if (!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','+','=','-','_','0','Home'].includes(event.key)) return;
    event.preventDefault();
    if (event.key === '0' || event.key === 'Home') { setView('front'); return; }
    if (event.key === '+' || event.key === '=') { zoomBy(1.18); return; }
    if (event.key === '-' || event.key === '_') { zoomBy(1 / 1.18); return; }
    stopForInteraction();
    const angle = Math.PI / 24;
    if (event.key === 'ArrowLeft') controls.rotateLeft(angle);
    if (event.key === 'ArrowRight') controls.rotateLeft(-angle);
    if (event.key === 'ArrowUp') controls.rotateUp(angle);
    if (event.key === 'ArrowDown') controls.rotateUp(-angle);
    controls.update();
    updateReadout();
    schedule(12);
  });
  canvas.addEventListener('webglcontextlost', event => {
    event.preventDefault();
    fail('The 3D view was interrupted. Reload the view to continue.');
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { cancelAnimationFrame(frameId); frameId = 0; previousTime = 0; }
    else schedule(2);
  });
  resizeObserver = new ResizeObserver(resize);
  resizeObserver.observe(stage);
  visibilityObserver = new IntersectionObserver(entries => {
    visible = entries[0]?.isIntersecting ?? true;
    if (visible) { previousTime = 0; schedule(2); }
    else { cancelAnimationFrame(frameId); frameId = 0; previousTime = 0; }
  }, { rootMargin:'100px' });
  visibilityObserver.observe(stage);
  window.addEventListener('pagehide', event => {
    if (event.persisted) { cancelAnimationFrame(frameId); frameId = 0; previousTime = 0; }
    else dispose();
  });
  window.addEventListener('pageshow', event => { if (event.persisted) schedule(2); });
  resize();
  prepareGeometryView();
  // Render the actual mesh immediately with fewer shader features.
  controls.update();
  const firstRenderStarted = performance.now();
  trackInspectionLight();
  renderer.render(scene, camera);
  stage.dataset.firstRenderMs = String(Math.round(performance.now() - firstRenderStarted));
  stage.dataset.firstFrameMs = String(Math.round(performance.now()));
  performance.mark('gear-first-frame');
  renderer.shadowMap.autoUpdate = false;
  markDetailedFrame();
  await new Promise(resolve => requestAnimationFrame(resolve));
  if (disposed) return;
  renderReady = true;
  stage.dataset.initMs = String(Math.round(performance.now() - initStarted));
  stage.dataset.readyMs = String(Math.round(performance.now()));
  stage.setAttribute('aria-busy', 'false');
  stage.dataset.ready = 'true';
  stage.classList.add('is-ready');
  canvas.setAttribute('aria-hidden', 'false');
  canvas.tabIndex = 0;
  toolbarButtons.forEach(button => { button.disabled = false; });
  if (performance.getEntriesByName('gear-document-start').length) performance.measure('gear-interactive', 'gear-document-start', 'gear-first-frame');
  announce('Interactive camera ready.');
  updateReadout();
  schedule(2);
  setTimeout(upgradeDetailedView, 0);
} catch (cause) {
  console.error('Camera viewer could not start:', cause);
  fail('The 3D camera could not load. Reload the view to try again.');
  dispose();
}
}
initialize();
