// Keep absolute targets separate from regressions against the measured build.
// Every run reports all targets, including those not yet addressed by a phase.
import fs from 'node:fs';
import path from 'node:path';
const stage = process.argv[2] || 'after';
const root = process.env.AUDIT_DIR || 'audit';
const read = name => JSON.parse(fs.readFileSync(path.join(root,name+'.json')));
const base = read('baseline'), result = read(stage);
const key = p => [p.route,p.width,p.heightPx,p.theme,p.mode].join(' ');
const currentRoute = route => result.roomRedirects?.[route] ?? route;
const before = new Map(base.pages.map(p=>[key({...p,route:currentRoute(p.route)}),p]));
const rows = new Map(result.pages.map(p=>[key(p),p]));
const failures = {};
function check(name, pass, sample) {
  if (!pass) (failures[name] ||= []).push(sample);
}
check('complete',before.size===124 && rows.size===124 && result.pages.length===124,rows.size);
check('sitemap',result.urls.length>=448 && base.urls.every(u=>result.urls.includes(currentRoute(u))) && !result.broken.length,result.broken);
check('placeholders',!result.placeholders.length,result.placeholders);
for (const [id,b] of before) {
  const p = rows.get(id);
  check('missing',Boolean(p),id);
  if (!p) continue;
  check('render',p.status===200 && p.title && p.content && p.dark===(p.theme==='dark') && p.lang.startsWith(p.route.startsWith('/zh/')?'zh':'en'),id);
  check('screenshot',p.mode==='4g'||(p.file && fs.existsSync(path.join(root,stage,p.file))),id);
  check('console',!p.errors.length,id);
  check('geometry',!p.overflow && !p.collisions.length && (!p.cue || p.cue.gap>=24),id);
  if(p.mode==='reduce') check('motion',!p.looping.length,id);
  if (p.mode==='normal'||p.mode==='4g') {
    check('CLS',p.cls<=.02,[id,p.cls]);
    check('LCP',p.lcp>0 && p.lcp<=1500,[id,p.lcp]);
    check('LCP vs baseline',p.lcp>0 && p.lcp<=b.lcp,[id,b.lcp,p.lcp]);
  }
  if (b.prose) {
    check('prose',p.prose?.contrast>=14 && p.prose.contrast>=b.prose.contrast &&
      ['font','size','line','tracking','width','color'].every(k=>p.prose[k]===b.prose[k]),id);
    check('article transfer',p.bytes>0 && p.bytes<=650000,[id,p.bytes]);
  }
  if (b.toc) check('toc',p.toc?.contrast>=4.5,id);
  if (p.route==='/' || p.route==='/zh/') {
    const library = result.pages.find(r=>r.route===p.route+'articles/'&&r.mode==='normal'&&r.theme===p.theme);
    check('counts',p.count && p.count===p.activityCount && p.count===library?.count,id);
    check('duplicate',!p.duplicates.length,[id,p.duplicates]);
    check('height',p.height<=b.height,[id,p.height,b.height]);
    check('home transfer',p.bytes>0 && p.bytes<=380000,[id,p.bytes]);
    check('no Three',!p.resources.some(([url])=>/three\.module|bear-orb|hero-field/.test(url)),id);
    check('reduced rules',p.reduce>=47,id);
  }
}
fs.writeFileSync(path.join(root,stage+'-checks.json'),JSON.stringify(failures,null,2)+'\n');
console.log(stage,rows.size,'samples,',result.urls.length,'routes,',result.buildKiB-base.buildKiB,'KiB change');
for(const [name,items] of Object.entries(failures)) console.log(name,items.length,JSON.stringify(items[0]).slice(0,160));
if(Object.keys(failures).length) process.exitCode=1;
