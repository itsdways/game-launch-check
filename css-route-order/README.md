# CSS route-order check

Verify that one destination has the same computed CSS when loaded directly and when reached through a series of in-app interactions. Use it on a staging site you own or are authorized to test. Choose properties where style must not depend on navigation history.

    npm ci
    npx playwright install chromium
    python3 -m http.server 8000 --bind 127.0.0.1

In another shell:

    node css-route-order/check.mjs http://127.0.0.1:8000/css-route-order/fixture.html css-route-order/fixture.json
    node css-route-order/check.mjs 'http://127.0.0.1:8000/css-route-order/fixture.html?inject' css-route-order/fixture.json

The first command passes. The second adds a late stylesheet on the Settings route, then confirms the Home color changes only on the navigated path. It should exit 1, with both actual values. The fixture simulates the cascade symptom; it does not use Vite, reproduce its bundler internals, patch the upstream bug, or require a framework.

Copy the JSON contract for your game. Set `destination` to the exact same-origin URL, absolute or relative to the start URL. `steps` perform clicks and visible assertions in sequence. Set `ready` to a visible marker that appears **after** lazy styles and content are loaded. Use unique selectors in `probes` and CSS property names as they appear in computed style. Each path uses a separate fresh browser context with the same viewport and reduced motion. Choose `"browser":"firefox"` or `"browser":"webkit"` and install the engine to run those paths. This can flag deliberate state-based themes too; keep expected UI state identical. This is a computed-style sample, not a full screenshot diff or proof of CSS correctness.

Exit 0: probes agree. Exit 1: different values. Exit 2: invalid contract, missing selectors, failed navigation, or setup error.

Motivation: [Vite #24584](https://github.com/vitejs/vite/issues/24584) documents lazy route navigation changing same-specificity CSS order despite direct loads looking correct. Upstream [PR #24619](https://github.com/vitejs/vite/pull/24619) was open when this fixture was written.
