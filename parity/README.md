# Renderer Parity

Render one deterministic Three.js scene on WebGPU and the forced WebGL 2 backend of the **same WebGPURenderer**. See side-by-side images, a heatmap and a count of pixels that differ above the threshold. A successful automatic WebGL fallback is not a successful WebGPU capture.

![Real test capture with an intentionally changed cloud color and the highlighted difference](preview.png)

## Try it

From the repository root:

```sh
npm ci
python3 -m http.server 8000 --bind 127.0.0.1
```

Open [the local comparison](http://127.0.0.1:8000/parity/), enable **Simulate a cloud-color mismatch**, and run again. The switch deliberately changes the cloud color only in the WebGPU pass as a positive control; it is not a reproduction of a driver or Three.js bug.

If the browser cannot initialize WebGPU, you may still see the WebGL 2 frame. There is no diff or pass in that case. Browser support is independent of the existence of `navigator.gpu`.

## Compare your own scene

Import `captureFrame` and `pixelDiff` from [compare.mjs](compare.mjs) for a local, browser-based test. Use Three.js r188 (pinned in this repository). Start with the included [demo](demo.mjs); replace its scene factory with a function returning a fresh `{scene, camera, dispose}` per pass. Freeze animation time, random seeds, camera, graphics settings and asset loading, and disable the intentional mismatch.

```js
const gpu = await captureFrame({Renderer: WebGPURenderer, createFrame, requested: 'webgpu'});
const gl = await captureFrame({Renderer: WebGPURenderer, createFrame, requested: 'webgl2'});
if (gpu.image && gl.image) {
  const diff = pixelDiff(gpu.image, gl.image, 16);
  console.log(diff.changed, diff.pixels, diff.maxDelta);
} else {
  console.log('Not comparable', gpu.actual, gpu.error, gl.actual, gl.error);
}
```

The factory may be async; await assets before returning the scene. Dispose only resources owned by the fixture. The capture helper uses one 640×360 frame at pixel ratio 1, no antialiasing, and rejects an entirely black or empty capture as ambiguous. Pixel differences mark any channel delta above the supplied threshold; treat small edge differences as diagnostic, not an automatic failure. This is not a comparison with the separate legacy `WebGLRenderer`, a device certification, or a performance benchmark. It runs locally without telemetry or external assets.

## Test

```sh
npx playwright install chromium
node --test parity.test.mjs
PARITY_SWIFTSHADER=1 PARITY_REQUIRE_GPU=1 node --test parity.test.mjs
```

The last command explicitly opts into the software GPU path in Playwright Chromium and fails if a comparison cannot run. Use only with trusted local fixtures; the flags are for testing, not browser deployment. A passing software run does not prove compatibility with native Safari or physical GPUs. Test on your target hardware separately.

Motivation: [Three.js renderer and fallback documentation](https://threejs.org/manual/en/webgpurenderer.html) and [a reported cross-backend appearance difference](https://github.com/mrdoob/three.js/issues/31132).
