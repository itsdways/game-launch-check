# First-frame and resize smoke check

Use this optional check on a **WebGL canvas you control**, alongside the existing launch flow. It checks a test callback published by the app: a real WebGL context, a live attached canvas, an allocated drawing buffer, a new frame after a desktop viewport resize, and optionally a known RGBA sample from a controlled draw.

```sh
# Install the repository dependencies and Playwright Chromium if needed.
npm ci
npx playwright install chromium

# In one terminal:
python3 -m http.server --bind 127.0.0.1 8765 -d examples

# In another:
node graphics-check.mjs http://127.0.0.1:8765/graphics-fixture.html chromium 0,255,0,255
node --test graphics.test.mjs
```

The fixture draws one green full-screen triangle. Inside the same draw callback it reads the center pixel from the default framebuffer, which starts black. The test passes both the first draw and a resized redraw; it also checks the WebGL 1 branch, a skipped draw that leaves the pixel black, and a stale resize that does not produce a new frame. No dependency on a captured game, image, or external asset. Screenshot production is not part of this CLI.

## Connect your own test build

Publish the following object **only** in a test build. Set it after a successful draw, not in a loading-screen animation, and keep incrementing the same frame number across resizes. This is the shape (the last line assumes these variables are available in your actual render callback):

```js
// context: your actual context; canvas: the connected HTMLCanvasElement.
// rgba: four bytes read in the render callback (for known output, choose
// a deterministic patch or a controlled shader in a test scene).
window.gameLaunchGraphics = { context, canvas, frame: ++drawGeneration, rgba: Array.from(rgba) };
```

If your application exposes a WebGL context via its engine, pass that existing object; the checker doesn't ask the canvas to create another one. Publish after the render and sample together. Use `0,255,0,255` only with the fixture or a known green draw. Without an expected RGBA, the checker only checks the sample shape and app readiness contract, not its content. The trusted test hook may report a wrong sample if implemented incorrectly; the result is not independent pixel proof of an arbitrary page.

Output records Chromium/Firefox/WebKit, executable version, actual WebGL 1 or 2 context, reported GL version, drawing-buffer dimensions, CSS dimensions, and an unmasked renderer **when exposed**. An unavailable or generic renderer is not evidence of hardware acceleration; a named renderer can still be a software one. Playwright WebKit is not a substitute for testing production Safari on physical hardware. Resize expects the canvas geometry and buffer to adapt; the checker is not designed for intentionally fixed-size games, WebGPU, OffscreenCanvas workers, iframes, gameplay or visual quality evaluation, or continuous-test instrumentation. It does not estimate FPS or recommend reads in a release render loop. Exit 0 means all scoped checks passed; 1 means a check failed and 2 means setup/usage error.

## Where this fits with Playwright

- [Locator assertions](https://playwright.dev/docs/api/class-locatorassertions) are appropriate for loading state and geometry, but a visible canvas can still have no intended drawing.
- [Screenshots](https://playwright.dev/docs/screenshots) and [visual comparisons](https://playwright.dev/docs/test-snapshots) check the browser's **composited** appearance. Use them to test overlays and actual presentation. A framebuffer sample is useful alongside them, not a replacement; it does not determine whether a DOM overlay obscures the canvas.
- [WebGL readPixels](https://developer.mozilla.org/en-US/docs/Web/API/WebGLRenderingContext/readPixels) provides the sampling primitive. Sample at the point of draw so the app doesn't have to preserve the default framebuffer.
