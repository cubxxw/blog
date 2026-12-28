import { getStore } from '@netlify/blobs';
import { askTormie, configured, journalFor } from '../lib/tormie-public.mjs';

const reply = (status,data={}) => Response.json(data,{status,headers:{'Cache-Control':'private, no-store'}});
export const config = {rateLimit:{windowLimit:4,windowSize:60,aggregateBy:['ip']}};

// A global upper bound in addition to per-IP throttling. Never log the prompt.
async function reserve(store) {
  const day = new Date().toISOString().slice(0,10);
  const current = await store.getWithMetadata('daily-questions',{type:'json'});
  const count = current?.data?.day===day ? current.data.count : 0;
  if (count>=100 || (current && !current.etag)) return false;
  const result = await store.setJSON('daily-questions',{day,count:count+1},
    current?{onlyIfMatch:current.etag}:{onlyIfNew:true});
  return result.modified;
}
export function askHandler(env=process.env, open=()=>getStore({name:'public-journal',consistency:'strong'}), ask=askTormie) {
  return async request => {
    if (request.method!=='POST') return reply(405);
    if (new URL(request.url).origin!=='https://cubxxw.com' || request.headers.get('origin')!=='https://cubxxw.com') return reply(403);
    if (request.headers.get('content-type')?.split(';')[0]!=='application/json') return reply(415);
    try {
      const body = await request.text();
      if (body.length>4096) return reply(400);
      const {id,revision,question,language} = JSON.parse(body);
      const journal = journalFor(language, env);
      if (!journal) return reply(400);
      if (!configured(journal.env)) return reply(503);
      if (typeof question!=='string' || !question.trim() || question.length>500) return reply(400);
      const store = open();
      const feed = await store.get(journal.entry,{type:'json'});
      const note = feed?.notes.find(item=>item.id===id);
      if (!note || feed.revision!==revision) return reply(409);
      if (!await reserve(store)) return reply(429);
      const answer=await ask({env:journal.env,note,question,language,signal:AbortSignal.timeout(22000)});
      if ((await store.get(journal.entry,{type:'json'}))?.revision!==revision) return reply(409);
      return reply(200,{answer});
    } catch { return reply(503); }
  };
}
export default askHandler();
