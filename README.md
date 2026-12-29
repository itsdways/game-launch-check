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
