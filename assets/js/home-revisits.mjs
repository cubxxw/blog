// Each scene is server-rendered. Decisions and reading position live only in
// this document. The author supplies the options, never executable markup.
function select(items, active) {
  items.forEach((item, i) => item.setAttribute('aria-pressed', String(i === active)));
}

// A tap changes the date. Holding gives a temporary look at the other
// passage. A vertical scroll, lost capture or interrupted press cancels it.
function compareOnPress(button, show, current) {
  let press;
  const cancel = () => {
    if (!press) return;
    const { original } = press;
    press = null;
    show(original);
  };
  button.addEventListener('pointerdown', event => {
    if (press || !event.isPrimary || event.button !== 0) return;
    button.setPointerCapture(event.pointerId);
    press = { id: event.pointerId, start: event.timeStamp, original: current() };
    show(1 - press.original);
  });
  button.addEventListener('pointerup', event => {
    if (event.pointerId !== press?.id) return;
    if (event.timeStamp - press.start >= 280) cancel();
    else press = null;
  });
  button.addEventListener('pointercancel', cancel);
  button.addEventListener('lostpointercapture', cancel);
  button.addEventListener('click', event => {
    if (!event.detail) show(1 - current()); // keyboard / assistive activation
  });
  window.addEventListener('blur', cancel);
  return cancel;
}

function prepareScene(scene, body) {
  const choices = [...scene.querySelectorAll('.hp-scene-choices button')];
  const prompt = scene.querySelector('.hp-scene-prompt');
  const answer = scene.querySelector('.hp-scene-answer');
  const feedback = scene.querySelector('.hp-scene-feedback');
  const dates = [...scene.querySelectorAll('.hp-scene-times [aria-controls]')];
  const quotes = scene.querySelectorAll('blockquote');
  const peek = scene.querySelector('.hp-scene-peek');
  const line = scene.querySelector('.hp-scene-media p');
  const sentence = line.textContent;
  const underline = scene.querySelector('.hp-scene-choices.is-inline');
  let selected = -1;
  let current = 1;

  function show(index) {
    current = index;
    select(dates, index);
    quotes.forEach((quote, i) => quote.setAttribute('aria-hidden', String(i !== index)));
  }
  const cancel = peek && compareOnPress(peek, show, () => current);
  dates.forEach((button, i) => button.addEventListener('click', () => {
    cancel?.();
    show(i);
  }));
  function choose(i) {
    cancel?.();
    selected = i;
    select(choices, i);
    if (underline) {
      const phrase = choices[i]?.textContent.trim();
      const offset = phrase ? sentence.indexOf(phrase) : -1;
      if (offset < 0) line.textContent = sentence;
      else {
        const mark = document.createElement('u');
        mark.textContent = phrase;
        line.replaceChildren(sentence.slice(0, offset), mark, sentence.slice(offset + phrase.length));
      }
    }
    if (peek) peek.hidden = i < 0;
    prompt.hidden = i >= 0;
    answer.hidden = i < 0;
    feedback.textContent = choices[i]?.dataset.feedback || '';
    show(1);
    if (i < 0) {
      body.scrollTop = 0;
    } else {
      const bottom = answer.getBoundingClientRect().bottom;
      body.scrollTop += Math.max(0, bottom - body.getBoundingClientRect().bottom + 12);
    }
  }
  choices.forEach((button, i) => button.addEventListener('click', () => choose(i)));
  scene.querySelector('.hp-scene-reset').addEventListener('click', () => {
    const previous = choices[selected];
    choose(-1);
    previous?.focus({ preventScroll: true });
  });
  return cancel;
}

export function mountRevisits(root) {
  const dialog = root.querySelector('#hp-reader');
  if (!dialog?.showModal) return;
  const scenes = [...dialog.querySelectorAll('.hp-scene')];
  const index = [...dialog.querySelectorAll('.hp-reader-index button')];
  const body = dialog.querySelector('.hp-reader-body');
  const cancelPress = scenes.map(scene => prepareScene(scene, body));
  let opener;
  function switchTo(id) {
    const active = scenes.findIndex(scene => scene.id === id);
    if (active < 0) return false;
    cancelPress.forEach(cancel => cancel?.());
    select(index, active);
    scenes.forEach((scene, i) => { scene.hidden = i !== active; });
    const photo = scenes[active].querySelector('img[data-src]');
    if (photo) {
      photo.addEventListener('error', () => {
        const media = photo.parentElement;
        media.classList.remove('has-image');
        media.querySelector('button').remove();
        photo.remove();
      }, { once: true });
      photo.src = photo.dataset.src;
      delete photo.dataset.src;
    }
    body.scrollTop = 0;
    return true;
  }
  index.forEach((button, i) => {
    button.addEventListener('click', () => switchTo(button.getAttribute('aria-controls')));
    button.addEventListener('keydown', event => {
      if (!['ArrowLeft', 'ArrowRight'].includes(event.key)) return;
      event.preventDefault();
      const step = event.key === 'ArrowRight' ? 1 : -1;
      const next = index[(i + step + index.length) % index.length];
      next.focus();
      next.click();
    });
  });
  dialog.querySelector('.hp-reader-close').addEventListener('click', () => dialog.close());
  dialog.addEventListener('click', event => {
    if (event.target === dialog) dialog.close();
  });
  dialog.addEventListener('close', () => {
    cancelPress.forEach(cancel => cancel?.());
    if (opener?.isConnected) opener.focus({ preventScroll: true });
  });
  root.addEventListener('click', event => {
    const trigger = event.target.closest('button[data-revisit]');
    if (!trigger || !switchTo(trigger.dataset.revisit)) return;
    opener = trigger;
    dialog.showModal();
    index.find(button => button.getAttribute('aria-pressed') === 'true')
      ?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  });
  root.querySelectorAll('[data-revisit]').forEach(button => { button.hidden = false; });
}

// The calendar and the list share the same chronological index. Keep the
// original server-rendered links in memory for an exact "latest" reset.
export function connectActivity(section, posts, isZh, resetYear) {
  const panel = section.querySelector('.hp-recent');
  const list = section.querySelector('.hp-recent-posts');
  const label = section.querySelector('.hp-recent-head-label');
  const meta = section.querySelector('.hp-recent-head-meta');
  const pager = section.querySelector('.hp-recent-pager');
  const prev = pager.querySelector('[data-prev]');
  const next = pager.querySelector('[data-next]');
  const initial = [...list.children];
  const original = [label.textContent, meta.textContent];
  const pageSize = initial.length;
  const titles = new Map(posts.map(p => [p.url, p.title]));
  const publishedMonths = new Set(posts.filter(p => p.url).map(p => p.date.slice(0, 7)));
  const trigger = section.closest('.homepage-root').querySelector('.hp-hero-links [data-revisit]:not([hidden])');
  const locale = isZh ? 'zh-CN' : 'en-US';
  const monthName = new Intl.DateTimeFormat(locale, { month: 'short' });
  const monthYear = new Intl.DateTimeFormat(locale, { month: 'long', year: 'numeric' });
  let results = [];
  let start = 0;

  function rowFor(post) {
    const row = initial[0].cloneNode(true);
    const date = row.querySelector('time');
    date.dateTime = post.date;
    date.textContent = post.date;
    const link = row.querySelector('a');
    link.href = post.url;
    link.title = post.title;
    row.querySelector('.hp-recent-post-title').textContent = post.title;
    if (results.length === 1 && post.excerpt) {
      row.classList.add('is-solo');
      const excerpt = document.createElement('span');
      excerpt.className = 'hp-recent-excerpt';
      excerpt.textContent = post.excerpt;
      link.appendChild(excerpt);
    }
    if (post.revisit && trigger) {
      const button = trigger.cloneNode(true);
      button.dataset.revisit = post.revisit;
      button.setAttribute('aria-label', post.title + ' · ' + button.textContent.trim());
      row.appendChild(button);
    } else if (post.next && titles.has(post.next)) {
      const follow = document.createElement('a');
      follow.href = post.next;
      follow.className = 'hp-next-part';
      follow.textContent = isZh ? '系列下篇 →' : 'Next part →';
      follow.title = titles.get(post.next);
      follow.setAttribute('aria-label', follow.textContent + ' ' + follow.title);
      row.appendChild(follow);
    }
    return row;
  }

  function showPage(offset) {
    start = offset;
    const end = Math.min(start + pageSize, results.length);
    list.replaceChildren(...results.slice(start, end).map(rowFor));
    const total = results.length;
    const count = isZh ? total + ' 篇文章' : total + (total === 1 ? ' post' : ' posts');
    meta.textContent = total > pageSize ? (start + 1) + '–' + end + ' / ' + total : count;
    prev.disabled = start === 0;
    next.disabled = end >= results.length;
    prev.hidden = next.hidden = results.length <= pageSize;
  }

  function filter(period, title = period) {
    const month = period.includes('-');
    section.querySelector('.hp-heatmap-grid').classList.toggle('is-filtered', month);
    section.querySelectorAll('[data-month]').forEach(button => {
      button.setAttribute('aria-pressed', String(button.dataset.month === period));
    });
    section.querySelectorAll('.hp-heat-cell[data-date]').forEach(cell => {
      cell.classList.toggle('is-muted', month && !cell.dataset.date.startsWith(period));
    });
    if (!pageSize) return;
    // Keep the calendar in place on phones, even for a short month.
    if (period && !panel.style.minHeight) panel.style.minHeight = panel.offsetHeight + 'px';
    pager.hidden = !period;
    list.classList.toggle('is-filtered', !!period);
    if (!period) {
      list.replaceChildren(...initial);
      panel.style.removeProperty('min-height');
      [label.textContent, meta.textContent] = original;
      return;
    }
    results = posts.filter(p => p.url && p.date.startsWith(period));
    label.textContent = title;
    showPage(0);
  }

  function monthButton(year, month) {
    const date = new Date(year, month, 1);
    const key = year + '-' + String(month + 1).padStart(2, '0');
    const name = monthYear.format(date);
    const button = document.createElement('button');
    button.type = 'button';
    button.dataset.month = key;
    button.textContent = monthName.format(date);
    button.disabled = !pageSize || !publishedMonths.has(key);
    button.setAttribute('aria-label', name);
    button.setAttribute('aria-controls', list.id);
    button.setAttribute('aria-pressed', 'false');
    button.addEventListener('click', () => {
      if (button.getAttribute('aria-pressed') === 'true') filter(String(year));
      else filter(key, name);
    });
    return button;
  }

  prev.addEventListener('click', () => showPage(start - pageSize));
  next.addEventListener('click', () => showPage(start + pageSize));
  pager.querySelector('[data-latest]').addEventListener('click', () => {
    resetYear();
    list.querySelector('a')?.focus({ preventScroll: true });
  });
  return { filter, monthButton };
}
