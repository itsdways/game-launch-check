import * as THREE from 'three/webgpu';
import {captureFrame, pixelDiff, WIDTH, HEIGHT} from './compare.mjs';

const seed = document.querySelector('#seed');
const button = document.querySelector('#run');
const status = document.querySelector('#status');
const captions = Object.fromEntries(['webgpu','webgl2'].map(key => [key,document.querySelector('#'+key+'-label')]));

function makeFrame(altered) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#162a45');
  const camera = new THREE.OrthographicCamera(-8, 8, 4.5, -4.5, 0.1, 10);
  camera.position.z = 5;
  const mesh = (g, color, x, y, z) => {
    const object = new THREE.Mesh(g, new THREE.MeshBasicMaterial({color}));
    object.position.set(x, y, z);
    scene.add(object);
    return object;
  };
  mesh(new THREE.CircleGeometry(.85, 48), '#ffe3a6', 3.6, 2.7, .1);
  for (const [x, y, h, color] of [[-6, -.35, 4.4, '#526a84'],[-2.9,.1,5.7,'#7894a8'],[.6,-.3,4.2,'#68859f'],[4.1,-.1,4.7,'#465f7a']]) {
    const p = new THREE.Shape();
    p.moveTo(-4,-2); p.lineTo(-1,h*.19); p.lineTo(.3,h*.5); p.lineTo(1.2,h*.28); p.lineTo(4,-2); p.closePath();
    mesh(new THREE.ShapeGeometry(p), color, x, y, .2);
  }
  mesh(new THREE.PlaneGeometry(16, 4), '#21475c', 0, -2.6, .4);
  for (let i=0; i<11; i++) {
    mesh(new THREE.PlaneGeometry(2 - (i%5)*.26, .034), '#75a0aa',
      3.6 + Math.sin(i*17)*.45, -1.1-i*.24, .5);
  }
  for (let i=0; i<6; i++) {
    const cloud = mesh(new THREE.CircleGeometry(.60 + (i%3)*.29, 32),
      altered ? '#ffc384' : '#9bb2c1', -5.9+i*.78, 2.1 + Math.sin(i*1.22)*.34, .6);
    cloud.scale.y = .36;
  }
  return {scene, camera, dispose() { scene.traverse(o => {o.geometry?.dispose(); o.material?.dispose();}); }};
}

function canvasFor(id) {
  return document.querySelector('#'+id).getContext('2d');
}

async function run() {
  button.disabled = true;
  const inject = seed.checked;
  window.parityResult = null;
  status.textContent = 'Rendering both backends…';
  for (const key of ['webgpu','webgl2','diff']) canvasFor(key).clearRect(0,0,WIDTH,HEIGHT);
  for (const key of ['webgpu','webgl2']) captions[key].textContent = 'Checking…';
  try {
    const outcomes = {};
    for (const key of ['webgpu','webgl2']) {
      const frame = await captureFrame({Renderer:THREE.WebGPURenderer, requested:key,
        createFrame:() => makeFrame(inject && key === 'webgpu')});
      outcomes[key] = frame;
      captions[key].textContent = frame.error ? 'Not captured · actual: '+frame.actual+' · '+frame.error : 'Verified backend · '+frame.actual;
      if (frame.image) canvasFor(key).putImageData(frame.image,0,0);
    }
    const {webgpu,webgl2} = outcomes;
    if (!webgpu.image || !webgl2.image) {
      status.textContent = 'No comparison: both requested backends must render successfully.';
      window.parityResult = {state:'unavailable', webgpu:webgpu.actual, webgl2:webgl2.actual};
      return;
    }
    const {heat, ...result} = pixelDiff(webgpu.image,webgl2.image);
    canvasFor('diff').putImageData(new ImageData(heat,WIDTH,HEIGHT),0,0);
    status.textContent = `${(100*result.changed/result.pixels).toFixed(2)}% of pixels differ above ${result.threshold}/255 · max channel difference ${result.maxDelta}/255` +
      (inject ? ' · intentional mismatch enabled' : '');
    window.parityResult = {state:'compared',webgpu:webgpu.actual,webgl2:webgl2.actual,...result};
  } catch (err) {
    status.textContent = 'Comparison failed: '+err.message;
    window.parityResult = {state:'error',message:err.message};
  } finally { button.disabled = false; }
}
button.addEventListener('click',run);
run();
