// Owner-only publication. The web build never runs this module.
import { execFileSync } from 'node:child_process';
import { readFileSync, lstatSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as wait } from 'node:timers/promises';
import { createHash, randomUUID, sign } from 'node:crypto';
import { createInterface } from 'node:readline/promises';
import { pathToFileURL } from 'node:url';

const language = process.env.TORMIE_JOURNAL_LANGUAGE ?? 'zh';
if (!['zh','en'].includes(language)) throw Error('Invalid journal language.');
// Selecting en must never reuse the Chinese publisher’s account or allowlist.
export function publisherFor(locale,env) {
  if (locale==='zh') return {email:env.TORMIE_EXPECTED_EMAIL,id:env.TORMIE_EXPECTED_USER_ID,selection:env.TORMIE_JOURNAL_SELECTION};
  const email=env.TORMIE_EN_EXPECTED_EMAIL, id=env.TORMIE_EN_EXPECTED_USER_ID;
  if (locale!=='en' || !email || !id || email.toLowerCase()===env.TORMIE_EXPECTED_EMAIL?.toLowerCase() || id===env.TORMIE_EXPECTED_USER_ID) return {};
  return {email,id,selection:env.TORMIE_EN_JOURNAL_SELECTION};
}
const publisher=publisherFor(language,process.env);
const endpoint = 'https://cubxxw.com/.netlify/functions/public-journal?lang='+language;
const keyPath = join(homedir(),'.config','cubxxw-blog','journal-author.pem');
const refuse = message => { throw new Error(message); };
const terminalControl = /[\u0000-\u0008\u000b-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/u;
function tormie(args,input) {
  try {
    return JSON.parse(execFileSync('tormie',args,{
      input:input ? JSON.stringify(input) : '',encoding:'utf8',timeout:20000,
      stdio:['pipe','pipe','ignore'],
    }));
  } catch { refuse('Tormie did not confirm this request. Check the pinned account and read grant.'); }
}

export function checkIdentity(status,expected,expectedID) {
  const email = status?.account?.email?.toLowerCase();
  if (!expected || !expectedID || !status?.authenticated || status.account?.id !== expectedID ||
      email !== expected.toLowerCase() ||
      status.origin !== 'https://api.tormie.com' ||
      !Array.isArray(status.effective_scopes) || status.effective_scopes.length!==1 ||
      !['records:read','knowledge:read'].includes(status.effective_scopes[0])) {
    refuse('Select your own Tormie cloud account and verify the pinned identity and read grant for the selected language.');
  }
  return status.account.id;
}

export function original(card,source) {
  const text = card?.text;
  if (!source.record_id || !Number.isSafeInteger(source.version) || source.coordinate !== 'original_text' || !source.source_hash ||
      !['coordinate','source_hash','record_id','version'].every(k=>card?.ref?.[k]===source[k]) ||
      card.coordinate !== 'original_text' || typeof text !== 'string' || !text.trim() ||
      card.next_offset !== null || card.text_truncated !== false || card.range_codepoints?.[0] !== 0 ||
      [...text].length !== card.total_codepoints || [...text].length>2000 || terminalControl.test(text)) {
    refuse('Only complete original text of 1–2,000 characters can be shared. Create a separate excerpt in Tormie for a longer note.');
  }
  return text;
}

async function selectText(terminal) {
  const user = checkIdentity(tormie(['agent','status']),publisher.email,publisher.id);
  const pin = ['--expected-user-id',user];
  const candidates = tormie(['search','--tag','cubxxw-public','--limit','20',...pin]);
  const rows = candidates.items?.filter(c=>c.ref?.coordinate==='original_text') || [];
  if (!rows.length) refuse('No original text found. Add the tag cubxxw-public to a note in Tormie first.');
  rows.forEach((row,i)=>console.log(i+1,JSON.stringify(row.preview?.slice(0,64)).replace(/\p{Cf}/gu,'')));
  const index = Number(await terminal.question('Choose one note number, or press Enter to cancel › '))-1;
  const source = rows[index]?.ref;
  if (!source) refuse('Cancelled.');
  const card = tormie(['read','--input-stdin',...pin],{...source,offset:0,length:2001});
  return original(card,source);
}

async function readFeed() {
  const res = await fetch(endpoint,{redirect:'error',signal:AbortSignal.timeout(12000),cache:'no-store'});
  if (!res.ok) refuse('Public feed unavailable. Nothing has been confirmed.');
  const feed = await res.json();
  if (feed.language !== language) refuse('Journal language not confirmed.');
  return feed;
}

function privateFile(path) {
  const stat = lstatSync(path);
  if (!stat.isFile() || stat.uid!==process.getuid() || (stat.mode & 0o077)) refuse('Check local author file permissions.');
  return readFileSync(path);
}

function selections(path) {
  if (!path) return [];
  const rows=JSON.parse(privateFile(path));
  if (!Array.isArray(rows) || rows.length>5 || rows.some(row=>
    !/^\d{4}-\d{2}-\d{2}$/.test(row?.date) || !Array.isArray(row.ids) || !row.ids.length ||
    row.ids.some(id=>typeof id!=='string'||!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(id)))) {
    refuse('Invalid journal selection file.');
  }
  return rows;
}

async function apply(feed, payload) {
  const body = JSON.stringify({site:'cubxxw.com',language,revision:feed.revision,time:Date.now(),...payload});
  const signature = sign(null,Buffer.from(body),privateFile(keyPath)).toString('base64url');
  const result = await fetch(endpoint,{method:'POST',headers:{'Content-Type':'application/json','X-Journal-Signature':signature},
    redirect:'error',body,signal:AbortSignal.timeout(12000)});
  if(!result.ok) refuse('Change not confirmed. Read the public list again before retrying.');
  const receipt=await result.json();
  return {...await readFeed(),ignored:receipt.ignored||[]};
}

// Stable, site-specific public identifiers. Source IDs and revision hashes
// stay on the publisher, including when an entry is edited in place.
export function publicID(user,id) {
  const hex=createHash('sha256').update(JSON.stringify(['cubxxw.com',user,id])).digest('hex');
  return [hex.slice(0,8),hex.slice(8,12),hex.slice(12,16),hex.slice(16,20),hex.slice(20,32)].join('-');
}

function* sources(read,pin,filter) {
  const args=[...filter,'--sort','captured_desc','--limit','20',...pin];
  let cursor;
  for (let i=0; i<3; i++) {
    const page=read(cursor?[...args,'--cursor',cursor]:args);
    if (!Array.isArray(page.items) || !(page.next_cursor===null || typeof page.next_cursor==='string')) refuse('Incomplete source page.');
    for (const {ref} of page.items) {
      if (!ref?.record_id || !ref.source_hash) refuse('Incomplete source identity.');
      if (ref.coordinate!=='original_text') continue;
      yield ref;
    }
    cursor=page.next_cursor;
    if (!cursor) break;
  }
}

// A reviewed selection is tied to the site ID and capture day, never to a
// search term. Only a matching source can bypass the exact public tag.
export function snapshot({user,all,limit,read=tormie,cache=new Map(),withdrawn=new Set(),selected=[]}) {
  const pin=['--expected-user-id',user];
  const notes=[], live=new Set(), seen=new Set(withdrawn);
  const groups=all ? [{filter:['search']}] : [
    {filter:['search','--tag','cubxxw-public'],requireTag:true},
    ...selected.map(({date,ids})=>({filter:['on-date','--date',date,'--timezone','Asia/Shanghai'],ids:new Set(ids)})),
  ];
  for (const {filter,requireTag,ids} of groups) {
    if (notes.length>=limit) break;
    for (const ref of sources(read,pin,filter)) {
      const id=publicID(user,ref.record_id);
      if (seen.has(id) || (ids && !ids.has(id))) continue;
      const version=JSON.stringify([id,ref.version,ref.source_hash,!!requireTag]);
      live.add(version);
      if (!cache.has(version)) {
        const card=read(['read','--input-stdin',...pin],{...ref,offset:0,length:2001});
        // A tag search includes descendants. Recheck the exact tag at read time.
        if (requireTag && !card.metadata?.tags?.includes('cubxxw-public')) continue;
        if (card.total_codepoints>2000 || !card.text?.trim() || terminalControl.test(card.text)) continue;
        cache.set(version,original(card,ref));
      }
      seen.add(id);
      notes.push({id,text:cache.get(version)});
      if (notes.length>=limit) break;
    }
  }
  for (const key of cache.keys()) if (!live.has(key)) cache.delete(key);
  return notes;
}

export function matches(feed,notes) {
  const synced=feed.notes.filter(note=>note.synced);
  return synced.length===notes.length && notes.every(n=>synced.some(s=>s.id===n.id && s.text===n.text));
}
export async function synchronize(action,all,{read=tormie,delay=wait,expected=publisher.email,expectedID=publisher.id,selectionPath=publisher.selection}={}) {
  if (!expected || !expectedID) refuse('Set the expected email and user ID for the selected language.');
  const cache=new Map(),withdrawn=new Set();
  do {
    let status;
    try { status=read(['agent','status']); }
    catch (error) {
      if (action==='sync') throw error;
      console.error('Identity check unavailable. No changes sent. Retrying next minute.');
      await delay(60000);
      continue;
    }
    // A confirmed identity mismatch or revoked scope is a hard stop.
    const user=checkIdentity(status,expected,expectedID);
    try {
      const feed=await readFeed();
      const limit=50-feed.notes.filter(note=>!note.synced).length;
      const notes=snapshot({user,all,cache,limit,read,withdrawn,selected:selections(selectionPath)});
      if (!matches(feed,notes)) {
        const latest=await apply(feed,{action:'sync',notes});
        for (const id of latest.ignored) withdrawn.add(id);
        const visible=notes.filter(n=>!withdrawn.has(n.id));
        if (!matches(latest,visible)) refuse('Readback did not confirm the sync.');
        console.log('Synced',visible.length,'public notes.');
      } else if (action==='sync') console.log('Up to date.',notes.length,'synced notes.');
    } catch(error) {
      if (action==='sync') throw error;
      console.error('Sync unconfirmed. Rechecking the public version next minute.');
    }
    if (action==='watch') await delay(60000);
  } while(action==='watch');
}

async function main() {
  const [action,id,extra] = process.argv.slice(2);
  if (action==='sync'||action==='watch') {
    if (extra || (id && id!=='--all')) refuse('Use sync or watch with an optional --all.');
    return synchronize(action,id==='--all');
  }
  if (!['list','publish','replace','withdraw'].includes(action)) refuse('Use journal -- list, publish, replace PUBLIC_ID, withdraw PUBLIC_ID, sync or watch.');
  const feed = await readFeed();
  if (action==='list') {
    for(const note of feed.notes) console.log(note.id,note.published,JSON.stringify(note.text.slice(0,60)));
    console.log(feed.notes.length,'public notes');
    return;
  }
  if (!process.stdin.isTTY || !process.stdout.isTTY) refuse('A private interactive terminal is required.');
  const previous = feed.notes.find(n=>n.id===id);
  if (action==='publish' ? id || feed.notes.length>=50 : !previous) refuse('Check the public note ID and the 50-note capacity.');
  if (previous?.synced && action!=='withdraw') refuse('Edit the source in Tormie, then run the same sync.');
  const terminal = createInterface({input:process.stdin,output:process.stdout});
  try {
    const text = action==='withdraw' ? undefined : await selectText(terminal);
    if(previous?.synced) console.log('This source will stay off the automatic feed, even after edits.');
    if(previous) console.log('Current public version\n',JSON.stringify(previous.text));
    if(text) console.log('\nPublic on cubxxw.com ('+language+'), as written\n\n'+text+'\n');
    const word = action.toUpperCase();
    if (await terminal.question('Type '+word+' to confirm this exact change › ') !== word) refuse('Cancelled.');
    const change = {action,id:id||randomUUID(),text};
    const latest = await apply(feed,change);
    const item = latest.notes.find(n=>n.id===change.id);
    if (latest.revision<=feed.revision || (action==='withdraw' ? item : item?.text!==text)) refuse('Readback did not confirm the change.');
    console.log('Verified',action,change.id,'https://cubxxw.com/'+(language==='zh'?'zh/':'')+'projects/#thoughts');
  } finally { terminal.close(); }
}
if (process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href) {
  main().catch(error=>{
    console.error(error.code || error.name==='TypeError' ? 'Not confirmed. Check the local setup and public list before retrying.' : error.message);
    process.exitCode=1;
  });
}
