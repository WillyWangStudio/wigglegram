// The page puts itself away in the phone (sw.js), so that it opens at once and without a net, and nothing but its own files is ever asked for. Only at a public address: claude.ai does not allow it, and for its owner
// the page comes from there anyway. Not on localhost, where the tests cut the net on purpose; they use 127.0.0.1 for this.
import { inClaude, framed, wayOut } from './env.js';
// The rules of the public address (vercel.json) let the page reach nothing but its own files. Calls from browser to browser are the one door that they do not cover: the page makes none, so it is taken out.
if (!inClaude) for (const k of ['RTCPeerConnection', 'webkitRTCPeerConnection']) try { delete globalThis[k]; } catch { /* not there */ }
// Nor do they say anything about the page itself being sent to another address, with something hung onto it: a host may answer that with "nothing", and the page stays where it is. So it goes nowhere but over to the phone's own browser.
if (!inClaude) globalThis.navigation?.addEventListener('navigate', e => { const { url } = e.destination; if (e.cancelable && new URL(url).origin !== location.origin && url !== wayOut()) e.preventDefault(); });
const sw = !inClaude && !framed && location.hostname !== 'localhost' ? navigator.serviceWorker : null, V = globalThis.document?.querySelector('meta[name="version"]')?.content;
/** Held as long as the page is open: sw.js asks which there are. -> lets go of it */
const hold = name => new Promise(r => { if (!navigator.locks) return r(() => {}); navigator.locks.request(name, { mode: 'shared' }, () => new Promise(r)).catch(() => r(() => {})); });
/** own: all parts of this page carry its version in their address. So it is with a page that comes out of the phone (sw.js), and with one from a host that has a folder for each version (tests/tree.py) */
const own = /\/v\/\w+\//.test(import.meta.url), phone = own && !!sw?.controller; if (sw && own) hold(V);
/** Does the page come from the phone by now? */
export const atHome = () => !!sw?.controller;
/** calm: settles when the net has nothing better to do. */
export async function settleIn(calm) {
  if (!sw) return; try {
    await calm; const now = await sw.register('sw.js', { updateViaCache: 'none' }); let asked = Date.now();
    document.addEventListener('visibilitychange', () => { if (document.hidden || Date.now() - asked < 3600e3) return; asked = Date.now(); now.update().catch(() => {}); }); // on the Home Screen a page may stay open for days
    if (phone) { now.waiting?.postMessage(['go']); now.active?.postMessage(['tidy', V]); return; }
    const w = now.installing || now.waiting || now.active; await new Promise(r => { const look = () => { if (/activated|redundant/.test(w.state)) r(); }; w.addEventListener('statechange', look); look(); }); if (w.state !== 'activated') return;
    const leave = own ? null : await hold('plain'), c = new MessageChannel(); c.port1.onmessage = e => { if (!e.data) leave?.(); }; w.postMessage(['take', V], [c.port2]); // the first visit: what this page still needs comes from the phone too, if it is of the same version
  } catch (e) { console.warn('offline', e); /* private mode, or no room: it comes from the net each time */ }
}
