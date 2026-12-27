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
    if (post.next && titles.has(post.next)) {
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
