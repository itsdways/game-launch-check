export const WIDTH = 640;
export const HEIGHT = 360;

export function actualBackend(renderer) {
  if (renderer.backend?.isWebGPUBackend === true) return 'webgpu';
  if (renderer.backend?.isWebGLBackend === true) return 'webgl2';
  return 'unknown';
}

export function pixelDiff(a, b, threshold = 16) {
  if (a.width !== b.width || a.height !== b.height ||
      !Number.isInteger(a.width) || !Number.isInteger(a.height) || a.width < 1 || a.height < 1 ||
      a.data.length !== a.width * a.height * 4 || b.data.length !== a.data.length) {
    throw new Error('Images must be matching, nonempty RGBA frames');
  }
  if (!Number.isInteger(threshold) || threshold < 0 || threshold > 255) {
    throw new Error('Threshold must be an integer from 0 to 255');
  }
  const heat = new Uint8ClampedArray(a.data.length);
  let changed = 0, maxDelta = 0;
  for (let i = 0; i < heat.length; i += 4) {
    const delta = Math.max(...[0, 1, 2, 3].map(c => Math.abs(a.data[i+c] - b.data[i+c])));
    maxDelta = Math.max(delta, maxDelta);
    if (delta > threshold) {
      changed++;
      heat[i] = 255;
      heat[i+1] = Math.min(140, delta);
      heat[i+2] = 55;
    } else {
      heat[i] = 14;
      heat[i+1] = 22;
      heat[i+2] = 36;
    }
    heat[i+3] = 255;
  }
  return {changed, pixels: a.width * a.height, maxDelta, threshold, heat};
}

// createFrame returns a fresh, deterministic {scene, camera, dispose?}.
export async function captureFrame({Renderer, createFrame, requested}) {
  if (!['webgpu', 'webgl2'].includes(requested)) throw new Error('Unknown requested backend');
  let renderer, frame;
  let actual = 'unknown';
  try {
    renderer = new Renderer({forceWebGL: requested === 'webgl2', antialias: false, alpha: false});
    await renderer.init();
    actual = actualBackend(renderer);
    if (actual !== requested) {
      return {requested, actual, error: 'Requested backend not active'};
    }
    renderer.setPixelRatio(1);
    renderer.setSize(WIDTH, HEIGHT, false);
    frame = await createFrame(requested);
    const snapshot = document.createElement('canvas');
    snapshot.width = WIDTH;
    snapshot.height = HEIGHT;
    const ctx = snapshot.getContext('2d', {willReadFrequently: true});
    renderer.render(frame.scene, frame.camera);
    // Copy within the same task as rendering, before a non-preserved canvas is cleared.
    ctx.drawImage(renderer.domElement, 0, 0);
    const image = ctx.getImageData(0, 0, WIDTH, HEIGHT);
    if (image.data.every((channel, i) => i % 4 === 3 || channel === 0)) {
      return {requested, actual, error: 'Entire frame is black or empty; verify the scene and capture'};
    }
    return {requested, actual, image};
  } catch (err) {
    return {requested, actual, error: String(err?.message ?? err)};
  } finally {
    frame?.dispose?.();
    renderer?.dispose();
  }
}
