// How much memory the page holds in WebKitGTK while the phone's camera would be open, and when a photo is developed.
// node bench/memory.mjs [base] [photos in a row]
import path from 'node:path'; import fs from 'node:fs'; import { execSync } from 'node:child_process'; const base = process.argv[2] ? path.resolve(process.argv[2]) : path.resolve(import.meta.dirname, '..'), rounds = +(process.argv[3] || 2);
const { serve } = await import(path.join(base, 'tests/lib.mjs')), { webkit, wait, scratchUrl } = await import(path.join(base, 'tests/wk.mjs')), S = '/tmp/huangpian', s = await serve({ base }), w = await webkit({ script: 100000 });
const kids = pid => { const all = execSync('ps -eo pid,ppid,args --no-headers').toString().trim().split('\n').map(l => l.trim().split(/\s+/)), out = [], walk = p => { for (const [id, pp, ...a] of all) if (+pp === p) { out.push([+id, a.join(' ')]); walk(+id); } }; walk(pid); return out; };
const read = pid => { try { return +(/^Anonymous:\s+(\d+)/m.exec(fs.readFileSync(`/proc/${pid}/smaps_rollup`, 'utf8'))?.[1] || 0) / 1024; } catch { return 0; } };
const now = kind => Math.round(Math.max(0, ...kids(process.pid).filter(p => p[1].includes(kind)).map(p => read(p[0])))), both = () => `page ${now('WebKitWebProcess')} MB, network process ${now('WebKitNetworkProcess')} MB`;
let peak = 0, on = true; (async () => { while (on) { peak = Math.max(peak, now('WebKitWebProcess')); await wait(120); } })();
await w.go(s.url + '/site/#mode-one'); await w.until("return !!document.querySelector('.shoot .film')", 20000); await wait(3000); console.log('page open            ', both());
await w.prepare([]); await w.js(`HTMLInputElement.prototype.click = function () { if (this.type === 'file') window.__input = this; };`);
for (let r = 0; r < rounds; r++) {
  peak = 0; await w.js("document.querySelector('.shutter').click()"); await wait(r ? 2500 : 6000); console.log(`camera open, photo ${r + 1}  `, both(), '  highest', peak);
  const url = s.url + scratchUrl(`${S}/pics/v${1 + r % 4}.jpg`); peak = 0; await w.later(`const b = await (await fetch(a[0])).blob(), d = new DataTransfer(); d.items.add(new File([b], 'image.jpg', { type: 'image/jpeg' })); __input.files = d.files; window.__t = performance.now(); __input.dispatchEvent(new Event('change', { bubbles: true }));`, url);
  const ms = await w.later(`const { app } = await import(new URL('js/app.js', location.href).href), st = app.stage; while (!(document.querySelector('.edit') && st.player.n > 1 && st.wait.hidden && !st.pending)) await new Promise(r => setTimeout(r, 25)); return Math.round(performance.now() - __t);`); console.log(`moves after ${ms} ms     `, both(), '  highest', peak);
  await wait(3000); console.log('3 s later            ', both()); await w.js("document.querySelector('.edit .bar .tool').click()"); await w.until("return !!document.querySelector('.shoot .film')", 9000); await wait(1200); console.log('back at the camera   ', both());
}
console.log('errors', JSON.stringify(await w.errors())); on = false; await w.quit(); s.close();
