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
  // Some HTTP/2 connections hand their last streams to low priority
  // images before the workspace even gets a request slot. Keep that
  // whole batch off the wire until the entry modules and both blocking
  // styles are available. A cached link that already fired, or a failed
  // request, can still take the renderer's normal import path.
  const modules = [config.workspace, config.module, config.vendor, renderer].filter(Boolean);
  const styles = document.querySelectorAll('link[data-space-style]');
  let remaining = modules.length + styles.length;
  function arrived() {
    if (--remaining === 0) source.startRoomImages?.();
  }
  for (const style of styles) style.addEventListener('load', arrived, {once:true});
  for (const href of modules) {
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
    link.addEventListener('load', arrived, {once:true});
    link.href = href;
    document.head.append(link);
  }
  // Get the saved view into the queue before the room's material maps.
  const vista=theme==='jiangnan'?config.vista:config.terraces?.[theme];
  function image(href, priority) {
    const link = document.createElement('link');
    link.rel = 'preload';
    link.as = 'image';
    link.href = href;
    link.crossOrigin = 'anonymous';
    link.fetchPriority = priority;
    document.head.append(link);
  }
  source.startRoomImages = () => {
    delete source.startRoomImages;
    if (vista) image(vista, 'high');
    source.warmMaterials?.(theme);
  };

  // TextureLoader would otherwise start these only after the renderer
  // imports and builds the room. Keep the colour and relief of the desk
  // and floor together, behind the engine and styles in the fetch queue.
  const connection = window.navigator?.connection;
  if (!config.materialRoot || connection?.saveData || /2g|3g/.test(connection?.effectiveType)) return;
  // Sample the five procedural boards in parallel with the initial transfer.
  // The renderer takes whatever is ready without awaiting the worker. Expire
  // unclaimed buffers on a stalled startup or an abandoned room choice.
  if (config.boards && window.Worker) {
    source.warmBoards = () => {
      if (document.hidden || window.navigator?.onLine === false) return;
      delete source.warmBoards;
      // The tiny local program travels with the HTML. On a congested
      // connection a separate script often arrives after scene construction.
      let worker, url;
      try {
        url = URL.createObjectURL(new Blob([config.boards], {type:'text/javascript'}));
        worker = new Worker(url);
      } catch {
        if (url) URL.revokeObjectURL(url);
        return;
      }
      const samples = [];
      const expiry = setTimeout(discard, 30000);
      function discard() {
        window.removeEventListener('pagehide', discard);
        clearTimeout(expiry);
        delete source.takeBoards;
        worker.onmessage = worker.onerror = null;
        worker.terminate();
        URL.revokeObjectURL(url);
      }
      window.addEventListener('pagehide', discard, {once:true});
      worker.onmessage = event => samples.push(event.data);
      worker.onerror = event => { event.preventDefault(); discard(); };
      source.takeBoards = () => { discard(); return samples; };
    };
    if (theme === 'jiangnan') source.warmBoards();
  }
  // Both terraces share the same set. Only warm the other set on intent.
  const warmed = new Set();
  source.warmMaterials = id => {
    const study = id === 'jiangnan';
    if (warmed.has(study)) return;
    warmed.add(study);
    const base = config.materialRoot + (study ? 'materials-v1/' : 'interiors-v1/');
    const floor = study ? 'wood_floor_grain' : 'wood_floor';
    for (const wood of ['wood_table_001', floor]) {
      for (const channel of ['normal', 'roughness', 'color']) {
        image(base + wood + '-' + channel + '.jpg', 'low');
      }
    }
    if (study && id === theme) {
      for (const surface of ['painted_plaster_wall', 'rock_boulder_dry']) {
        image(base + surface + '-color.jpg', 'low');
      }
    }
  };
})();
