// The phone's own camera and photo library, through a file input.
import { bare } from './bare.js';
import { photo, toJpeg } from '../develop.js';
let input = null, done = null;
/**
 * Open the camera (capture) or the library. Call it directly in the handler of a tap: after anything asynchronous iOS drops it silently.
 * Resolves to an array of Files, empty when the person went back.
 */
export function pick({ accept, capture = false, multiple = false }) {
  if (!input) { input = Object.assign(document.createElement('input'), { type: 'file', className: 'gone', tabIndex: -1, autocomplete: 'off' /* else Chrome writes the name and the folder of the file down, for its next start */ }); input.setAttribute('aria-hidden', 'true'); input.addEventListener('change', () => finish([...input.files])); input.addEventListener('cancel', () => finish([])); document.body.append(input); }
  finish([]); input.value = ''; input.accept = accept; input.multiple = multiple; capture ? input.setAttribute('capture', 'environment') : input.removeAttribute('capture');
  return new Promise(r => { done = r; input.click(); });
}
/** The files have been read: the field does not keep them, for they are as the camera made them. Not while it is open for others. */
export const letGo = () => { if (input && !done) input.value = ''; };
const finish = files => { const f = done; done = null; f?.(files); };
export const isVideo = f => /^video\//.test(f.type) || /\.(mov|mp4|m4v|3gp|webm)$/i.test(f.name || '');
/** The picture now, before iOS takes its temporary file away, and nothing but the picture: place, time and kind of phone do not come in. */
export async function keepBytes(f) {
  try {
    const b = new Uint8Array(await f.arrayBuffer()); let p = bare(b); if (!p) { const c = await photo(new Blob([b], { type: f.type })); p = await toJpeg(c, c.width, c.height, .95); c.width = c.height = 1; } // not a JPEG: drawn once
    return new File([p], 'photo.jpg', { type: 'image/jpeg' });
  } catch (e) { throw e.code === 'huge' ? e : Object.assign(new Error('read'), { code: 'read', cause: e }); }
}
