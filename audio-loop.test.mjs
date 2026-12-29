import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync, execFileSync } from 'node:child_process';
import { mkdtemp, cp, readFile, writeFile, rm } from 'node:fs/promises';
import { join, dirname } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { checkAudio } from './audio-loop.mjs';

const root=dirname(fileURLToPath(import.meta.url));

test('renders known clean, discontinuous, quiet, and cropped loops in installed engines', async t=>{
  const dir=await mkdtemp(join(tmpdir(),'loop-qa-'));
  t.after(()=>rm(dir,{recursive:true,force:true}));
  await cp(join(root,'audio-fixtures','make.mjs'),join(dir,'make.mjs'));
  execFileSync(process.execPath,[join(dir,'make.mjs')]);
  const input=JSON.parse(await readFile(join(root,'audio-fixtures','loops.json'),'utf8'));
  const path=join(dir,'loops.json');
  const all=process.env.GAME_LAUNCH_AUDIO_ALL==='1';
  await writeFile(path,JSON.stringify({...input,browsers:all?['chromium','firefox','webkit']:['chromium']}));
  const r=await checkAudio(path);
  assert.equal(r.exitCode,1,JSON.stringify(r));
  for (const {assets, status} of r.results) {
    assert.equal(status,'tested');
    assert.deepEqual(assets.map(a=>a.findings),[[],['seam-jump'],['quiet-at-seam'],[]]);
    assert.equal(assets[3].loopEndFrame-assets[3].loopStartFrame,2400);
    assert(assets.every(a=>a.wrapError<=1e-4));
  }
  assert(r.parity.every(p=>p.status===(all?'match':'not-compared')));
});

test('invalid manifest exits 2 before launching an engine', async t=>{
  const dir=await mkdtemp(join(tmpdir(),'bad-loop-qa-'));
  t.after(()=>rm(dir,{recursive:true,force:true}));
  const path=join(dir,'loops.json');
  await writeFile(path,JSON.stringify({assets:[{file:'x.wav',start:3,end:2}],browsers:['chromium']}));
  const result=spawnSync(process.execPath,[join(root,'audio-loop.mjs'),path],{encoding:'utf8'});
  assert.equal(result.status,2);
  assert.match(result.stderr,/Invalid loop spec/);
});
