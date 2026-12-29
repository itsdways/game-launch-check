import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';

test('local fixture survives start, save, reload and resume; bad asset fails', async () => {
  const html = await readFile(new URL('fixture.html', import.meta.url));
  const server = createServer((req,res)=>{
    if (req.url === '/missing.js') {res.writeHead(404);res.end();return;}
    res.setHeader('Content-Type','text/html');
    res.end(req.url === '/bad' ? '<script src="/missing.js"></script>' : html);
  });
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const root = 'http://127.0.0.1:' + server.address().port;
  const run = (...args) => promisify(execFile)(process.execPath,['check.mjs',...args]);
  try {
    const {stdout} = await run(root,'flow.json');
    assert.deepEqual(JSON.parse(stdout).checks.map(row=>row.name),
      ['Entry page','initial flow','reload flow','Same-origin resource errors','Uncaught JavaScript errors']);
    await assert.rejects(run(root+'/bad'), e => e.code === 1 &&
      JSON.parse(e.stdout).checks.some(row => !row.pass && row.detail.some?.(x=>x.includes('/missing.js'))));
  } finally { await new Promise(resolve=>server.close(resolve)); }
});
