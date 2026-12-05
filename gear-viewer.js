import * as THREE from 'three';
import { OrbitControls } from './gear-orbit-controls.js';
import { RoomEnvironment } from './gear-room-environment.js';
import { createCameraModel } from './gear-model.js';

const stage = document.querySelector('#gear-stage');
const canvas = document.querySelector('#gear-canvas');
const loading = document.querySelector('#gear-loading');
const error = document.querySelector('#gear-error');
const status = document.querySelector('#gear-status');
const zoomOutput = document.querySelector('#gear-zoom-level');
const autoButton = document.querySelector('#gear-auto');
const presetButtons = [...document.querySelectorAll('.gear-presets button')];
const toolbarButtons = [...document.querySelectorAll('.gear-toolbar button')];
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
document.querySelector('#year').textContent = String(new Date().getFullYear());
document.querySelector('#gear-retry').addEventListener('click', () => location.reload());

let renderer, scene, camera, controls, environmentMap, shadowPlane;
let resizeObserver, visibilityObserver;
let frameId = 0, visible = true, disposed = false, interacting = false;
let initialFitDistance = 300, radius = 80, fitDistance = 300;
let hasInteracted = false, previousTime = 0, settleFrames = 0;
const initialDirection = new THREE.Vector3(-180, 110, 240).normalize();
const modelCorners = [];
const targets = {
  front: new THREE.Vector3(0, 0, 1),
  back: new THREE.Vector3(0, 0, -1),
  top: new THREE.Vector3(0, 1, .001).normalize(),
  bottom: new THREE.Vector3(0, -1, .001).normalize()
};

function announce(message) { status.textContent = message; }

function fail(message) {
  loading.hidden = true;
  error.hidden = false;
  stage.setAttribute('aria-busy', 'false');
  stage.dataset.ready = 'false';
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
  return Math.max(distance * 1.1, controls.minDistance * 1.2);
}

function schedule(frames = 1) {
  settleFrames = Math.max(settleFrames, frames);
  if (!frameId && !disposed && visible && !document.hidden) frameId = requestAnimationFrame(render);
}

function render(now) {
  frameId = 0;
  if (disposed || !visible || document.hidden) return;
  const delta = previousTime ? Math.min((now - previousTime) / 1000, .1) : 1 / 60;
  previousTime = now;
  const changed = controls.update(delta);
  renderer.render(scene, camera);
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
  hasInteracted = name !== 'three-quarter';
  stage.dataset.view = name;
  presetButtons.forEach(button => button.setAttribute('aria-pressed', String(button.dataset.view === name)));
  announce(name === 'three-quarter' ? 'Camera view reset.' : `${name[0].toUpperCase() + name.slice(1)} view.`);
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

try {
  renderer = new THREE.WebGLRenderer({ canvas, antialias:true, alpha:true, powerPreference:'high-performance' });
  renderer.setClearColor(0x000000, 0);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.12;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;

  scene = new THREE.Scene();
  const environment = new RoomEnvironment();
  const pmrem = new THREE.PMREMGenerator(renderer);
  environmentMap = pmrem.fromScene(environment, .04).texture;
  scene.environment = environmentMap;
  scene.environmentIntensity = .85;
  environment.dispose();
  pmrem.dispose();

  const model = createCameraModel();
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

  scene.add(new THREE.HemisphereLight(0xffffff, 0xb5aea0, 1.8));
  const keyLight = new THREE.DirectionalLight(0xfffaf3, 3.5);
  keyLight.position.set(-120, 200, 180);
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
  scene.add(keyLight);
  const rimLight = new THREE.DirectionalLight(0xe6edff, 2);
  rimLight.position.set(160, 100, -160);
  scene.add(rimLight);
  const fillLight = new THREE.DirectionalLight(0xffffff, .6);
  fillLight.position.set(20, -40, 180);
  scene.add(fillLight);
  shadowPlane = new THREE.Mesh(new THREE.PlaneGeometry(600, 600), new THREE.ShadowMaterial({ color:0x6b6659, opacity:.16, side:THREE.FrontSide }));
  shadowPlane.rotation.x = -Math.PI / 2;
  shadowPlane.position.y = box.min.y - 1.5;
  shadowPlane.receiveShadow = true;
  scene.add(shadowPlane);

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
  document.querySelector('#gear-reset').addEventListener('click', () => setView('three-quarter'));
  document.querySelector('#gear-plus').addEventListener('click', () => zoomBy(1.3));
  document.querySelector('#gear-minus').addEventListener('click', () => zoomBy(1 / 1.3));
  autoButton.addEventListener('click', () => setAuto(!controls.autoRotate));
  canvas.addEventListener('keydown', event => {
    if (!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','+','=','-','_','0','Home'].includes(event.key)) return;
    event.preventDefault();
    if (event.key === '0' || event.key === 'Home') { setView('three-quarter'); return; }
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
  loading.hidden = true;
  stage.setAttribute('aria-busy', 'false');
  stage.dataset.ready = 'true';
  announce('Ready to explore.');
  schedule(2);
} catch (cause) {
  console.error('Camera viewer could not start:', cause);
  fail('The 3D camera could not load. Reload the view to try again.');
  dispose();
}
