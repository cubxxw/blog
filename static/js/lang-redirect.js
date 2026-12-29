// Inline only in the English home head. Keep explicit choices and deep links.
(function () {
  'use strict';
  if (location.pathname !== '/' && location.pathname !== '/index.html') return;
  // An embedded home already follows its room's explicit language.
  // Preparing it must never change the visitor's browser preference.
  if (globalThis.frameElement?.closest('.space-listening-page')) return;
  var key = 'lang-preference';
  try {
    if (localStorage.getItem(key)) return;
  } catch (_) {
    // With storage blocked an automatic redirect would trap readers in Chinese.
    return;
  }
  var language = /^zh(?:-|$)/i.test(navigator.language || '') ? 'zh' : 'en';
  try {
    localStorage.setItem(key, language);
  } catch (_) {
    return;
  }
  if (language === 'zh') location.replace('/zh/' + location.search + location.hash);
})();
