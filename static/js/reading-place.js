// Store only a block position for each recent article, never its text.
(() => {
  const body = document.querySelector('.article-main .post-content');
  const resume = document.querySelector('.reading-resume');
  const stamp = document.querySelector('.reading-stamp');
  if (!body || !resume || !stamp) return;

  const key = 'bear:reading-places:v1';
  const path = location.pathname;
  const revision = resume.dataset.revision;
  const blocks = Array.from(body.children).filter(el =>
    !el.matches('script,style,template,link,noscript,.reading-note'));
  function places() {
    try {
      const list = JSON.parse(localStorage.getItem(key));
      if (Array.isArray(list)) return list.filter(item => typeof item?.path === 'string');
    } catch { /* Storage can be unavailable in private browsing. */ }
    return [];
  }
  const saved = places().find(item => item.path === path && item.revision === revision);
  const target = saved && Number.isInteger(saved.block) && blocks[saved.block];
  const fraction = value => Number.isFinite(value) && value >= 0 && value <= 1;
  if (target && !location.hash && fraction(saved.offset) && fraction(saved.progress)) {
    resume.hidden = false;
    resume.querySelector('span').textContent = Math.round(saved.progress * 100) + '%';
    resume.addEventListener('click', () => {
      resume.hidden = true;
      if (!target.hasAttribute('tabindex')) {
        target.tabIndex = -1;
        target.addEventListener('blur', () => target.removeAttribute('tabindex'), { once: true });
      }
      target.focus({preventScroll:true});
      const rect = target.getBoundingClientRect();
      window.scrollBy({top:rect.top + rect.height * saved.offset - 96, behavior:'instant'});
    });
  }

  let moved = false;
  function save() {
    if (!moved) return;
    moved = false;
    const rect = body.getBoundingClientRect();
    const done = rect.bottom <= innerHeight + 8;
    if (done) resume.hidden = true;
    if (!done && (rect.top > -80 || rect.height < innerHeight * 1.5)) return;
    const list = places().filter(item => item.path !== path);
    if (!done) {
      const block = blocks.findIndex(el => el.getBoundingClientRect().bottom > 96 && el.offsetHeight);
      if (block < 0) return;
      const box = blocks[block].getBoundingClientRect();
      list.unshift({path, revision, block, offset:Math.max(0, (96 - box.top) / box.height),
        progress:(96 - rect.top) / rect.height});
    }
    try { localStorage.setItem(key, JSON.stringify(list.slice(0, 30))); } catch { /* optional */ }
  }
  let timer;
  window.addEventListener('scroll', () => {
    moved = true;
    clearTimeout(timer);
    timer = setTimeout(save, 600);
  }, {passive:true});
  window.addEventListener('pagehide', save);
  document.addEventListener('visibilitychange', () => { if (document.hidden) save(); });

  // Reserve space before observing so the impression never moves the footer.
  if (!window.IntersectionObserver) return;
  stamp.hidden = false;
  const observer = new IntersectionObserver(entries => {
    if (!entries.some(entry => entry.isIntersecting)) return;
    const now = new Date();
    const day = new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
    const time = stamp.querySelector('time');
    time.dateTime = day;
    time.textContent = day.replaceAll('-', '.');
    stamp.classList.add('impressed');
    observer.disconnect();
  });
  observer.observe(stamp);
})();
