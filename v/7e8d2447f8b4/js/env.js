// Where are we, and what does this place allow? Nothing here asks the person for anything.
/** What the last clip and the last video were like, for the page of facts in the help. */
export const facts = {};
/** The same in numbers, for the stopwatch (pace.js). */
export const times = {};
const ua = navigator.userAgent, touchMac = /Macintosh/.test(ua) && navigator.maxTouchPoints > 1;
export const ios = /iPhone|iPad|iPod/.test(ua) || touchMac;
export const webkit = ios || (/AppleWebKit/.test(ua) && !/Chrome|Chromium|Android/.test(ua));
export const framed = (() => { try { return self !== top; } catch { return true; } })();
export const inClaude = !!globalThis.claude?.use;                          // the page runs as a claude.ai artifact
/** Opened from the Home Screen, as an app of its own. */
export const standalone = navigator.standalone === true || !!globalThis.matchMedia?.('(display-mode: standalone)').matches;
export const appView = ios && !/Safari\//.test(ua) && !standalone;          // a web view inside an app (the Claude app): no live camera there
/** The app in whose own small browser a link to the public page was opened, '' for one that does not say its name, null when it is a real browser. What is downloaded in such a one goes nowhere, and many have no service worker.
 *  Some of them say "Safari" too, so first by name. Apple's own Safari sheet, which other apps open, cannot be told from Safari, and need not be. */
export const insideOf = inClaude || standalone ? null : [['LINE', /\bLine\//], ['Messenger', /MessengerForiOS|FB_IAB\/(MESSENGER|Orca)/i], ['Threads', /Barcelona/], ['Instagram', /Instagram/], ['Facebook', /FBA[NV]|FB_IAB|FBIOS/], ['X', /Twitter/], ['TikTok', /musical_ly|Bytedance|TikTok/i], ['LinkedIn', /LinkedInApp/], ['Snapchat', /Snapchat/], ['微信', /MicroMessenger/], ['', /; wv\)/]].find(a => a[1].test(ua))?.[0] ?? (appView ? '' : null);
/** The address of the page, without what hangs onto it. */
export const plain = () => location.origin + location.pathname;
/** Out of the small browser of another app into the phone's own. LINE has a documented way, the others are known from trying (github.com/shalanah/inapp-debugger). '': there is none, only the app's own menu.
 *  offline.js lets the page go nowhere else, and vercel.json (Connection-Allowlist) names the one for Android: there it must be the address of this page. */
export function wayOut(url = plain()) {
  if (insideOf === 'LINE') return url + '?openExternalBrowser=1'; if (/^(X|TikTok|Snapchat|微信)$/.test(insideOf)) return ''; if (!ios) return `intent://${url.replace(/^\w+:\/\//, '')}#Intent;scheme=https;end`;
  const own = { Instagram: 'instagram', Threads: 'barcelona', Messenger: 'fb-messenger' }[insideOf]; return own ? `${own}://extbrowser/?url=${encodeURIComponent(url)}` : 'x-safari-' + url;
}
/** What the person calls the thing in front of them. */
export const DEVICE = /iPad/.test(ua) || touchMac ? '這台 iPad ' : ios ? '這支 iPhone ' : /Android/.test(ua) ? '這支手機' : '這台電腦';
/** The same as a bare noun: what is saved goes to the … */
export const PHONE = /iPad/.test(ua) || touchMac ? '平板' : ios || /Android/.test(ua) ? '手機' : '電腦';
/** What is moved sideways while shooting: whoever sits at a computer does that with a phone. */
export const HAND = PHONE === '平板' ? '平板' : '手機', HELD = PHONE === '平板' ? '整台平板' : '整支手機';
/** For sentences about what Apple's system does. Only where `ios` is true. */
export const MAKE = PHONE === '平板' ? 'iPad' : 'iPhone';
export const canLive = () => !appView && !!navigator.mediaDevices?.getUserMedia && isSecureContext;
/** claude.ai knows whether this view hands the camera to the page: 'unavailable' means it never does. null: nobody can say. */
export const cameraState = async () => { try { return await (await globalThis.claude?.use?.('permissions'))?.state?.('camera') ?? null; } catch { return null; } };
let save; const asked = inClaude ? Promise.resolve().then(() => globalThis.claude.use('downloads')).then(d => save = d, () => save = null) : Promise.resolve(save = null);
/** The artifact's own way to hand out a file, or null. It may answer late, so it is asked for when the page starts. */
export const downloads = () => save !== undefined ? Promise.resolve(save) : Promise.race([asked, new Promise(r => setTimeout(() => r(null), 12000))]);
/** Some answers never come: iOS has put the page to sleep, for one. So every question to the account has an end, after ms. When the page is on screen again, what hangs gets a few seconds more and no longer (hanging). patient: not that, for a file may
 *  rightly take long. The last seconds are counted apart: after a sleep the time is up at once, and the answer may be just behind it. */
export const hanging = new Set();
export const limit = (p, ms = 60000, patient = false) => { let t; const last = Math.min(ms, 5000); let soon; return Promise.race([p, new Promise((_, no) => { const end = () => no(new Error('no answer')); soon = () => { clearTimeout(t); t = setTimeout(end, last); }; t = setTimeout(soon, ms - last); if (!patient) hanging.add(soon); })]).finally(() => { clearTimeout(t); hanging.delete(soon); }); };
/** Can this browser share a file of this type (iOS: "Save Video" to Photos)? */
export const canShare = file => { try { return !inClaude && !!navigator.canShare?.({ files: [file] }); } catch { return false; } };
/** The small browser of another app, and without a share sheet for files: nothing can be saved here at all. */
export const stuck = insideOf !== null && !canShare(new File(['x'], 'a.mp4', { type: 'video/mp4' }));
