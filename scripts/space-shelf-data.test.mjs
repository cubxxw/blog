import test from 'node:test';
import assert from 'node:assert/strict';
import { catalogue, featured, projectFrom, shelfUrl, embedCode, openProject, resolveShelf } from '../assets/js/space/shelf-data.js';

const home = 'https://cubxxw.com';
const id = 'Az9_-x'.repeat(5);
const project = {title:'夜读 · 📖', byline:'Xinwei', ids:['gutenberg-walden','gutenberg-alice']};
const blog = home + '/zh/shelf/';
const live = blog + '?id=' + id;
const leaf = 'https://leafhour.com/shelf.html?id=' + id;
const fragment = obj => blog + '#v1.' + Buffer.from(JSON.stringify(obj)).toString('base64url');

test('public volumes have unique IDs, complete localized titles and versioned covers', () => {
  assert.equal(new Set(catalogue.map(b=>b.id)).size, catalogue.length);
  assert.equal(new Set(featured).size, 6);
  assert.ok(featured.every(book=>catalogue.includes(book)));
  for (const book of catalogue) {
    assert.ok(book.title && book.originalTitle && book.author);
    assert.match(book.cover, /^https:\/\/leafhour\.com\/book-covers\/[a-z0-9-]+-320\.webp\?v=[a-f0-9]{12}$/);
    assert.equal(book.url, 'https://leafhour.com/read?book=' + encodeURIComponent(book.id));
  }
});

test('author and featured shelves resolve in either language without contacting an account', async t => {
  const request = t.mock.method(globalThis,'fetch',()=>assert.fail('unexpected request'));
  const own = [{title:'越南',cover:'/images/about/journey/11-danang-480.webp'}];
  for (const zh of [true,false]) {
    const base = zh ? blog : home + '/shelf/';
    assert.equal(shelfUrl(zh), base);
    assert.equal(shelfUrl(zh,'create'),base+'#create');
    const author = await resolveShelf(base, {own});
    assert.equal(author.mode,'own');
    assert.equal(author.zh,zh);
    assert.deepEqual(author.books.slice(1),featured);
    assert.equal(author.books[0].cover,home+own[0].cover);
    const classics = await resolveShelf(shelfUrl(zh,'leafhour'));
    assert.equal(classics.mode,'leafhour');
    assert.equal(classics.zh,zh);
    assert.deepEqual(classics.books,featured);
  }
  assert.equal(request.mock.callCount(),0);
});

test('portable links round-trip Unicode, order and public fields only', async t => {
  const request = t.mock.method(globalThis,'fetch',()=>assert.fail('unexpected request'));
  const input = {...project, title:'  '+project.title+' ', ownerId:'private', notes:'private', books:[{url:'https://untrusted.example'}]};
  const url = shelfUrl(true,'project',input);
  assert.match(url,/^https:\/\/cubxxw\.com\/zh\/shelf\/#v1\.[\w-]+$/);
  const payload = JSON.parse(Buffer.from(new URL(url).hash.slice(4),'base64url').toString('utf8'));
  assert.deepEqual(payload,{v:1, ...project});
  const result = await resolveShelf(url);
  assert.equal(result.mode,'project');
  assert.equal(result.title,project.title);
  assert.deepEqual(result.books.map(book=>book.id),project.ids);
  assert.ok(result.books.every(book=>catalogue.includes(book)));
  const embed = embedCode(true,'project',input);
  assert.ok(embed.includes('<leafhour-shelf src="'+url+'">'));
  assert.ok(embed.includes('href="'+url+'"'));
  assert.ok(embed.includes(home+'/js/leafhour-shelf.js'));
  assert.equal(request.mock.callCount(),0);
});

test('local and hosted projects accept at most 24 distinct catalogue books and bounded public text', async () => {
  const valid = {title:'📘'.repeat(64),byline:'甲'.repeat(40),ids:catalogue.slice(0,24).map(b=>b.id)};
  assert.deepEqual((await openProject(shelfUrl(false,'project',valid))).ids,valid.ids);
  for (const invalid of [
    {title:' '}, {title:'a\nb'}, {title:'a\u202Eb'}, {title:'📘'.repeat(65)}, {byline:'甲'.repeat(41)},
    {ids:[]}, {ids:['unknown-book']}, {ids:[project.ids[0], project.ids[0]]}, {ids:[null]}, {ids:catalogue.slice(0,25).map(b=>b.id)},
  ]) {
    assert.throws(()=>projectFrom({...project,...invalid}));
    await assert.rejects(openProject(fragment({v:1,...project,...invalid})));
  }
});

test('unknown versions, untrusted origins, malformed keys and ambiguous links are rejected before fetching', async t => {
  const request = t.mock.method(globalThis,'fetch',()=>assert.fail('unexpected request'));
  for (const input of [
    fragment({v:2,...project}),fragment({v:1,...project,notes:'private'}),
    blog+'#v1._w',blog+'#v1.'+'A'.repeat(3073),blog+'#create',blog+'#leafhour',
    'https://cubxxw.com.invalid/shelf/?id='+id, 'https://me@cubxxw.com/shelf/?id='+id,
    'https://leafhour.com/read?id='+id,home+'/zh/shelf-data/?id='+id,
    live+'#leafhour', live+'&id='+id, leaf+'&other=1', blog+'?id=short',
  ]) await assert.rejects(openProject(input));
  assert.equal(request.mock.callCount(),0);
});

test('hosted links stay revocable, fetch without credentials and never trust API book metadata', async t => {
  const request = t.mock.method(globalThis,'fetch',async (href, options) => {
    assert.equal(href, 'https://leafhour.com/api/shelf-projects/'+id);
    assert.equal(options.credentials,'omit');
    assert.equal(options.cache,'no-store');
    assert.equal(options.referrerPolicy,'no-referrer');
    assert.equal(options.redirect,'error');
    return {ok:true,json:async()=>({project:{...project,id,revision:3,ownerId:'private',books:[{cover:'https://untrusted.example'}]}})};
  });
  for (const url of [live,leaf]) {
    const result=await openProject(url);
    assert.deepEqual(result,{id,...project,books:project.ids.map(id=>catalogue.find(book=>book.id===id))});
    assert.equal(shelfUrl(true,'project',result),live);
    const embed=embedCode(true,'project',result);
    assert.ok(embed.includes(live));
    assert.ok(!embed.includes('#v1.'));
  }
  assert.equal(request.mock.callCount(),2);
});

test('revoked, mismatched and partially withdrawn projects never display stale books', async t => {
  let response;
  t.mock.method(globalThis,'fetch',async()=>response);
  response={ok:false,status:404};
  await assert.rejects(resolveShelf(live),/Revoked/);
  response={ok:false,status:503};
  await assert.rejects(resolveShelf(live),/Unavailable/);
  for(const invalid of [{id:id+'b'},{ids:[...project.ids,'withdrawn-id']}]) {
    response={ok:true,json:async()=>({project:{id,...project,...invalid}})};
    await assert.rejects(resolveShelf(live));
  }
});
