// Import a downloaded excerpt into the local checkout. No network or Git writes.
import {createHash} from 'node:crypto';
import {existsSync, readFileSync, writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {parseDocument} from 'yaml';

function requireValue(ok, message) {
  if (!ok) throw new Error(message);
}

function clean(entry) {
  const {lang,from,to,lead,place,image,alt} = entry;
  requireValue(['zh','en'].includes(lang), 'Expected zh or en.');
  function endpoint(sel) {
    requireValue(typeof sel?.path === 'string' && /^\/?[^\s.\\]+(?:\.[^\s.\\]+)*$/u.test(sel.path)
      && !sel.path.includes('//'), 'Expected a Hugo post path.');
    requireValue(typeof sel.quote === 'string' && sel.quote.trim(), 'Expected an exact quotation.');
    return {path:sel.path, quote:sel.quote.trim()};
  }
  const data = {lang, ...(from && {from:endpoint(from)}), to:endpoint(to)};
  requireValue(data.from?.path.replace(/^\//,'') !== data.to.path.replace(/^\//,''), 'Select two distinct articles.');
  for (const [name, value] of Object.entries({lead,place})) {
    if (value) {
      requireValue(typeof value === 'string', 'Expected text for ' + name);
      data[name] = value.trim();
    }
  }
  if (image) {
    requireValue(typeof image === 'string' && image.startsWith('/images/') && !image.includes('..') &&
      existsSync('static'+image) && typeof alt === 'string' && alt.trim(), 'Expected a local article image and alt text.');
    Object.assign(data, {image, alt:alt.trim()});
  }
  return data;
}

function feature(file) {
  requireValue(file, 'Usage: node scripts/feature-reading.mjs path/to/download.json');
  const data = clean(JSON.parse(readFileSync(file,'utf8')));
  const source = 'data/homepage.yml';
  const previous = readFileSync(source,'utf8');
  const doc = parseDocument(previous);
  const slot = doc.getIn(['reading',data.lang],true);
  requireValue(!doc.errors.length && typeof slot?.value === 'string' && slot.range, 'Missing homepage reading slot.');
  const json = JSON.stringify(data,null,2) + '\n';
  const key = data.lang + '-' + createHash('sha256').update(json).digest('hex').slice(0,16);
  const target = join('data/readings',key + '.json');
  if (existsSync(target)) {
    requireValue(readFileSync(target,'utf8') === json, 'Existing reading differs. No files changed.');
  } else {
    writeFileSync(target,json,{flag:'wx'});
  }
  // Change only the scalar to preserve the author's comments and formatting.
  const [start,end] = slot.range;
  if (slot.value !== key) writeFileSync(source,previous.slice(0,start) + key + previous.slice(end));
  console.log('Selected ' + target + ' locally. Preview and verify both passages before publishing.');
}

try { feature(process.argv[2]); }
catch (err) { console.error(err.message); process.exitCode = 1; }
