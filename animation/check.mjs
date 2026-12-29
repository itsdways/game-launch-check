import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {basename,dirname,join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createRequire} from 'node:module';
import {chromium} from 'playwright';
const require=createRequire(import.meta.url);
const root=dirname(dirname(require.resolve('three')));

export async function animationCheck({model,contract}) {
  const {times,targets,clip,tolerance=0.0001}=contract;
  if(typeof clip!=='string'||!clip.trim()||!Number.isFinite(tolerance)||tolerance<=0||
     !Array.isArray(times)||times.length<2||times.length>100||
     times.some((x,i)=>!Number.isFinite(x)||x<0||(i&&x<=times[i-1]))||
     !targets||Array.isArray(targets)||typeof targets!=='object'||!Object.keys(targets).length||
     Object.values(targets).some(series=>!Array.isArray(series)||series.length!==times.length||
       series.some(p=>!Array.isArray(p)||p.length!==3||p.some(x=>!Number.isFinite(x)))))
    throw new Error('Invalid animation contract');
  // Only the chosen model and the installed Three.js modules are served, on loopback.
  const asset=await readFile(model);
  const browserModule=await readFile(new URL('./browser.mjs',import.meta.url));
  const server=createServer(async (req,res)=>{
    try {
      const p=new URL(req.url,'http://localhost').pathname;
      if(p==='/') {
        res.setHeader('Content-Type','text/html');
        return res.end('<!doctype html><script type="importmap">{"imports":{"three":"/three/build/three.module.js","three/addons/":"/three/examples/jsm/"}}</script>');
      }
      if(p==='/model') return res.end(asset);
      if(p==='/browser.mjs') {res.setHeader('Content-Type','text/javascript');return res.end(browserModule);}
      if(!/^\/three\/(build|examples\/jsm)\/(?:[\w.-]+\/)*[\w.-]+\.js$/.test(p) ||
         p.split('/').includes('..')) {res.writeHead(404);return res.end();}
      const module=await readFile(join(root,p.slice('/three/'.length)));
      res.setHeader('Content-Type','text/javascript');
      res.end(module);
    } catch {res.writeHead(404);res.end();}
  });
  let browser;
  await new Promise((resolve,reject)=>server.listen(0,'127.0.0.1',resolve).once('error',reject));
  try {
    browser=await chromium.launch();
    const page=await browser.newPage();
    const origin='http://127.0.0.1:'+server.address().port;
    // Embedded data URLs and GLB buffers only: never follow model-supplied external networking.
    await page.route('**/*',route=>route.request().url().startsWith(origin+'/') ? route.continue() : route.abort());
    await page.goto(origin,{timeout:15000});
    const result=await page.evaluate(async args=>(await import('/browser.mjs')).sample(args),{clip,targets,times});
    const failures=[];
    for(const [name,series] of Object.entries(targets)) series.forEach((expected,i)=>{
      const observed=result.actual[name][i];
      if(expected.some((n,j)=>!Number.isFinite(observed[j])||Math.abs(n-observed[j])>tolerance))
        failures.push({node:name,seconds:times[i],expected,observed});
    });
    return {pass:!failures.length,model:basename(model),clip,times,...result,failures};
  } finally {
    await browser?.close();
    await new Promise(resolve=>server.close(resolve));
  }
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href) {
  const [model,config,...extra]=process.argv.slice(2);
  if(!model||!config||extra.length) {
    console.error('Usage: node animation/check.mjs MODEL CONTRACT.json');process.exitCode=2;
  } else try {
    const result=await animationCheck({model,contract:JSON.parse(await readFile(config,'utf8'))});
    console.log(JSON.stringify(result,null,2));process.exitCode=result.pass?0:1;
  } catch(e){console.error(e.message);process.exitCode=2;}
}
