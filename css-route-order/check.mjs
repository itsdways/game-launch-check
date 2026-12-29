import {readFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {chromium,firefox,webkit} from 'playwright';

export async function checkRouteStyles(entry, config) {
  const base=new URL(entry);
  if(!/^https?:$/.test(base.protocol)||base.username||base.password) throw new Error('Use an HTTP(S) URL without credentials');
  const {destination, steps, probes, ready, browser='chromium'}=config;
  if(!['chromium','firefox','webkit'].includes(browser) ||
     typeof destination!=='string'||!destination.trim()||typeof ready!=='string'||!ready.trim()||
     !Array.isArray(steps)||!steps.some(x=>x?.action==='click')||
     steps.some(x=>!['click','visible'].includes(x?.action)||typeof x.selector!=='string'||!x.selector.trim())||
     !Array.isArray(probes)||!probes.length||probes.some(x=>typeof x?.selector!=='string'||!x.selector.trim()||
       !Array.isArray(x.properties)||!x.properties.length||x.properties.some(p=>typeof p!=='string'||!/^[-a-zA-Z][-a-zA-Z0-9]*$/.test(p))))
    throw new Error('Invalid route contract: specify destination, ready selector, click steps and computed-style probes');
  const target=new URL(destination,base);
  if(target.origin!==base.origin||target.username||target.password)
    throw new Error('Destination must be on the same origin');
  const instance=await {chromium,firefox,webkit}[browser].launch();
  async function capture(inApp) {
    // Separate fresh browser contexts prevent sharing cached styles or local state.
    const context=await instance.newContext({viewport:{width:1280,height:720},reducedMotion:'reduce'});
    try {
      const page=await context.newPage();
      const response=await page.goto(inApp?base.href:target.href,{waitUntil:'load',timeout:15000});
      if(!response?.ok()||new URL(page.url()).origin!==base.origin) throw new Error('Page load failed or left configured origin');
      if(inApp) for(const {action,selector} of steps) {
        if(new URL(page.url()).origin!==base.origin) throw new Error('Navigation left configured origin');
        const item=page.locator(selector);
        if(action==='click') await item.click({timeout:5000});
        else await item.waitFor({state:'visible',timeout:5000});
      }
      await page.waitForURL(u=>u.href===target.href,{timeout:5000});
      await page.locator(ready).waitFor({state:'visible',timeout:5000});
      return await page.evaluate(list=>list.map(({selector,properties})=>{
        const nodes=document.querySelectorAll(selector);
        if(nodes.length!==1) throw new Error('Expected exactly one element for selector: '+selector);
        const style=getComputedStyle(nodes[0]);
        return {selector,values:properties.map(property=>{
          const value=style.getPropertyValue(property).trim();
          if(!value)throw new Error('Computed property unavailable: '+property);
          return {property,value};
        })};
      }),probes);
    } finally {await context.close();}
  }
  try {
    const direct=await capture(false), navigated=await capture(true);
    const differences=[];
    for(const [i,p] of direct.entries()) for(const [j,v] of p.values.entries()) {
      const candidate=navigated[i].values[j].value;
      if(v.value!==candidate) differences.push({selector:p.selector,property:v.property,direct:v.value,navigated:candidate});
    }
    return {pass:!differences.length,browser,destination:target.origin+target.pathname,probes:direct,differences};
  } finally{await instance.close();}
}

if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href) {
  const [url,config,...extra]=process.argv.slice(2);
  if(!url||!config||extra.length){console.error('Usage: node css-route-order/check.mjs INITIAL_URL contract.json');process.exitCode=2;}
  else try {
    const result=await checkRouteStyles(url,JSON.parse(await readFile(config,'utf8')));
    console.log(JSON.stringify(result,null,2));process.exitCode=result.pass?0:1;
  } catch(e){console.error(e.message);process.exitCode=2;}
}
