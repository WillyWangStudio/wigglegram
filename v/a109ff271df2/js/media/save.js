// The only place that knows how a finished file reaches the phone.
import { inClaude, downloads, canShare, ios, insideOf, standalone } from '../env.js';
export class SaveError extends Error { /** code: 'refused' (this view cannot save) | 'outside' (nor can any other in the small browser of another app) | 'again' (the tap did not count) | 'busy' | 'size' */ constructor(code, cause) { super(code, { cause }); this.code = code; } }
const two = n => String(n).padStart(2, '0');
export const fileName = (ext, d = new Date()) => `huangpian-${d.getFullYear()}${two(d.getMonth() + 1)}${two(d.getDate())}-${two(d.getHours())}${two(d.getMinutes())}${two(d.getSeconds())}.${ext}`;
/** What pressing "save" will do here: 'sheet' (the share sheet of iOS has 儲存影片 in it) or 'download'. Those of Android and of computers have no such line: there a file is downloaded, and passed on with a button of its own. */
export const way = file => inClaude || (ios && canShare(file)) ? 'sheet' : 'download';
/**
 * Hand a File over. Call it directly in the handler of a tap, with the finished file: the share sheet needs that tap.
 * Resolves to 'saved' | 'shared' | 'downloaded' | 'declined'.
 */
let lost = 0; export async function deliver(file) {
  if (inClaude) {
    const d = await downloads();
    if (d) try { await d.save({ filename: file.name, data: file }); return 'saved'; } catch (e) { if (e?.code === 'declined') return 'declined'; if (e?.code === 'rate_limited') throw new SaveError('busy', e); if (e?.code === 'too_large') throw new SaveError('size', e); throw new SaveError('refused', e); }
  }
  if (way(file) === 'sheet' && canShare(file)) try { const r = await share(file); lost = 0; return r; } catch (e) {
    if (e.code === 'busy') throw e; if (e.cause?.name === 'NotAllowedError' && !lost++) throw new SaveError('again', e); // Safari 27.0 to 27.2 at times throws a good tap away
    if (standalone) throw new SaveError('refused', e); // a download opens a page there that has no way back
  } // anything else: try an ordinary download
  if (insideOf !== null) throw new SaveError('outside');
  const url = URL.createObjectURL(file), a = Object.assign(document.createElement('a'), { href: url, download: file.name }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 60000); if (inClaude) throw new SaveError('refused'); return 'downloaded';
}
/** The phone's own share sheet, straight from a tap too. -> 'shared' | 'declined' */
export async function share(file) { try { await navigator.share({ files: [file] }); return 'shared'; } catch (e) { if (e?.name === 'AbortError') return 'declined'; throw new SaveError(e?.name === 'InvalidStateError' ? 'busy' : 'refused', e); } }
