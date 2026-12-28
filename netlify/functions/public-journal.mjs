import { getStore } from '@netlify/blobs';
import { createPublicKey, verify } from 'node:crypto';
import { configured, journalFor } from '../lib/tormie-public.mjs';
import author from './journal-author.json' with { type: 'json' };

const key = createPublicKey({key:author, format:'jwk'});
const store = () => getStore({name:'public-journal',consistency:'strong'});
const headers = {'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'};
const reply = (status, data = {}) => Response.json(data, {status,headers});
const validID = id => typeof id === 'string' && /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(id);
const validText = text => typeof text === 'string' && text.trim() && [...text].length<=2000;

// The only write capability is held by the author's local publisher.
// Only the reviewed plain text crosses the boundary. No Tormie access here.
export function journalHandler(open = store, publicKey = key) {
  return async request => {
    try {
      const language = new URL(request.url).searchParams.get('lang') ?? 'zh';
      const journal = journalFor(language, process.env);
      if (!journal) return reply(400);
      const {entry} = journal;
      let change;
      if (request.method === 'POST') {
        if (new URL(request.url).origin !== 'https://cubxxw.com') return reply(403);
        const signature = request.headers.get('X-Journal-Signature') || '';
        if (!/^[A-Za-z0-9_-]{86}$/.test(signature)) return reply(403);
        const body = await request.text();
        if (body.length > 640000 || !verify(null, Buffer.from(body), publicKey, Buffer.from(signature,'base64url'))) return reply(403);
        change = JSON.parse(body);
        if ((change.language ?? 'zh') !== language || change.site !== 'cubxxw.com' || !Number.isSafeInteger(change.time) ||
            Math.abs(Date.now()-change.time)>60000) return reply(400);
        if (change.action==='sync') {
          const batch=change.notes;
          if (!Array.isArray(batch) || batch.length>50 ||
              batch.some(note=>!validID(note?.id) || !validText(note.text)) ||
              new Set(batch.map(note=>note.id)).size!==batch.length) return reply(400);
        } else if (!validID(change.id) || !['publish','replace','withdraw'].includes(change.action) ||
                   (change.action!=='withdraw' && !validText(change.text))) return reply(400);
      } else if (request.method !== 'GET') return reply(405);

      const blobs = open();
      const current = await blobs.getWithMetadata(entry, {type:'json'});
      const feed = current?.data ?? {revision:0,notes:[]};
      if (!change) return reply(200,{language,revision:feed.revision,notes:feed.notes,tormie:configured(journal.env)});
      if (change.revision !== feed.revision || (current && !current.etag)) return reply(409);
      const published = new Date().toISOString();
      // Withdrawals survive publisher restarts. Only the signed publisher
      // learns which of its own incoming identifiers have been suppressed.
      const withdrawn = new Set(feed.withdrawn || []);
      const ignored = [];
      let notes;
      if (change.action==='sync') {
        const manual = feed.notes.filter(note=>!note.synced);
        const incoming = change.notes.filter(({id})=>{
          if (!withdrawn.has(id)) return true;
          ignored.push(id);
          return false;
        }).map(({id,text})=>{
          const old = feed.notes.find(note=>note.id===id && note.synced);
          return {id,text,published:old?.text===text ? old.published : published,synced:true};
        });
        notes=[...manual,...incoming].sort((a,b)=>b.published.localeCompare(a.published));
        if (notes.length>50 || new Set(notes.map(note=>note.id)).size!==notes.length) return reply(409);
      } else {
        const existing = feed.notes.find(note => note.id === change.id);
        if (withdrawn.has(change.id) || Boolean(existing) === (change.action === 'publish')) return reply(409);
        if (existing?.synced) {
          if (change.action!=='withdraw') return reply(409);
          withdrawn.add(change.id);
        }
        notes = feed.notes.filter(note => note.id !== change.id);
        if (change.action !== 'withdraw') {
          if (notes.length >= 50) return reply(409);
          notes.unshift({id:change.id,published,text:change.text});
        }
      }
      if (change.action==='sync' && JSON.stringify(notes)===JSON.stringify(feed.notes))
        return reply(200,{revision:feed.revision,ignored});
      const revision = feed.revision + 1;
      const result = await blobs.setJSON(entry,{revision,notes,withdrawn:[...withdrawn]},current?{onlyIfMatch:current.etag}:{onlyIfNew:true});
      return result.modified ? reply(200,{revision,ignored}) : reply(409);
    } catch {
      return reply(503);
    }
  };
}

export default journalHandler();
