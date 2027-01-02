// Growth uses the first tag for its badge and the first three for the timeline.
export const seriesTags = ['Blog', 'Monthly Notes', 'Personal Reflection'];

export function issue(month) {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) throw new Error(`Invalid issue: ${month}`);
  const [year, number] = month.split('-').map(Number);
  const end = new Date(Date.UTC(year, number, 0));
  const name = end.toLocaleString('en-US', { month: 'long', timeZone: 'UTC' });
  return {
    date: `${month}-${end.getUTCDate()}T23:59:59+08:00`,
    zh: `${year}年${number}月思考笔记`,
    en: `${name} ${year} Thought Notes`,
  };
}

export const noteCount = n => `${n} note${n === 1 ? '' : 's'}`;

export function summary(lang, total, themes) {
  return lang === 'zh'
    ? `**${total} 条笔记 · ${themes} 个主题** · [全部月份](/zh/tags/monthly-notes/)`
    : `**${noteCount(total)} · ${themes} theme${themes === 1 ? '' : 's'}** · [All months](/tags/monthly-notes/)`;
}
