import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { REVISION } from 'three';
import { checkTubeRoundtrip, compareGeometry, makeFixture } from './geometry-roundtrip.mjs';

test('single-line TubeGeometry reloads through both persistence routes', () => {
  const tube = makeFixture();
  try {
    const report = checkTubeRoundtrip(tube);
    assert.equal(report.pass, true);
    assert.equal(report.originalVertices, 78);
    assert.equal(report.methods.length, 2);
    assert.ok(report.methods.every(method => method.restoredVertices === 78 && method.pass));
    assert.equal(tube.getAttribute('position').count, 78);
  } finally { tube.dispose(); }
});

test('geometry comparison detects altered persisted positions', () => {
  const original = makeFixture(), altered = makeFixture();
  try {
    const pos = altered.getAttribute('position');
    pos.setX(2, pos.getX(2) + .125);
    assert.match(compareGeometry(original, altered)[0], /^position\[/);
    assert.throws(() => compareGeometry(original, altered, -1));
  } finally { original.dispose(); altered.dispose(); }
});

test('composite cable catches both r188 failures without throwing from the checker', () => {
  const tube = makeFixture(true);
  try {
    const result = checkTubeRoundtrip(tube);
    assert.equal(result.pathType, 'CurvePath');
    assert.equal(result.originalVertices, 78);
    if (REVISION === '188') {
      assert.equal(result.pass, false);
      assert.equal(result.methods.length, 2);
      for (const method of result.methods) {
        assert.equal(method.pass, false);
        assert.equal(method.error.name, 'TypeError');
        assert.match(method.error.message, /not a constructor/);
      }
    } else {
      // On a later revision this may be fixed; this test only requires a consistent result.
      assert.equal(result.pass, result.methods.every(method => method.pass));
    }
  } finally { tube.dispose(); }
});

test('CLI returns meaningful exit codes and JSON, including the known r188 failure', () => {
  const cli = fileURLToPath(new URL('./geometry-roundtrip.mjs', import.meta.url));
  const run = (...args) => spawnSync(process.execPath, [cli, ...args], { encoding: 'utf8' });
  const control = run('--control');
  assert.equal(control.status, 0);
  assert.equal(JSON.parse(control.stdout).pass, true);
  const all = run();
  const report = JSON.parse(all.stdout);
  assert.equal(all.status, report.pass ? 0 : 1);
  if (REVISION === '188') assert.equal(all.status, 1);
  assert.equal(run('--unknown').status, 2);
});
