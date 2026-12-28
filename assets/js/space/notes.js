import { mountExcerptShelf } from './reading-tools.js';

const glyph = path => `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${path}"/></svg>`;

// The editor belongs to the visitor. A public journal opens through Finder,
// never through the storage, export or sandbox paths of this note.
export function mountNotes({host,catalog,t,getState,getStorageStatus,updateNote,download,runtimeAvailable,execute,notify}) {
  const lines=t('显示横线','Show ruling');
  host.innerHTML=`<div class="space-notes">
    <nav class="note-nav" aria-label="${t('笔记本','Notebook')}">
      <button type="button" data-note-write aria-current="location">${glyph('M12 5H5v14h14v-7M10 14l1-4 8-8 3 3-8 8z')}${t('随手写','Write')}</button>
      <button type="button" data-note-clips>${glyph('M5 4h14v16l-7-5-7 5zM9 8h6')}${t('文章摘录','Excerpts')}</button>
      <button type="button" data-open="welcome" data-payload="thoughts">${glyph('M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14')}${t('熊的手记','Bear’s journal')}</button>
    </nav>
    <div class="note-pages">
      <div class="note-pad">
        <div class="space-toolbar space-notes__toolbar">
          <span data-note-save role="status" aria-live="polite"></span>
          <button type="button" data-note-rule aria-label="${lines}" title="${lines}" aria-pressed="true">${glyph('M4 5h16M4 10h16M4 15h16M4 20h10')}</button>
          <button type="button" data-note-export>${glyph('M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4')}${t('导出 .md','Export .md')}</button>
        </div>
        <textarea class="space-note-editor" data-note-editor maxlength="40000" aria-label="${t('你的笔记','Your note')}" placeholder="${t('写下一点想法，下次继续。','Write a little thought. Pick it up next time.')}"></textarea>
        <footer>${glyph('M5 10h14v11H5zM8 10V7a4 4 0 0 1 8 0v3m-4 5v2')}<span>${t('仅此浏览器 · 不会公开','This browser only · never published')}</span><span data-note-count></span></footer>
      </div>
      <section tabindex="-1" data-excerpt-shelf aria-label="${t('文章摘录','Article excerpts')}"></section>
      <details class="space-note-advanced">
        <summary>${t('本地开发选项','Local development options')}</summary>
        <div><p data-note-runtime role="status" aria-live="polite">${t('展开后检查本地沙盒连接。','Open to check the local sandbox connection.')}</p>
        <button type="button" data-note-sandbox disabled>${t('保存到沙盒','Save to sandbox')}</button></div>
      </details>
    </div>
  </div>`;
  const pages=host.querySelector('.note-pages');
  const shelf=host.querySelector('[data-excerpt-shelf]');
  const write=host.querySelector('[data-note-write]'),clips=host.querySelector('[data-note-clips]');
  const rule=host.querySelector('[data-note-rule]');
  rule.addEventListener('click',()=>{
    rule.setAttribute('aria-pressed',String(rule.getAttribute('aria-pressed')!=='true'));
    editor.focus({preventScroll:true});
  });
  write.addEventListener('click',()=>{
    pages.scrollTop=0;
    editor.focus({preventScroll:true});
  });
  clips.addEventListener('click',()=>{
    pages.scrollTop=shelf.offsetTop;
    shelf.focus({preventScroll:true});
  });
  pages.addEventListener('scroll',()=>{
    const visible=pages.scrollTop>0 && shelf.offsetTop-pages.scrollTop<pages.clientHeight/2;
    const current=visible?clips:write;
    if (!current.hasAttribute('aria-current')) {
      (visible?write:clips).removeAttribute('aria-current');
      current.setAttribute('aria-current','location');
    }
  });
  const editor = host.querySelector('[data-note-editor]'); editor.value = getState().note;
  const status=host.querySelector('[data-note-save]'),advanced=host.querySelector('.space-note-advanced'),runtimeLabel=host.querySelector('[data-note-runtime]'),sandbox=host.querySelector('[data-note-sandbox]'),controller=new AbortController();
  let disposed=false,checking=false,connected=false,saving=false,sandboxCopy=false;
  const localStatus=saved=>{status.textContent=saved?t('已保存在此浏览器','Saved in this browser'):t('未能保存，请导出副本','Could not save. Export a copy.');status.dataset.saved=String(saved);};
  localStatus(getStorageStatus());
  const count = () => { host.querySelector('[data-note-count]').textContent = `${editor.value.length} / 40000`; };
  editor.addEventListener('input', () => {
    const saved=updateNote(editor.value);count();localStatus(saved!==false&&getStorageStatus());
    if(sandboxCopy){sandboxCopy=false;runtimeLabel.textContent=t('浏览器笔记已更新，沙盒副本未同步。','Your browser note changed. The sandbox copy has not been updated.');}
  }); count();
  host.querySelector('[data-note-export]').addEventListener('click', () => download(editor.value,'bear-space-note.md'));
  const checkConnection=async()=>{
    if(disposed||checking||saving)return false;
    checking=true;sandbox.disabled=true;runtimeLabel.textContent=t('正在检查本地连接…','Checking local connection…');
    connected=await runtimeAvailable(controller.signal);checking=false;
    if(disposed)return false;
    sandbox.disabled=!connected;runtimeLabel.textContent=connected?t('本地沙盒已连接，可另存一份副本。','Local sandbox connected. You can save a separate copy.'):t('沙盒未连接，仅本地开发可用。可以导出笔记副本。','Sandbox disconnected; available in local development. You can export a copy.');
    return connected;
  };
  advanced.addEventListener('toggle',()=>{if(advanced.open)checkConnection();});
  sandbox.addEventListener('click',async () => {
    if(!connected||checking||saving||!await checkConnection())return;
    if(disposed)return;
    const savedText=editor.value,bytes=new TextEncoder().encode(savedText);
    if(bytes.length>2600){notify(t('这篇笔记太长，请先导出文件。','This note is too long for one sandbox command. Export it instead.'));return;}
    const encoded=btoa(String.fromCharCode(...bytes));
    saving=true;sandbox.disabled=true;
    try{const result=await execute('run',{command:`printf %s '${encoded}' | base64 -d > /workspace/note.md`}),confirmed=String(result).includes('[exit 0');sandboxCopy=confirmed&&editor.value===savedText;if(!disposed)runtimeLabel.textContent=sandboxCopy?t('副本已保存到本地沙盒。','A copy was saved to the local sandbox.'):confirmed?t('副本已保存，但浏览器笔记已有更新，未同步。','The copy was saved, but newer browser edits have not been synchronized.'):t('沙盒未确认保存，请导出文件。编辑器中的笔记仍在。','The sandbox did not confirm saving. Export a copy; your note remains in the editor.');}
    catch{if(!disposed)runtimeLabel.textContent=t('沙盒保存未完成，请导出文件。','Sandbox saving did not complete. Export a copy.');}
    finally{saving=false;if(!disposed)sandbox.disabled=!connected;}
  });
  const disposeShelf=mountExcerptShelf({host:shelf,catalog,getState,execute,notify});
  return ()=>{disposed=true;controller.abort();disposeShelf();};
}
