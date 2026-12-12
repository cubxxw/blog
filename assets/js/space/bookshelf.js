import { labelJacket, featured, shelfUrl, embedCode, openProject } from './shelf-data.js';
import { safeURL } from './state.mjs';
import { plainKey } from './finder-navigation.js';

const paths = {
  writing:'M3 5h6.5c1.3 0 2.5 1 2.5 2.3V20c0-1.2-1.2-2.2-2.5-2.2H3zM21 5h-6.5C13.2 5 12 6 12 7.3V20c0-1.2 1.2-2.2 2.5-2.2H21z',
  share:'M12 15V3m-4 4 4-4 4 4M7.5 10H5a1 1 0 0 0-1 1v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8a1 1 0 0 0-1-1h-2.5',
  open:'M10 14a4 4 0 0 0 5.7 0l4-4A4 4 0 0 0 14 4.3l-2 2M14 10a4 4 0 0 0-5.7 0l-4 4A4 4 0 0 0 10 19.7l2-2',
  create:'M12 5v14M5 12h14',
  copy:'M9 9h11v12H9zM15 6V3H4v12h2',
  embed:'m7 7-5 5 5 5m10-10 5 5-5 5M14 4l-4 16',
};
const icon = name => `<svg aria-hidden="true" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="${paths[name]}"/></svg>`;

export function mountBookshelf({host,root,catalog,zh}) {
  const doc=host.ownerDocument, win=doc.defaultView, nav=win.navigator;
  const t=(cn,en)=>zh?cn:en;
  const lifecycle=new win.AbortController();
  const listen=(target,name,handler,options={})=>target.addEventListener(name,handler,{...options,signal:lifecycle.signal});
  const find=selector=>host.querySelector(selector);
  const url=value=>value && safeURL(value,win.location.origin);
  const button=(name,text,attrs='')=>`<button type="button" title="${text}" aria-label="${text}" ${attrs}>${icon(name)}<span>${text}</span></button>`;
  let mode='own',project=null,activePanel=null,request=null,version=0;
  const positions=new Map();
  const covers=JSON.parse(doc.querySelector('[data-shelf-covers]')?.textContent || '{}');
  host.classList.add('space-shelf');
  host.innerHTML=`
    <div class="space-books-toolbar">
      <div class="shelf-switch" role="group" aria-label="${t('切换书架','Choose a shelf')}">
        <button type="button" data-shelf-mode="own">${t('自著','My books')}</button>
        <button type="button" data-shelf-mode="leafhour">Leafhour</button>
      </div>
      <div class="shelf-actions">
        ${button('writing',t('文章目录','Writing'),'data-open="reader" data-payload=""')}
        ${button('share',t('分享书架','Share shelf'),'data-shelf-action="share" aria-expanded="false"')}
      </div>
    </div>
    <div class="shelf-tools">
      ${button('open',t('打开书架','Open a shelf'),'data-shelf-action="open" aria-expanded="false"')}
      <a data-shelf-create target="_blank" rel="noopener noreferrer">${icon('create')}${t('创建我的书架','Create my shelf')}</a>
    </div>
    <section class="shelf-panel" data-shelf-panel="share" aria-label="${t('分享书架','Share shelf')}" hidden>
      ${button('copy',t('复制书架链接','Copy shelf link'),'data-shelf-copy="link"')}
      ${button('embed',t('复制嵌入代码','Copy embed code'),'data-shelf-copy="embed"')}
      ${typeof nav.share==='function'?button('share',t('系统分享','Share via device'),'data-shelf-system'):''}
      <div class="shelf-feedback" role="status" aria-live="polite"></div>
      <textarea rows="3" readonly hidden aria-label="${t('手动复制','Copy manually')}"></textarea>
    </section>
    <form class="shelf-panel" data-shelf-panel="open" hidden>
      <label>${t('公开书架链接','Public shelf link')}
        <input name="shelf" autocomplete="off" autocapitalize="off" spellcheck="false" inputmode="url" placeholder="https://…" required>
      </label>
      <button type="submit">${t('打开','Open')}</button>
      <button type="button" data-shelf-cancel>${t('取消','Cancel')}</button>
      <div class="shelf-feedback" role="status" aria-live="polite"></div>
    </form>
    <div class="shelf-collection"></div>`;
  find('[data-shelf-create]').href=shelfUrl(zh,'create');
  const collection=find('.shelf-collection'),switcher=find('.shelf-switch');
  const share=find('[data-shelf-panel="share"]'),form=find('form'),input=form.querySelector('input');
  const field=share.querySelector('textarea'),feedback=share.querySelector('.shelf-feedback');
  const status=form.querySelector('.shelf-feedback'),submit=form.querySelector('[type="submit"]');
  const tabs=()=>[...switcher.querySelectorAll('button')];
  const name=()=>mode==='project'?project.title:mode==='leafhour'?'Leafhour':t('熊鑫伟 · 自著','Books by Xinwei Xiong');
  const current=()=>mode==='project'?project:null;
  const modeKey=()=>mode==='project'?'leafhour':mode;
  const builtinLinks=new Map([true,false].flatMap(language=>['own','leafhour'].map(type=>[shelfUrl(language,type),type])));
  const selected=()=>switcher.querySelector('[aria-pressed="true"]');

  // Text and destinations can originate in another person's public shelf.
  // Never interpolate those into markup or trust a link protocol.
  function bookElement(book,own) {
    const card=doc.createElement('article');
    card.className=own?'space-book':'shelf-volume';
    const title=(!own&&!zh&&book.originalTitle)||book.title;
    const destination=url(book.url);
    const link=doc.createElement(destination?'a':'div');
    link.className='shelf-link';
    if(destination) {
      link.href=destination;
      link.target='_blank';
      link.rel='noopener noreferrer';
      link.setAttribute('aria-label',t(`阅读《${title}》 ↗`,`Read ${title} ↗`));
    }
    const cover=doc.createElement('span');
    cover.className=own?'space-book__cover':'shelf-jacket';
    link.append(cover);
    const key=own && destination && new URL(destination,win.location.origin).hostname.split('.')[0];
    const photo=url(book.cover || (key && covers[key]));
    if(photo) {
      const image=doc.createElement('img');
      image.alt='';image.loading='lazy';image.decoding='async';image.referrerPolicy='no-referrer';
      image.addEventListener('error',()=>image.remove(),{once:true});
      image.src=photo;
      cover.append(image);
    }
    const heading=doc.createElement('strong'),author=doc.createElement('small');
    heading.textContent=title;
    author.textContent=book.author;
    if(own) {
      author.className='space-book__author';
      cover.append(heading,author);
      const description=doc.createElement('p');
      description.textContent=book.description;
      card.append(link,description);
    } else {
      labelJacket(cover,book,zh);
      link.append(heading,author);
      card.append(link);
    }
    return card;
  }

  function render(next,shelf) {
    positions.set(mode,host.scrollTop);
    if(shelf) {
      project=shelf;
      positions.delete('project');
      if(!find('[data-shelf-mode="project"]')) {
        const tab=doc.createElement('button');
        tab.type='button';tab.dataset.shelfMode='project';tab.textContent=t('已打开','Opened');
        switcher.append(tab);
      }
      find('[data-shelf-mode="project"]').title=project.title;
    }
    mode=next;
    for(const tab of tabs())tab.setAttribute('aria-pressed',String(tab.dataset.shelfMode===mode));
    const own=mode==='own', books=own?catalog.books:current()?.books||featured;
    const list=doc.createElement('div');
    list.className=own?'space-book-grid':'shelf-covers';
    list.setAttribute('aria-label',name());
    list.setAttribute('role','group');
    for(const book of books)list.append(bookElement(book,own));
    collection.replaceChildren();
    if(current()) {
      const header=doc.createElement('header'),heading=doc.createElement('h2');
      heading.textContent=project.title;
      header.append(heading);
      if(project.byline){
        const byline=doc.createElement('p');
        byline.textContent=project.byline;
        header.append(byline);
      }
      collection.append(header);
    }
    if(books.length)collection.append(list);
    else collection.textContent=t('书架上还没有书。','This shelf is empty.');
    host.scrollTop=positions.get(mode)||0;
  }

  function resetRequest() {
    if(request){++version;request.abort();request=null;}
    form.removeAttribute('aria-busy');
    submit.disabled=false;
    input.removeAttribute('aria-invalid');
    status.textContent='';
  }
  function closePanel(restore=false) {
    if(!activePanel)return;
    const trigger=find(`[data-shelf-action="${activePanel.dataset.shelfPanel}"]`);
    if(activePanel===share)++version;
    resetRequest();
    field.hidden=true;field.value='';feedback.textContent='';
    activePanel.hidden=true;activePanel=null;
    trigger.setAttribute('aria-expanded','false');
    if(restore)trigger.focus();
  }
  function togglePanel(trigger) {
    const panel=find(`[data-shelf-panel="${trigger.dataset.shelfAction}"]`);
    if(panel===activePanel){closePanel(true);return;}
    closePanel();
    activePanel=panel;
    trigger.setAttribute('aria-expanded','true');
    panel.hidden=false;host.scrollTop=0;
    panel.querySelector('input,button').focus();
  }
  async function shareShelf(kind) {
    const id=++version;
    const link=shelfUrl(zh,modeKey(),current());
    const value=kind==='embed'?embedCode(zh,modeKey(),current()):link;
    feedback.textContent='';field.hidden=true;
    try {
      if(kind==='system') {
        await nav.share({title:name(),url:link});
        if(version===id)closePanel(true);
      } else {
        await nav.clipboard.writeText(value);
        if(version===id)feedback.textContent=kind==='embed'?t('嵌入代码已复制','Embed code copied'):t('书架链接已复制','Shelf link copied');
      }
    } catch(error) {
      if(version!==id||(kind==='system'&&error?.name==='AbortError'))return;
      feedback.textContent=t('请手动复制下方内容。','Select and copy the text below.');
      field.hidden=false;field.value=value;field.focus();field.select();
    }
  }
  listen(form,'submit',async event=>{
    event.preventDefault();
    if(request||activePanel!==form)return;
    const value=input.value.trim(), builtin=builtinLinks.get(value);
    if(builtin) {
      closePanel();render(builtin);selected().focus();return;
    }
    const id=++version;
    const abort=new win.AbortController();
    request=abort;
    const timeout=win.setTimeout(()=>abort.abort(),15000);
    status.textContent=t('正在打开…','Opening…');
    form.setAttribute('aria-busy','true');submit.disabled=true;
    input.removeAttribute('aria-invalid');
    try {
      const shelf=await openProject(value,{signal:abort.signal});
      if(version!==id)return;
      if(!shelf||!Array.isArray(shelf.books))throw new Error('Invalid project');
      closePanel();
      render('project',shelf);
      selected().focus();
    } catch(error) {
      if(version!==id)return;
      request=null;
      form.removeAttribute('aria-busy');submit.disabled=false;
      input.setAttribute('aria-invalid','true');
      const invalid=error?.message==='Invalid shelf'||URL.canParse?.(value)===false;
      status.textContent=error?.message==='Revoked' ? t('此书架已撤回或不存在。','This shelf is no longer available.')
        : invalid ? t('请输入完整的公开书架链接。','Enter a complete public shelf link.')
        : t('未能打开书架，请检查链接或稍后重试。','Could not open the shelf. Check the link or try again later.');
      input.focus();
    } finally { win.clearTimeout(timeout); }
  });
  listen(input,'input',resetRequest);
  listen(host,'click',event=>{
    const target=event.target.closest('button');
    if(!target)return;
    if(target.dataset.shelfMode) {
      closePanel();
      if(target.dataset.shelfMode!==mode)render(target.dataset.shelfMode);
    }else if(target.dataset.shelfAction)togglePanel(target);
    else if(target.hasAttribute('data-shelf-cancel'))closePanel(true);
    else if(target.dataset.shelfCopy)shareShelf(target.dataset.shelfCopy);
    else if(target.hasAttribute('data-shelf-system'))shareShelf('system');
  });
  // Dismiss on click, after hit-testing. Removing an inline panel on
  // pointerdown would move a book out from under the user's pointer.
  listen(doc,'click',event=>{
    if(activePanel&&!activePanel.contains(event.target)&&!event.target.closest?.('[data-shelf-action]'))closePanel();
  },{capture:true});
  listen(host,'keydown',event=>{
    if(!plainKey(event))return;
    if(event.key==='Escape'&&activePanel) {
      event.preventDefault();closePanel(true);return;
    }
    const tab=event.target.closest('[data-shelf-mode]'),link=event.target.closest('a.shelf-link');
    if((!tab&&!link)||!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Home','End'].includes(event.key))return;
    const group=tab?tabs():[...collection.querySelectorAll('a.shelf-link')];
    const index=group.indexOf(tab||link);
    const cols=tab?group.length:win.getComputedStyle(link.parentElement.parentElement).gridTemplateColumns.split(/\s+/).length;
    let target;
    switch(event.key){
      case 'ArrowLeft':target=group[index-1];break;
      case 'ArrowRight':target=group[index+1];break;
      case 'ArrowUp':target=tab?null:group[index-cols]||selected();break;
      case 'ArrowDown':target=tab?find('a.shelf-link'):group[index+cols];break;
      case 'Home':target=group[0];break;
      case 'End':target=group.at(-1);break;
      default:return;
    }
    if(!target)return;
    event.preventDefault();
    if(target.dataset.shelfMode&&tab)target.click();
    target.focus();
  });
  listen(root,'bear:workspace-change',()=>{if(host.closest('[hidden],[data-active="false"]'))closePanel();});
  render('own');
  return ()=>{closePanel();lifecycle.abort();host.classList.remove('space-shelf');};
}
