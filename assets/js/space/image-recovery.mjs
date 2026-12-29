// TextureLoader forwards an <img> error without a status. A new URL keeps a
// failed preload from being reused. The caller owns the single retry budget.
export function imageRetryURL(url,error){
  if(error?.type!=='error'||globalThis.navigator?.onLine===false||/^(data|blob):/i.test(url))return null;
  const src=error.target?.currentSrc||error.target?.src;
  const status=src&&globalThis.performance?.getEntriesByName?.(src)?.at(-1)?.responseStatus;
  if(status>=400&&status<500&&status!==408)return null;
  return url+(url.includes('?')?'&':'?')+'retry=1';
}
