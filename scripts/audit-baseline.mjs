// Run against a minified production build, with a fresh context per navigation.
// AUDIT_DIR holds large evidence outside the checkout. See docs/study-audit.md.
import fs from 'node:fs';
import {verifyBuild} from './audit-build.mjs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { createServer } from 'node:http';
import { gzipSync } from 'node:zlib';
import { chromium } from '@playwright/test';
import { resolveOutputFile } from './serve-site-output.mjs';

const stage = process.argv[2] || 'baseline';
const dir = process.env.AUDIT_DIR || 'audit';
const shots = stage === 'baseline' ? 'before' : stage;
fs.mkdirSync(path.join(dir, shots), { recursive: true });
const root = process.env.SITE_OUTPUT_DIR || 'public';
// Diagnostics always use a separate output. Never replace a matrix or its failures.
const paired = process.argv.includes('--paired');
const control = process.env.AUDIT_CONTROL_DIR;
if (paired && (!control || fs.realpathSync(control) === fs.realpathSync(root))) {
  throw new Error('Paired trials require a separate original build in AUDIT_CONTROL_DIR');
}
let serving = root, trial = 0;
const reportFile = path.join(dir, stage + (paired ? '-paired.json' : '.json'));
if(stage==='baseline' && (paired || fs.existsSync(reportFile)))
  throw new Error('Baseline already recorded or invalid paired stage. Use a new AUDIT_DIR.');
const origin = 'http://127.0.0.1:' + (process.env.SITE_PORT || 15181);
const articles = ['ai-agent/posts/agent-eval-from-failures/', 'growth/posts/2026-annual-review/'];
const room = fs.existsSync(path.join(root,'space/index.html')) ? 'space/' : 'projects/';
const routes = ['/', '/zh/'].flatMap(prefix =>
  ['', 'articles/', 'columns/', room, 'about/', 'travel/', ...articles].map(slug => prefix + slug));
const mime = { html:'text/html; charset=utf-8', js:'application/javascript', mjs:'application/javascript',
  css:'text/css', json:'application/json', xml:'application/xml', svg:'image/svg+xml', webp:'image/webp',
  jpg:'image/jpeg', jpeg:'image/jpeg', avif:'image/avif', gif:'image/gif', png:'image/png', woff2:'font/woff2', mp3:'audio/mpeg' };
const cache = new Map();
const server = createServer((req, res) => {
  const file = resolveOutputFile(serving, req.url);
  if (!file) return res.writeHead(404).end();
  const ext = path.extname(file).slice(1);
  res.setHeader('Content-Type', mime[ext] || 'application/octet-stream');
  if (req.method === 'HEAD') return res.end();
  if (/^(html|js|mjs|css|json|xml|svg)$/.test(ext)) {
    res.setHeader('Content-Encoding', 'gzip');
    if (!cache.has(file)) cache.set(file, gzipSync(fs.readFileSync(file)));
    return res.end(cache.get(file));
  }
  fs.createReadStream(file).pipe(res);
});
await new Promise(resolve => server.listen(Number(new URL(origin).port), '127.0.0.1', resolve));
const xml = fs.readFileSync(path.join(root, 'sitemap.xml'), 'utf8');
const urls = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map(m => new URL(m[1]).pathname);
const report = { stage, buildKiB:Number(execFileSync('du',['-sk',root],{encoding:'utf8'}).split(/\s+/)[0]), sha:execFileSync('git',['rev-parse','HEAD'], {encoding:'utf8'}).trim(),
  when:new Date().toISOString(), urls, broken:[], placeholders:[], pages:[] };
// An old baseline remains comparable only when both the CDN and the static
// backup keep the old room URLs. Never remap project articles or the homepage.
if (room === 'space/') {
  const redirects = fs.readFileSync(path.join(root,'_redirects'),'utf8').split(/\r?\n/).map(line=>line.trim().split(/\s+/));
  report.roomRedirects = {};
  for (const prefix of ['/','/zh/']) {
    const from=prefix+'projects/', to=prefix+room;
    const alias=fs.readFileSync(resolveOutputFile(root,from),'utf8');
    if (!redirects.some(([a,b,status])=>a===from && b===to && status==='301!') ||
        !alias.includes('url='+to+'"') || !alias.includes('location.search') || !alias.includes('location.hash'))
      throw new Error('Missing room migration for '+from);
    report.roomRedirects[from]=to;
  }
}
if (fs.existsSync(fs.realpathSync(root)+'.audit.json') || paired)
  report.candidateBuild = verifyBuild(root,report.sha);
if (paired) {
  const original = JSON.parse(fs.readFileSync(path.join(dir,'baseline.json')));
  report.control = original.sha;
  report.controlBuild = verifyBuild(control,report.control);
  if(original.candidateBuild && original.candidateBuild.digest!==report.controlBuild.digest)
    throw new Error('Control differs from the original baseline output');
  report.controlOrigin = original.candidateBuild ? 'original digest verified' : 'same commit rebuilt, no original digest';
  if(report.candidateBuild.digest===report.controlBuild.digest ||
    report.candidateBuild.base!==report.controlBuild.base || report.candidateBuild.base!==origin+'/' ||
    report.candidateBuild.hugo!==report.controlBuild.hugo)
    throw new Error('Expected distinct builds with matching Hugo version and URL');
}
for (const url of urls) {
  const result = await fetch(origin + url, {method:'HEAD'});
  if (!result.ok) report.broken.push(url);
  else if (/未渲染区域|UNRENDERED|you@example\.com/.test(fs.readFileSync(resolveOutputFile(root,url),'utf8')))
    report.placeholders.push(url);
}
function observe() {
  window.vitals = {cls:0, lcp:null};
  new PerformanceObserver(list => {
    for (const entry of list.getEntries()) {
      window.vitals.lcp = entry.startTime;
      window.vitals.element = entry.element?.tagName + '.' + entry.element?.className;
    }
  }).observe({type:'largest-contentful-paint', buffered:true});
  new PerformanceObserver(list => {
    for (const entry of list.getEntries()) if (!entry.hadRecentInput) window.vitals.cls += entry.value;
  }).observe({type:'layout-shift', buffered:true});
}
function inspect() {
  const all = s => Array.from(document.querySelectorAll(s));
  const visible = el => el.getClientRects().length && el.checkVisibility({opacityProperty:true,visibilityProperty:true});
  const style = el => getComputedStyle(el);
  const color = str => str.match(/[\d.]+/g).map(Number);
  const mix = ([r,g,b,a=1], bg, opacity=1) => [r,g,b].map((v,i) => bg[i]+(v-bg[i])*a*opacity);
  const lum = rgb => rgb.map(v=>v/255).reduce((sum,c,i)=>sum+[.2126,.7152,.0722][i]*(c<=.04045?c/12.92:((c+.055)/1.055)**2.4),0);
  function measure(el) {
    if (!el) return null;
    const chain = [];
    for(let n=el;n;n=n.parentElement) chain.unshift(style(n));
    let bg = [255,255,255], opacity=1;
    for(const s of chain) { bg=mix(color(s.backgroundColor),bg); opacity *= Number(s.opacity); }
    const s = style(el), fg = mix(color(s.color),bg,opacity);
    const l = [lum(bg)+.05,lum(fg)+.05];
    return {color:s.color,bg,opacity,contrast:+(Math.max(...l)/Math.min(...l)).toFixed(3),
      font:s.fontFamily,size:s.fontSize,line:s.lineHeight,tracking:s.letterSpacing,width:el.getBoundingClientRect().width};
  }
  const cue = all('.hero-scroll-cue').find(visible)?.getBoundingClientRect();
  const blocks = all('.hp-hero h1,.hp-hero p,.hp-hero a,.hp-hero button:not(.hero-scroll-cue),.hp-reading,.hp-section-head,.hp-post-card,.page-wayfinder,.hp-rail,.study-window,.hp-start').filter(visible);
  const gaps = cue && blocks.map(el=>{
    const b = el.getBoundingClientRect();
    const x = Math.max(b.left,cue.left)-Math.min(b.right,cue.right), y = Math.max(b.top,cue.top)-Math.min(b.bottom,cue.bottom);
    return {target:el.className, gap:Math.max(x,y), overlap:Math.min(0,x)*Math.min(0,y)};
  }).sort((a,b)=>a.gap-b.gap);
  const controls = all('a[href],button,input,summary').filter(el => {
    const r = el.getBoundingClientRect();
    return visible(el) && r.width>1 && r.height>1 && r.bottom>0 && r.top<innerHeight &&
      r.left<innerWidth && r.right>0 && style(el).pointerEvents !== 'none' && !el.closest('[inert],[aria-hidden=true]');
  });
  const collisions = [];
  for (const [i,a] of controls.entries()) for(const b of controls.slice(i+1)) {
    if (a.contains(b)||b.contains(a)) continue;
    const x=a.getBoundingClientRect(), y=b.getBoundingClientRect();
    const w=Math.min(x.right,y.right,innerWidth)-Math.max(x.left,y.left,0);
    const h=Math.min(x.bottom,y.bottom,innerHeight)-Math.max(x.top,y.top,0);
    if(w>1&&h>1) collisions.push([a.className,b.className,Math.round(w*h)]);
  }
  const posts = all('#hp-root a[href]').map(a=>a.pathname).filter(p=>p.includes('/posts/'));
  const css = Array.from(document.styleSheets).flatMap(s=>{try{return Array.from(s.cssRules,r=>r.cssText)}catch{return []}}).join('\n');
  const resources = [...performance.getEntriesByType('navigation'), ...performance.getEntriesByType('resource')]
    .map(r=>[new URL(r.name).pathname,r.transferSize]).sort((a,b)=>b[1]-a[1]);
  return {title:document.title, lang:document.documentElement.lang,dark:document.body.classList.contains('dark'),
    content:document.body.innerText.trim().length, ...window.vitals, fcp:performance.getEntriesByName('first-contentful-paint')[0]?.startTime,
    bytes:resources.reduce((n,r)=>n+r[1],0),resources,height:document.documentElement.scrollHeight,
    overflow:document.documentElement.scrollWidth-innerWidth, cue:gaps?.[0], collisions,
    activityCount:document.querySelector('.hp-travel-stat-num')?.textContent,
    count:document.querySelector('.hp-rail-tab-count,#posts-result-count')?.textContent,
    duplicates:[...new Set(posts.filter((p,i)=>posts.indexOf(p)!==i))],
    prose:measure(all('.post-content > p').find(visible)),
    toc:measure(all('.editorial-tools-panel .toc-item a:not(.toc-active)').find(visible)),
    reduce:(css.match(/prefers-reduced-motion:\s*reduce/g)||[]).length,
    transitions:(css.match(/\btransition:/g)||[]).length, animations:(css.match(/\banimation:/g)||[]).length,
    looping:document.getAnimations().filter(a=>a.playState==='running'&&a.effect.getTiming().iterations===Infinity).map(a=>a.animationName||'WAAPI')};
}
const launch = (args=[]) => chromium.launch({executablePath:process.env.AUDIT_CHROME,args});
async function run(browser, route, width, height, theme, mode='normal') {
  if (process.argv.includes('--home-only') && !['/','/zh/'].includes(route)) return;
  const page = await browser.newPage({viewport:{width,height},colorScheme:theme, reducedMotion:mode==='reduce'?'reduce':'no-preference',serviceWorkers:'block'});
  const errors=[], external=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{if(m.type()==='error') errors.push(m.text()+' '+m.location().url)});
  await page.route('**/*',r=>{
    const url = new URL(r.request().url());
    if(url.origin===origin) return r.continue();
    external.push(url.hostname);
    return r.abort();
  });
  await page.addInitScript(t=>localStorage.setItem('pref-theme',t),theme);
  await page.addInitScript(observe);
  if(mode==='4g'){
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Network.enable');
    await cdp.send('Network.emulateNetworkConditions',{offline:false,latency:80,downloadThroughput:1000000,uploadThroughput:375000,connectionType:'cellular4g'});
  }
  const response = await page.goto(origin+route,{waitUntil:'domcontentloaded'});
  await page.waitForLoadState('load',{timeout:5000}).catch(()=>{});
  await page.waitForTimeout(mode==='4g'?1200:650);
  const data = await page.evaluate(inspect);
  const file = [route.slice(1,-1).replaceAll('/','-')||'en',width,theme,mode].join('-')+'.png';
  if(!paired && mode!=='4g') await page.screenshot({path:path.join(dir,shots,file),timeout:30000});
  report.pages.push({route,width,heightPx:height,theme,mode,file:paired||mode==='4g'?null:file,
    ...(paired ? {trial:trial+1, build:serving===root?'candidate':'control'} : {}),
    status:response.status(),errors,external,...data});
  fs.writeFileSync(reportFile,JSON.stringify(report,null,2)+'\n');
  await page.close();
  if(report.pages.length%10===0) console.log(report.pages.length,file);
}
let browser = await launch(['--use-angle=metal']);
try {
  if (paired) {
    // Recreate every failed timing comparison plus any shifted page. Alternate
    // order across trials, keeping viewport, network and cache policies identical.
    // Derive the cohort from this matrix, even when a previous check file
    // is present in the evidence directory.
    const source = JSON.parse(fs.readFileSync(path.join(dir,stage+'.json')));
    const reference = JSON.parse(fs.readFileSync(path.join(dir,'baseline.json')));
    const id = p=>[p.route,p.width,p.heightPx,p.theme,p.mode].join(' ');
    // Pair the same logical room while measuring each build at its own URL.
    const originals = new Map(reference.pages.map(p=>[
      id({...p,route:report.roomRedirects?.[p.route] ?? p.route}),p
    ]));
    if (originals.size!==124 || source.pages.length!==124 ||
        new Set(source.pages.map(id)).size!==124 || source.pages.some(p=>!originals.has(id(p))))
      throw new Error('Expected two complete, matching matrices');
    const rows = source.pages.filter(p=>['normal','4g'].includes(p.mode) &&
      (!(p.lcp>0 && p.lcp<=1500 && p.lcp<=originals.get(id(p)).lcp) || !(p.cls<=.02)));
    if(!rows.length) throw new Error('No failed timing comparisons');
    if(source.sha!==report.sha || source.candidateBuild?.digest!==report.candidateBuild.digest)
      throw new Error('Paired trials must match the original matrix build');
    for (trial=0;trial<7;trial++) {
      for (const p of rows) {
        for (serving of trial%2===0 ? [control,root] : [root,control]) {
          const route = serving===control ? originals.get(id(p)).route : p.route;
          await run(browser,route,p.width,p.heightPx,p.theme,p.mode);
        }
      }
    }
  } else {
    for (const [w,h] of [[1440,900],[390,844],[1920,1080]]) for(const theme of ['light','dark'])
      for(const route of routes) await run(browser,route,w,h,theme);
    for(const prefix of ['/','/zh/']) {
      await run(browser,prefix,1366,680,'light');
      for(const slug of ['',...articles]) await run(browser,prefix+slug,390,844,'light','4g');
    }
    for(const route of routes) await run(browser,route,1440,900,'light','reduce');
    await browser.close();
    browser = await launch(['--disable-webgl']);
    for(const route of routes.filter(r=>/^\/(zh\/)?((space|projects)\/)?$/.test(r))) await run(browser,route,1440,900,'light','no-gl');
  }
} finally {
  fs.writeFileSync(reportFile,JSON.stringify(report,null,2)+'\n');
  await browser.close();
  server.close();
}
