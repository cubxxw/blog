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
    if (['jiangnan', 'coast', 'mountain'].includes(saved)) theme = saved;
  } catch {}
  if (source.dataset) source.dataset.loadingRoom = theme;
  const renderer = theme === 'jiangnan' ? config.jiangnan : config.spatial;
  // An interrupted connection can take several streams down at once. Start
  // the same single retry used by importRoomModule while CSS is recovering.
  // A preload does not execute either the renderer or the workspace.
  function recover(href, integrity) {
    if (window.navigator?.onLine === false) return;
    const retry = document.createElement('link');
    retry.rel = 'modulepreload';
    retry.fetchPriority = 'high';
    if (integrity) retry.integrity = integrity;
    retry.href = href;
    document.head.append(retry);
  }
  for (const href of [config.workspace, config.module, config.vendor, renderer]) {
    if (!href) continue;
    const link = document.createElement('link');
    link.rel = 'modulepreload';
    link.fetchPriority = 'high';
    if (href === config.workspace && source.dataset?.workspaceIntegrity) {
      link.integrity = source.dataset.workspaceIntegrity;
      link.onerror = () => recover(href + '?retry=1', link.integrity);
      // Only failure of the executable module can start its replacement.
      // A failed preload alone must never mount a second desktop.
      const replace = event => {
        const script = event.target;
        if (script?.tagName !== 'SCRIPT' || script.getAttribute('src') !== href || script.integrity !== link.integrity) return;
        document.removeEventListener('error', replace, true);
        if (window.navigator?.onLine === false) return;
        const retry = document.createElement('script');
        retry.type = 'module';
        retry.integrity = link.integrity;
        retry.src = href + '?retry=1';
        document.head.append(retry);
      };
      document.addEventListener('error', replace, true);
      window.addEventListener('load', () => document.removeEventListener('error', replace, true), {once:true});
    }
    if (href === config.vendor) {
      link.onload = () => { source.dataset.engineState = 'ready'; };
      link.onerror = () => {
        source.dataset.engineState = 'failed';
        recover(href + '?retry=1');
        if (renderer) recover(renderer + '?retry=engine');
      };
    } else if (href === config.module) {
      link.onerror = () => recover(href + '?retry=1');
    }
    link.href = href;
    document.head.append(link);
  }
  // Get the saved view into the queue before the room's material maps.
  const vista=theme==='jiangnan'?config.vista:config.terraces?.[theme];
  if(vista){
    const link=document.createElement('link');link.rel='preload';link.as='image';
    link.href=vista;link.crossOrigin='anonymous';link.fetchPriority='high';document.head.append(link);
  }
})();
