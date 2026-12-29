// Fetch the chosen renderer while the HTML is still being parsed. Module
// preloads do not evaluate scene code or create a second WebGL context.
(() => {
  if (window.parent !== window) return;
  const source = document.querySelector('[data-space-world-module]');
  if (!source) return;
  const config = JSON.parse(source.textContent);
  let theme = 'jiangnan';
  try {
    const saved = localStorage.getItem('space:cafe:theme:v2');
    if (['jiangnan', 'zen', 'garden', 'coast', 'mountain', 'lake', 'rain'].includes(saved)) theme = saved;
  } catch {}
  if (source.dataset) source.dataset.loadingRoom = theme;
  for (const href of [config.workspace, config.module, config.vendor, theme === 'jiangnan' ? config.jiangnan : config.spatial]) {
    if (!href) continue;
    const link = document.createElement('link');
    link.rel = 'modulepreload';
    link.fetchPriority = 'high';
    if (href === config.workspace && source.dataset?.workspaceIntegrity) {
      link.integrity = source.dataset.workspaceIntegrity;
    }
    if (href === config.vendor) {
      link.onload = () => { source.dataset.engineState = 'ready'; };
      link.onerror = () => { source.dataset.engineState = 'failed'; };
    }
    link.href = href;
    document.head.append(link);
  }
  if(theme==='jiangnan'&&config.vista){
    const link=document.createElement('link');link.rel='preload';link.as='image';
    link.href=config.vista;link.crossOrigin='anonymous';link.fetchPriority='high';document.head.append(link);
  }
})();
