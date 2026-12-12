import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parse } from 'yaml';
import { JSDOM } from 'jsdom';
import { mountBookshelf } from '../assets/js/space/bookshelf.js';
import { featured, embedCode, shelfUrl } from '../assets/js/space/shelf-data.js';

const originals=parse(readFileSync(new URL('../data/travel.yml',import.meta.url),'utf8')).books.filter(b=>b.own);
const covers=JSON.parse(readFileSync(new URL('../data/shelf_covers.json',import.meta.url),'utf8'));
function fixture(t,{zh=true,share,writeText}={}) {
  const {window}=new JSDOM('<main><section data-active="true"><div data-window-body></div></section></main>',{url:'https://cubxxw.com/zh/projects/'});
  const doc=window.document,root=doc.querySelector('main'),host=root.querySelector('[data-window-body]');
  const lang=zh?'zh':'en';
  const books=originals.map(b=>({title:b['title_'+lang],originalTitle:b.title_en,author:b['author_'+lang],description:b['note_'+lang],url:b.url,cover:covers[new URL(b.url).hostname.split('.')[0]]}));
  const metadata=doc.createElement('script');
  metadata.type='application/json';
  metadata.dataset.shelfCovers='';
  metadata.textContent=JSON.stringify(covers);
  doc.head.append(metadata);
  if(share)Object.defineProperty(window.navigator,'share',{value:share});
  if(writeText)Object.defineProperty(window.navigator,'clipboard',{value:{writeText}});
  const dispose=mountBookshelf({host,root,catalog:{books:books.map(({cover,...book})=>book)},zh});
  t.after(()=>{dispose();window.close();});
  const find=s=>host.querySelector(s),all=s=>[...host.querySelectorAll(s)];
  const click=s=>find(s).click();
  const key=(key,options={})=>doc.activeElement.dispatchEvent(new window.KeyboardEvent('keydown',{key,bubbles:true,cancelable:true,...options}));
  const open=value=>{
    click('[data-shelf-action="open"]');
    find('input').value=value;
    find('form').requestSubmit();
  };
  return {window,root,doc,books,find,all,key,click,open,dispose};
}
const tick=()=>new Promise(resolve=>setImmediate(resolve));
const shelf={title:'Travel <b>books</b>',byline:'<script>alert(0)</script>',ids:featured.slice(1,4).map(book=>book.id)};

for(const zh of [true,false])test(`the ${zh?'Chinese':'English'} shelf preserves four original books, navigation, photos and isolated links`,t=>{
  const f=fixture(t,{zh});
  const cards=f.all('.space-book');
  assert.equal(cards.length,4);
  for(const [i,card] of cards.entries()){
    const book=f.books[i],cover=card.querySelector('.space-book__cover'),link=card.querySelector(':scope > a');
    assert.equal(cover.querySelector('strong').textContent,book.title);
    assert.equal(cover.querySelector('.space-book__author').textContent,book.author);
    assert.equal(cover.querySelector('img').src,new URL(book.cover,f.window.location.origin).href);
    assert.equal(card.querySelector('p').textContent,book.description);
    assert.equal(link.getAttribute('aria-label'),zh?`阅读《${book.title}》 ↗`:`Read ${book.title} ↗`);
    assert.equal(link.href,book.url);
    assert.equal(link.target,'_blank');assert.ok(link.relList.contains('noopener'));
  }
  assert.equal(f.find('.space-books-toolbar [data-open="reader"]').getAttribute('data-payload'),'');
  assert.equal(f.find('[data-shelf-create]').href,shelfUrl(zh,'create'));
  assert.equal(f.find('.shelf-switch'),null);
  assert.equal(f.all('.space-book-grid .shelf-link').length,4+featured.length);
  const fourth=cards.at(-1).querySelector('a');
  fourth.focus();f.key('ArrowRight',{isComposing:true});assert.equal(f.doc.activeElement,fourth);
  f.key('ArrowRight');
  const volumes=f.all('.shelf-volume a');assert.equal(volumes.length,featured.length);
  for(const [i,link] of volumes.entries()){
    assert.equal(link.querySelector('strong').textContent,zh?featured[i].title:featured[i].originalTitle);
    assert.equal(link.href,featured[i].url);assert.equal(link.target,'_blank');assert.ok(link.relList.contains('noopener'));
    assert.equal(link.querySelector('img').src,featured[i].cover);
  }
  assert.equal(f.doc.activeElement,volumes[0]);
  f.key('End');assert.equal(f.doc.activeElement,volumes.at(-1));
  volumes[0].querySelector('img').dispatchEvent(new f.window.Event('error'));
  assert.equal(volumes[0].querySelector('img'),null);assert.ok(volumes[0].querySelector('strong').textContent);
});

test('sharing follows the current collection and does not turn link metadata into HTML',async t=>{
  const writes=[],shares=[];
  const f=fixture(t,{writeText:async text=>writes.push(text),share:async info=>shares.push(info)});
  f.click('[data-shelf-action="share"]');
  f.click('[data-shelf-copy="link"]');await tick();
  assert.equal(writes[0],shelfUrl(true,'own'));
  f.click('[data-shelf-copy="embed"]');await tick();
  assert.equal(writes[1],embedCode(true,'own'));
  const url=shelfUrl(false,'leafhour',shelf);
  f.open(url);await tick();
  assert.equal(f.find('.shelf-collection h2').textContent,shelf.title);
  assert.equal(f.find('.shelf-collection header p').textContent,shelf.byline);
  assert.equal(f.find('script,b'),null);
  assert.equal(f.doc.activeElement,f.find('[data-shelf-back]'));
  assert.equal(f.all('.shelf-volume').length,shelf.ids.length);
  f.click('[data-shelf-action="share"]');f.click('[data-shelf-copy="embed"]');await tick();
  assert.equal(writes[2],embedCode(true,'leafhour',shelf));
  f.click('[data-shelf-system]');await tick();
  assert.deepEqual(shares,[{url:shelfUrl(true,'leafhour',shelf),title:shelf.title}]);
  assert.equal(f.doc.activeElement,f.find('[data-shelf-action="share"]'));
  f.click('[data-shelf-back]');
  assert.equal(f.all('.space-book-grid .shelf-link').length,10);
  assert.equal(f.find('[data-shelf-back]').hidden,true);
});

test('clipboard denial and missing system sharing still allow manual copying and Escape restores focus',async t=>{
  const f=fixture(t,{writeText:async()=>{throw Error('blocked');}});
  f.click('[data-shelf-action="share"]');assert.equal(f.find('[data-shelf-system]'),null);
  f.click('[data-shelf-copy="embed"]');await tick();
  const field=f.find('textarea');
  assert.equal(field.value,embedCode(true,'own'));assert.equal(field.hidden,false);
  assert.equal(field.selectionStart,0);assert.equal(field.selectionEnd,field.value.length);
  assert.equal(f.key('Escape'),false);assert.equal(field.hidden,true);
  assert.equal(f.doc.activeElement,f.find('[data-shelf-action="share"]'));
});

test('an invalid public URL keeps the original books and the input available for immediate correction',async t=>{
  const f=fixture(t);
  f.open('https://example.invalid/whatever');await tick();
  assert.equal(f.all('.space-book').length,4);
  assert.equal(f.doc.activeElement,f.find('input'));
  assert.equal(f.find('input').getAttribute('aria-invalid'),'true');
  assert.ok(f.find('form .shelf-feedback').textContent);
  f.find('input').value=shelfUrl(false,'leafhour');
  f.find('form').requestSubmit();
  assert.equal(f.all('.shelf-volume').length,featured.length);
});

test('disposing the app prevents a late public response from rendering or stealing focus',async t=>{
  const id='b'.repeat(24);
  let resolve,signal;
  t.mock.method(globalThis,'fetch',(_url,options)=>{signal=options.signal;return new Promise(done=>{resolve=done;});});
  const f=fixture(t);
  f.open(shelfUrl(true,'leafhour',{id}));
  assert.equal(f.find('form').getAttribute('aria-busy'),'true');
  f.dispose();assert.equal(signal.aborted,true);
  resolve({ok:true,json:async()=>({project:{...shelf,id}})});
  await tick();
  assert.equal(f.find('[data-shelf-back]').hidden,true);
  assert.equal(f.all('.space-book').length,4);
});
