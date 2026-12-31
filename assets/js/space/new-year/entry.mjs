// This small entry point belongs to the café. Only a deliberate visit to
// the window downloads its renderer and illustrations.
export function bindNewYear(root, { zh, quiet, signal }) {
  const invite = root.querySelector('[data-ny-invite]');
  const dialog = root.querySelector('#jiangnan-new-year');
  if (!invite || !dialog) return;
  const stage = dialog.querySelector('[data-ny-stage]');
  const status = dialog.querySelector('[data-ny-status]');
  const back = dialog.querySelector('[data-ny-back]');
  let visit = null;
  function end() {
    if (!visit) return;
    visit.abort();
    visit = null;
    stage.replaceChildren();
    status.textContent = '';
    if (dialog.open) dialog.close();
    if (invite.isConnected) invite.focus({ preventScroll: true });
  }
  async function open() {
    if (visit || dialog.open) return;
    const current = (visit = new AbortController());
    status.textContent = zh ? '正在点灯…' : 'Lighting the window…';
    dialog.showModal();
    try {
      const { mountShow } = await import(dialog.dataset.module);
      if (current.signal.aborted) return;
      await mountShow(stage, dialog.dataset, { zh, quiet: quiet(), signal: current.signal });
      if (!current.signal.aborted) status.textContent = '';
    } catch {
      if (current.signal.aborted) return;
      current.abort();
      stage.replaceChildren();
      status.textContent = zh
        ? '窗景没有载入，请回到书房再试一次。'
        : 'The window could not load. Return to the study and try again.';
    }
  }
  invite.addEventListener('click', open, { signal });
  back.addEventListener('click', end, { signal });
  dialog.addEventListener(
    'cancel',
    (event) => {
      event.preventDefault();
      end();
    },
    { signal }
  );
  dialog.addEventListener(
    'close',
    () => {
      if (!dialog.open) end();
    },
    { signal }
  );
  signal.addEventListener('abort', end, { once: true });
  return {
    end,
    get open() {
      return dialog.open;
    },
  };
}
