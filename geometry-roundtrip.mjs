import { pathToFileURL } from 'node:url';
import {
  CurvePath, LineCurve3, Mesh, MeshBasicMaterial, ObjectLoader,
  REVISION, TubeGeometry, Vector3
} from 'three';

/**
 * Compare standard TubeGeometry vertex attributes and index after persistence.
 * No rendering or source changes. The original geometry belongs to the caller.
 */
export function compareGeometry(original, restored, tolerance = 1e-6) {
  const mismatches = [];
  if (!Number.isFinite(tolerance) || tolerance < 0) {
    throw new TypeError('tolerance must be a nonnegative finite number');
  }
  const compareAttribute = (name, a, b, epsilon) => {
    if (!a || !b || a.count !== b.count || a.itemSize !== b.itemSize ||
        a.normalized !== b.normalized) {
      mismatches.push(`${name}: missing attribute or different layout`);
      return;
    }
    if (a.array.length !== b.array.length) {
      mismatches.push(`${name}: different array length`);
      return;
    }
    for (let i = 0; i < a.array.length; i++) {
      const x = a.array[i], y = b.array[i];
      if (!Number.isFinite(x) || !Number.isFinite(y) || Math.abs(x - y) > epsilon) {
        mismatches.push(`${name}[${i}]: ${x} != ${y}`);
        break;
      }
    }
  };
  for (const name of ['position', 'normal', 'uv']) {
    compareAttribute(name, original.getAttribute(name), restored.getAttribute(name), tolerance);
  }
  compareAttribute('index', original.getIndex(), restored.getIndex(), 0);
  return mismatches;
}

const roundtrip = value => JSON.parse(JSON.stringify(value));

/** Exercise parameter-based TubeGeometry JSON and the normal Mesh/ObjectLoader path. */
export function checkTubeRoundtrip(geometry, { tolerance = 1e-6 } = {}) {
  if (geometry?.type !== 'TubeGeometry') {
    throw new TypeError('Construct a Three.js TubeGeometry and pass it to checkTubeRoundtrip');
  }
  if (!Number.isFinite(tolerance) || tolerance < 0) {
    throw new TypeError('tolerance must be a nonnegative finite number');
  }
  const methods = [];
  const check = (method, load) => {
    let restored;
    try {
      restored = load();
      const mismatches = compareGeometry(geometry, restored, tolerance);
      methods.push({ method, pass: mismatches.length === 0,
        restoredVertices: restored.getAttribute('position')?.count ?? null, mismatches });
    } catch (error) {
      methods.push({ method, pass: false,
        error: { name: error?.name ?? 'Error', message: error?.message ?? String(error) } });
    } finally {
      if (restored && restored !== geometry) restored.dispose();
    }
  };
  check('TubeGeometry.fromJSON', () => TubeGeometry.fromJSON(roundtrip(geometry.toJSON())));
  check('ObjectLoader.parse(Mesh.toJSON())', () => {
    const material = new MeshBasicMaterial();
    let loadedMesh;
    try {
      loadedMesh = new ObjectLoader().parse(roundtrip(new Mesh(geometry, material).toJSON()));
      return loadedMesh.geometry;
    } finally {
      material.dispose();
      loadedMesh?.material?.dispose();
    }
  });
  return { revision: REVISION, pathType: geometry.parameters?.path?.type ?? null,
    originalVertices: geometry.getAttribute('position')?.count ?? null,
    pass: methods.every(result => result.pass), methods };
}

/** Entirely synthetic control and composite-path fixtures for a bend in a cable. */
export function makeFixture(composite = false) {
  const start = new Vector3(-1, 0, 0), turn = new Vector3(0, .4, 0),
    end = new Vector3(1, 1, .2);
  const curve = new LineCurve3(start, end);
  if (!composite) return new TubeGeometry(curve, 12, .3, 5, false);
  const path = new CurvePath();
  path.add(new LineCurve3(start, turn));
  path.add(new LineCurve3(turn, end));
  return new TubeGeometry(path, 12, .3, 5, false);
}

export function checkFixtures({ controlOnly = false } = {}) {
  const fixtures = [];
  for (const [name, composite] of [
    ['single-line-control', false],
    ...(!controlOnly ? [['composite-cable-path', true]] : [])
  ]) {
    const geometry = makeFixture(composite);
    try {
      fixtures.push({ name, ...checkTubeRoundtrip(geometry) });
    } finally {
      geometry.dispose();
    }
  }
  return { pass: fixtures.every(fixture => fixture.pass), fixtures };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const args = process.argv.slice(2);
  if (args.length > 1 || (args.length === 1 && args[0] !== '--control')) {
    console.error('Usage: node geometry-roundtrip.mjs [--control]');
    process.exitCode = 2;
  } else {
    const result = checkFixtures({ controlOnly: args[0] === '--control' });
    console.log(JSON.stringify(result, null, 2));
    process.exitCode = result.pass ? 0 : 1;
  }
}
