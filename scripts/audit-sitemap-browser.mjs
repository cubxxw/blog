// Load each published page, including deferred local scripts, in Chromium.
// Links outside the site and service endpoints are not exercised here.
import fs from 'node:fs';
import {verifyBuild} from './audit-build.mjs';
import path from 'node:path';
import { chromium } from '@playwright/test';
import { createOutputServer, resolveOutputFile } from './serve-site-output.mjs';

const root = process.env.SITE_OUTPUT_DIR || 'public';
const dir = process.env.AUDIT_DIR || 'audit';
const stage = process.argv[2] || 'after';
const {urls, sha, candidateBuild} = JSON.parse(fs.readFileSync(path.join(dir,stage+'.json')));
const build = verifyBuild(root,sha);
if(candidateBuild?.digest!==build.digest) throw new Error('Mismatched matrix and sitemap outputs');
const server = createOutputServer({publicDir:root});
await new Promise(resolve => server.listen(Number(process.env.SITE_PORT || 15181), '127.0.0.1', resolve));
const origin = 'http://127.0.0.1:'+server.address().port;
const browser = await chromium.launch({executablePath:process.env.AUDIT_CHROME,args:['--use-angle=metal']});
const report = {sha,build,searchChecks:0,pages:[], errors:[], missingFiles:{}, links:0};
const toCheck = new Map();
const standalone = new Set(['/about/quest/', '/zh/about/quest/']);
for (const index of ['/index.json', '/zh/index.json']) {
  const entries = JSON.parse(fs.readFileSync(resolveOutputFile(root,index),'utf8'));
  if (!Array.isArray(entries) || !entries.length) throw new Error('Empty search index '+index);
}
try {
  const context = await browser.newContext({serviceWorkers:'block', viewport:{width:1440,height:900}});
  await context.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin === origin) return route.continue();
    return route.abort();
  });
  for (const url of urls) {
    const page = await context.newPage();
    const log = error => report.errors.push({url,error});
    page.on('pageerror',e=>log(e.message));
    page.on('console',m=>{if (m.type()==='error') log(m.text()+' '+m.location().url);});
    page.on('response',r=>{if(r.status()>=400) log(r.status()+' '+r.url());});
    try {
      const res = await page.goto(origin+url,{waitUntil:'load',timeout:15000});
      await page.waitForTimeout(150);
      const links = await page.evaluate(() => [...document.links].flatMap(el=>{
        try {
          const target = new URL(el.href);
          if (target.origin === location.origin || target.hostname === 'cubxxw.com') return [target.pathname];
        } catch {}
        return [];
      }));
      for (const target of links) {
        if (!toCheck.has(target)) toCheck.set(target,new Set());
        toCheck.get(target).add(url);
      }
      // Trigger the same deferred controller as a real navigation action,
      // including in layouts that intercept keyboard shortcuts themselves.
      if (!standalone.has(url) || await page.locator('#search-command-palette').count()) {
        const index = url.startsWith('/zh/') ? '/zh/index.json' : '/index.json';
        let fetched = false;
        page.on('response', r=>{if (r.ok() && r.url()===origin+index) fetched = true;});
        await page.locator('[data-search-trigger], .nav-search-trigger').first().evaluate(
          trigger=>trigger.click(), undefined, {timeout:3000});
        await page.waitForFunction(() => {
          const input = document.querySelector('.search-palette__input');
          return window.__searchPaletteReady && input?.getAttribute('aria-busy')==='false'
            && !document.querySelector('#search-command-palette').hidden;
        }, undefined, {timeout:6000});
        if (await page.locator('#search-index-retry').isVisible()) log('Search index failed to load');
        if (!fetched) log('Expected local index '+index);
        report.searchChecks++;
      }
      report.pages.push({url,status:res.status(),links:links.length});
    } catch(e) {log(e.message);}
    await page.close();
    if (report.pages.length % 50 === 0) console.log(report.pages.length,'loaded,',report.errors.length,'errors');
  }
} finally {
  await browser.close();
  server.close();
}
report.links = toCheck.size;
for (const [target,source] of toCheck) {
  if(!resolveOutputFile(root,target)) report.missingFiles[target]=[...source];
}
fs.writeFileSync(path.join(dir,stage+'-browser.json'),JSON.stringify(report,null,2)+'\n');
console.log(report.pages.length,'loaded,',report.errors.length,'errors,',report.links,'link paths,',
            Object.keys(report.missingFiles).length,'require redirect verification');
if(report.pages.length!==urls.length || report.errors.length || Object.keys(report.missingFiles).length) process.exitCode=1;
