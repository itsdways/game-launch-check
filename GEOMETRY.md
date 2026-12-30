# Tube geometry persistence contract

When editing a cable, rail or other tube-shaped object in Three.js, the live mesh can look right even if its parameter-based JSON cannot reload. Catch that before you rely on saves or imported scenes.

## Run the original synthetic fixtures

```sh
npm ci
node geometry-roundtrip.mjs --control
node geometry-roundtrip.mjs
node --test geometry-roundtrip.test.mjs
```

The CLI produces a JSON result for each geometry and each reload method. Exit codes: 0 if all requested fixtures pass, 1 if any reload or attribute comparison fails, 2 for invalid options.

As verified December 30, 2026, Three.js r188 (npm 0.188.0) successfully creates and reloads the single-line control (78 vertices). The two-segment composite cable also creates 78 vertices but both reload paths fail with a constructor error. This corresponds to upstream [Three.js #36194](https://github.com/mrdoob/three.js/issues/36194), filed December 30, 2026 and open at verification. The test fixture is original and uses a bend rather than the reporter's single-line wrapper.

The full CLI is **expected to exit 1** on that pinned upstream release, which is the actionable diagnostic rather than a failure of the checker. The unit suite verifies the control, detects a deliberately altered vertex, and confirms the checker catches and reports the r188 defect. If a later release fixes the upstream issue, re-run with the newer dependency and the full CLI can pass.

## Use your own geometry as a contract

Copy `geometry-roundtrip.mjs` into a project with Three.js installed, and call:

```js
import { checkTubeRoundtrip } from './geometry-roundtrip.mjs';

const result = checkTubeRoundtrip(myTubeGeometry);
console.log(JSON.stringify(result, null, 2));
if (!result.pass) process.exitCode = 1;
```

Checks:

- `TubeGeometry.fromJSON` after an actual JSON stringify/parse
- `ObjectLoader.parse` after serializing a synthetic Mesh containing the input geometry
- Vertex/normal/UV attribute layout and numeric values (absolute tolerance 1e-6 by default)
- Exact index layout and contents

No WebGL context or browser is necessary. This deliberately tests the standard parameter-based TubeGeometry serialization, not arbitrary custom BufferGeometry attributes, glTF, scene materials, world transforms, texture downloads, geometry performance, or persistence in an application's storage backend. It does not patch upstream or claim to restore existing broken saves.

Related official documentation: [TubeGeometry](https://threejs.org/docs/pages/TubeGeometry.html), [ObjectLoader](https://threejs.org/docs/pages/ObjectLoader.html).
