import test from 'node:test';
import assert from 'node:assert/strict';
import {generateKeyPairSync,randomUUID,sign} from 'node:crypto';
import {journalHandler} from '../netlify/functions/public-journal.mjs';
import {askHandler} from '../netlify/functions/ask-journal.mjs';
import {askTormie} from '../netlify/lib/tormie-public.mjs';
import context from '../netlify/lib/journal-context.js';
import {checkIdentity,publisherFor,matches,original,snapshot,synchronize} from './tormie-journal.mjs';

const site='https://cubxxw.com';
const user=randomUUID(), id=randomUUID();
const grant={account:{id:user,email:'writer@example.invalid'},authenticated:true,origin:'https://api.tormie.com',effective_scopes:['records:read']};
const ref={coordinate:'original_text',version:3,record_id:randomUUID(),source_hash:'private-source-hash'};
const note={id,published:new Date().toISOString(),text:'桑树 🌿'};
const card={ref,coordinate:ref.coordinate,text:note.text,metadata:{tags:['cubxxw-public']},total_codepoints:4,range_codepoints:[0,4],text_truncated:false,next_offset:null};
const env={TORMIE_PUBLIC_USER_ID:user,TORMIE_PUBLIC_CHAT_TOKEN:'synthetic'};
function fixture() {
  const entries=new Map();
  const store={
    get:async key=>entries.get(key)?.data,
    getWithMetadata:async key=>entries.get(key)||null,
    setJSON:async(key,data,options)=>{
      const old=entries.get(key);
      if (old ? old.etag!==options.onlyIfMatch : !options.onlyIfNew) return {modified:false};
      entries.set(key,{data,etag:randomUUID()});
      return {modified:true};
    },
  };
  const {publicKey,privateKey}=generateKeyPairSync('ed25519');
  const handler=journalHandler(()=>store,publicKey);
  const request=(change,origin=site)=>{
    const body=JSON.stringify({site:'cubxxw.com',time:Date.now(),id,...change});
    return handler(new Request(origin,{method:'POST',body,headers:{'X-Journal-Signature':sign(null,Buffer.from(body),privateKey).toString('base64url')}}));
  };
  const read=async()=> (await handler(new Request(site))).json();
  return {store,request,handler,read};
}

test('only the pinned cloud writer and complete original qualify',()=>{
  assert.equal(checkIdentity(grant,grant.account.email,user),user);
  for (const data of [{account:{id:randomUUID(),email:grant.account.email}},{origin:'http://localhost'},{authenticated:false},{effective_scopes:['messages:read']},{effective_scopes:['records:read','records:write']}])
    assert.throws(()=>checkIdentity({...grant,...data},grant.account.email,user));
  assert.throws(()=>checkIdentity(grant,'wrong@example.invalid',user));
  assert.throws(()=>checkIdentity(grant,grant.account.email));
  assert.equal(original(card,ref),note.text);
  for (const data of [{text_truncated:true},{ref:{...ref,version:4}},{coordinate:'derived_transcript'},{total_codepoints:3}])
    assert.throws(()=>original({...card,...data},ref));
});
test('exact tags, updates, deletions and opaque stable public IDs',()=>{
  let source=card,reads=0;
  const cache=new Map();
  const read=(args,request)=>{
    assert.ok(args.includes(user));
    if (args[0]==='search') return {items:source?[{ref:source.ref}]:[],next_cursor:null};
    reads++;
    assert.equal(request.source_hash,source.ref.source_hash);
    return source;
  };
  const run=(all=false)=>snapshot({user,read,limit:50,all,cache});
  assert.equal(run().length,1);
  const [published]=run();
  assert.equal(reads,1);
  assert.notEqual(published.id,ref.record_id);
  assert.deepEqual(Object.keys(published),['id','text']);
  source={...card,ref:{...ref,version:4},text:'New!'};
  assert.deepEqual(run(),[{id:published.id,text:'New!'}]);
  source={...card,ref:{...ref,version:5},metadata:{tags:['cubxxw-public/draft']}};
  assert.deepEqual(run(),[]);
  assert.equal(run(true).length,1);
  source=null;
  assert.deepEqual(run(true),[]);
});
test('reviewed originals follow edits and removals without including other notes on that day',()=>{
  let source=card, reads=0, tagged=false;
  const read=(args,request)=>{
    if(args[0]==='search') return {items:tagged?[{ref}]:[],next_cursor:null};
    if(args[0]==='on-date') {
      assert.ok(args.includes('2026-01-05') && args.includes('Asia/Shanghai'));
      const items=[{ref:{...ref,record_id:randomUUID()}}];
      if(source) items.push({ref:source.ref});
      return {items,next_cursor:null};
    }
    assert.equal(request.record_id,ref.record_id);
    reads++;
    return source;
  };
  tagged=true;
  const [entry]=snapshot({read,user,limit:5});
  const selected=[{date:'2026-01-05',ids:[entry.id]}];
  const run=(extra={})=>snapshot({read,user,selected,limit:5,...extra});
  assert.deepEqual(run(),[entry]);
  tagged=false;
  source={...card,metadata:{tags:[]},ref:{...ref,version:4},text:'New!'};
  assert.deepEqual(run(),[{id:entry.id,text:'New!'}]);
  assert.deepEqual(run({withdrawn:new Set([entry.id])}),[]);
  assert.deepEqual(run({user:randomUUID()}),[]);
  source=null;
  assert.deepEqual(run(),[]);
  assert.equal(reads,3);
  assert.throws(()=>run({read:()=>({items:null})}),/Incomplete/);
});
test('only signed fresh writes against the current revision can change the journal',async()=>{
  const {read,handler,request}=fixture();
  assert.deepEqual((await read()).notes,[]);
  assert.equal((await handler(new Request(site,{method:'POST',body:'{}'}))).status,403);
  const publish={action:'publish',text:'first',revision:0};
  assert.equal((await request(publish,'https://preview.invalid')).status,403);
  assert.equal((await request({...publish,time:1})).status,400);
  assert.equal((await request({...publish,text:'x'.repeat(2001)})).status,400);
  const race=await Promise.all([request(publish),request(publish)]);
  assert.deepEqual(race.map(r=>r.status).sort(),[200,409]);
  assert.equal((await request(publish)).status,409);
  assert.equal((await request({...publish,revision:1,action:'replace',text:'edited'})).status,200);
  assert.equal((await read()).notes[0].text,'edited');
  assert.equal((await request({revision:2,action:'withdraw'})).status,200);
  assert.deepEqual((await read()).notes,[]);
});
test('atomic snapshots discard metadata, preserve manual entries and remove unpublished text',async()=>{
  const {read,request}=fixture();
  await request({action:'publish',text:'manual',revision:0,id:randomUUID()});
  const synced={action:'sync',revision:1,notes:[{...note,...ref,other:'unpublished'}]};
  assert.equal((await request(synced)).status,200);
  const feed=await read();
  assert.ok(matches(feed,[note]));
  assert.doesNotMatch(JSON.stringify(feed),/unpublished|source_hash|record_id|coordinate/);
  assert.equal((await request({...synced,revision:2,notes:[note,note]})).status,400);
  assert.equal((await request({action:'sync',revision:2,notes:[]})).status,200);
  assert.deepEqual((await read()).notes.map(n=>n.text),['manual']);
});
test('Bear selects a requested note ahead of recent posts and only reads the public projection',async()=>{
  const feed={notes:[...Array.from({length:6},()=>({...note,id:randomUUID(),text:'reading'})),note]};
  const data=JSON.parse(context.selectNotes(feed,'#'+id.slice(0,8),'zh'));
  assert.equal(data.notes[0].text,note.text);
  assert.equal(data.notes.length,5);
  assert.equal(data.journal,site+'/zh/projects/#thoughts');
  assert.equal(await context.journalContext({rawUrl:site},'text','en',async()=>{throw Error();}),'');
  const block=await context.journalContext({rawUrl:'https://untrusted.invalid'},'桑树','en',async(url,init)=>{
    assert.equal(url,site+'/.netlify/functions/public-journal?lang=en');
    assert.equal(init.credentials,'omit');
    return Response.json({...feed,language:'en'});
  });
  assert.equal(JSON.parse(block).notes[0].text,note.text);
});
test('a chat-only identity uses a fresh Tormie topic and returns just the matched answer',async()=>{
  const topic=randomUUID(),message=randomUUID(),run=randomUUID();
  const replies=[
    {user:{id:user},token:{kind:'api',scopes:['messages:read','messages:write','agent:run']}},
    {conversation:{id:topic,kind:'topic'}},
    {conversation:{id:topic},run:{id:run}},
    {run:{id:run,conversation_id:topic,message_id:message,status:'complete'}},
    {conversation_id:topic,messages:[{id:randomUUID(),text:'other'},{id:message,role:'assistant',status:'complete',conversation_id:topic,text:'reply'}]},
  ];
  const input={env,note,question:'question',language:'zh'};
  for (const token of [{kind:'api',scopes:['records:read']},{kind:'session'}]) {
    await assert.rejects(askTormie({...input,send:async()=>Response.json({user:{id:user},token})}));
  }
  const token=replies[0].token;
  for(const session of [{user:{id:randomUUID()},token},{user:{id:user},token:{...token,scopes:[...token.scopes,'space:read']}}]) {
    let calls=0;
    await assert.rejects(askTormie({...input,send:async()=>{calls++;return Response.json(session)}}));
    assert.equal(calls,1);
  }
  const answer=await askTormie({...input,send:async(url,init)=>{
    assert.equal(new URL(url).origin,'https://api.tormie.com');
    if(url.endsWith('/agent/run')){
      const body=JSON.parse(init.body);
      assert.equal(body.conversation_id,topic);
      assert.ok(body.text.includes(note.text));
    }
    return Response.json(replies.shift());
  }});
  assert.equal(answer,'reply');
});
test('no stale answer survives a withdrawal during a question',async()=>{
  const {request,store}=fixture();
  await request({action:'publish',text:note.text,revision:0});
  const ask=askHandler(env,()=>store,async data=>{
    assert.equal(data.note.text,note.text);
    await request({action:'withdraw',revision:1});
    return 'stale';
  });
  const post=origin=>ask(new Request(site,{method:'POST',headers:{origin,'Content-Type':'application/json'},body:JSON.stringify({id,question:'why?',revision:1,language:'zh'})}));
  assert.equal((await post('https://other.invalid')).status,403);
  assert.equal((await post(site)).status,409);
  assert.equal((await post(site)).status,409);
});

test('watch retries an unavailable identity check, then stops on confirmed mismatch',async()=>{
  let calls=0,delays=0;
  const read=()=>{
    if (++calls===1) throw Error('offline');
    return {...grant,account:{id:user,email:'another@example.invalid'}};
  };
  await assert.rejects(synchronize('watch',false,{read,expected:grant.account.email,expectedID:user,delay:async ms=>{
    assert.equal(ms,60000);delays++;
  }}),/own Tormie/);
  assert.equal(calls,2);
  assert.equal(delays,1);
});
test('a signed withdrawal works without Tormie and survives a publisher restart',async()=>{
  const {request,read}=fixture();
  await request({action:'sync',revision:0,notes:[note]});
  assert.equal((await request({action:'withdraw',id,revision:1})).status,200);
  const receipt=await request({action:'sync',revision:2,notes:[{id,text:'later edit'}]});
  assert.deepEqual((await receipt.json()).ignored,[id]);
  const feed=await read();
  assert.equal(feed.revision,2);
  assert.deepEqual(feed.notes,[]);
  assert.ok(!JSON.stringify(feed).includes(id));
});

test('signed publication, readback and Tormie grants stay in the selected language',async()=>{
  const {store,handler,request}=fixture();
  const en=site+'?lang=en';
  const englishUser=randomUUID();
  const english={TORMIE_PUBLIC_EN_USER_ID:englishUser,TORMIE_PUBLIC_EN_CHAT_TOKEN:'synthetic-en'};
  const chinese={action:'publish',revision:0,text:'中文'};
  const item={...chinese,language:'en',text:'English'};
  assert.equal((await request(chinese)).status,200);
  assert.equal((await request(chinese,en)).status,400);
  assert.equal((await request(item)).status,400);
  const read=async lang=>(await handler(new Request(site+'?lang='+lang))).json();
  assert.deepEqual((await read('en')).notes,[]);
  assert.equal((await request(item,en)).status,200);
  assert.equal((await read('en')).notes[0].text,'English');
  assert.equal((await read('zh')).notes[0].text,'中文');
  assert.equal((await handler(new Request(site+'?lang=unknown'))).status,400);
  const received=[];
  const post=(settings,language)=>askHandler(settings,()=>store,async input=>{
    received.push([input.env.TORMIE_PUBLIC_USER_ID,input.note.text]);
    return 'response';
  })(new Request(site,{method:'POST',headers:{origin:site,'Content-Type':'application/json'},
    body:JSON.stringify({id,revision:1,question:'?',language})}));
  assert.equal((await post(env,'en')).status,503);
  assert.equal((await post({...env,...english,TORMIE_PUBLIC_EN_USER_ID:user},'en')).status,503);
  assert.equal((await post({...env,...english,TORMIE_PUBLIC_EN_CHAT_TOKEN:env.TORMIE_PUBLIC_CHAT_TOKEN},'en')).status,503);
  assert.equal((await post({...env,...english},'en')).status,200);
  assert.equal((await post({...env,...english},'zh')).status,200);
  assert.equal((await post(env,'fr')).status,400);
  assert.deepEqual(received,[[englishUser,'English'],[user,'中文']]);
  assert.equal(await context.journalContext({rawUrl:site},'问题','en',async()=>Response.json(await read('zh'))),'');
});

test('switching the publication language never borrows an account or a selection',()=>{
  const zh={TORMIE_EXPECTED_EMAIL:grant.account.email,TORMIE_EXPECTED_USER_ID:user,TORMIE_JOURNAL_SELECTION:'zh-list'};
  const en={...zh,TORMIE_EN_EXPECTED_EMAIL:'en@example.invalid',TORMIE_EN_EXPECTED_USER_ID:randomUUID()};
  assert.equal(publisherFor('zh',en).selection,'zh-list');
  assert.deepEqual(publisherFor('en',zh),{});
  assert.deepEqual(publisherFor('en',{...en,TORMIE_EN_EXPECTED_USER_ID:user}),{});
  assert.deepEqual(publisherFor('en',{...en,TORMIE_EN_EXPECTED_EMAIL:grant.account.email.toUpperCase()}),{});
  const publisher=publisherFor('en',en);
  assert.equal(publisher.id,en.TORMIE_EN_EXPECTED_USER_ID);
  assert.equal(publisher.selection,undefined);
  assert.throws(()=>checkIdentity(grant,publisher.email,publisher.id));
});
