# Game Launch Check

A release smoke test for your browser game. Open a URL in a fresh headless browser, check the entry page, flag failed same-origin requests and uncaught JavaScript errors, and optionally exercise start, save, reload and resume with selectors you supply. Use on games you own or are authorized to test.

## Quick start

Requires Node 20+.

    npm ci
    npx playwright install chromium
    node check.mjs https://your-game.example
    npm test

To try the included game, run `python3 -m http.server 8000 --bind 127.0.0.1` from the repository and then `node check.mjs http://127.0.0.1:8000/fixture.html flow.json` in another terminal.

Copy `flow.json` and replace its selectors with your own. Each step uses `click` or `visible`. The optional `browser` value can be `chromium` (default), `webkit`, or `firefox`; install the matching Playwright browser first. Chromium and WebKit builds are not substitutes for device-specific Chrome or Safari verification. Each run uses a fresh browser profile; reload keeps that run's storage.

The CLI prints JSON and returns 1 on check failure or 2 for incorrect argument count. Checks run only through page load and the configured interactions, so late-loading issues may need a visible assertion. Without a flow it does not prove the game can be played. It is not a performance or security scanner. No telemetry.

See [MIT license](LICENSE). For bug reports, include the browser engine, failed check, and a minimal public reproduction without private URLs or credentials.

## Check that saves survive an upgrade

Serve the examples as above and run:

    node check.mjs http://127.0.0.1:8000/fixture.html upgrade-flow.json

Use an owned staging site. Replace the selectors with the two build-specific markers and a checkpoint marker that only becomes visible when the save is actually restored. The initial steps should create and save a recognizable **synthetic** checkpoint. Upgrade steps can click Resume before the mandatory final assertion. The runner checks that v1 and v2 are distinguishable and reuses the same browser context without reading or exporting stored progress.

This is a **two-URL, same-origin simulation**. It verifies compatibility for origin-scoped storage in the same browser context, not post-deploy cache invalidation at the same path or storage behavior in cross-origin frames. It does not clear caches, force service-worker activation, or migrate progress across hosts. Test those environments separately if they matter for release.

The workflow was motivated by [real save reports on itch.io](https://itch.io/t/2346400/html5-local-storage-is-lost-at-every-update) and the [Godot forum](https://forum.godotengine.org/t/problem-with-saving-game-progress-in-a-web-game-on-itch-io/10228); those reports include differing configurations and do not establish a single platform-wide defect.

## Animation playback fixture

See [the browser animation contract](animation/README.md) to check that a glTF clip moves the intended node at known times.

## Audio loop and graphics checks

- [Audio loop QA](AUDIO.md): compare a declared loop across requested Playwright browser engines using decoded and offline-rendered samples.
- [Renderer Parity demo](parity/README.md): compare verified WebGPU and WebGL 2 fallback frames from the same Three.js scene with a visual diff.
- [Graphics smoke check](GRAPHICS.md): verify a controlled WebGL first draw and a fresh draw after a viewport resize.
- [Issue evidence and related tools](WHY-THESE-CHECKS.md): what motivated the checks, what alternatives already cover, and exactly what these tests do not prove.

The included test suite uses synthetic content and the Playwright Chromium build by default. For a slower machine, run `node --test --test-concurrency=1`.

## CSS route-order check

See [the navigation style fixture](css-route-order/README.md) for direct-vs-navigated computed CSS checks.

## Tube geometry persistence

See [the TubeGeometry roundtrip contract](GEOMETRY.md) to check whether procedural cables and rails survive standard Three.js JSON save/reload, including the currently affected composite-path fixture.
