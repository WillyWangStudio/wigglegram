// The roll: everything that was shot, still undeveloped in the sense that its film can be changed at any time.
import { h, svg, flip, toast } from './dom.js';
import { canister } from './canister.js';
import { sheet, confirm } from './sheet.js';
import { shelf } from './shelf.js';
import { app, films, sets, mine, load, loaded, whole, say } from '../app.js';
import { works, trace, settings } from '../store.js';
import { geometry } from '../film/frame.js';
import { privacySheet } from './privacy.js';
import { inClaude } from '../env.js';
const when = t => { const d = new Date(t), n = new Date(), day = d.toDateString() === n.toDateString() ? '今天' : `${d.getMonth() + 1}/${d.getDate()}`; return `${day} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };
const size = n => n < 1e6 ? Math.round(n / 1000) + ' KB' : n < 1e9 ? Math.round(n / 1e6) + ' MB' : (n / 1e9).toFixed(1) + ' GB';
let used = null; // of the account's space, as it was last said
const KIND = { video: '影片', photos: '多張', single: '單張' };
/** open(work): show it in the editor. first(): works are gone or look different. clear(): make the stage free. closed(): the sheet has gone. */
export function rollSheet({ open, first, clear, closed }) {
  let list = [], picked = null, running = false, gone = false, taps = 0; const urls = [], grid = h('div.grid'), info = h('div'), foot = h('div.foot', { hidden: true }), select = h('button.btn.small', { type: 'button', onclick: () => { picked = picked ? null : new Set(); draw(); } }, '選取');
  const ui = sheet('底片匣', () => [info, grid, foot], { cls: '.full', onclose: () => { gone = true; off(); urls.forEach(u => URL.revokeObjectURL(u)); closed(); } }), off = works.watch(all => { if (all || (!picked && !running && !works.sending())) read(); else if (list.length && !picked && !running) draw(); }); ui.querySelector('header h2').after(select);
  const shape = w => { const g = geometry(whole(w.edit).layout, w.w / w.h, 1080); return g.width / g.height; };
  const face = w => { const b = h('button.work', { type: 'button', 'aria-label': `${when(w.created)} ${loaded(whole(w.edit)).name}`, 'aria-pressed': picked ? picked.has(w.id) : null, onclick: () => press(w, b) }, h('div.pic'), h('div', h('b', loaded(whole(w.edit)).name), ...[when(w.created), KIND[w.kind], trace.holds(w.id) && '不留底', works.saving(w.id) ? '存檔中' : works.left(w) ? '帳號裡已經刪了' : works.keeps() && works.lacks(w) && '還沒存'].filter(Boolean).map((t, i, all) => h('span.bit', t + (i < all.length - 1 ? '・' : ''))))); if (w.thumb) { const u = typeof w.thumb === 'string' ? w.thumb : URL.createObjectURL(w.thumb); if (typeof w.thumb !== 'string') urls.push(u); b.firstChild.append(flip(u, shape(w), .75)); } else b.firstChild.append(svg(canister(loaded(whole(w.edit)).can))); return b; };
  async function press(w, b) {
    if (running) return toast('還在沖洗，等一下就好。');
    if (picked) { picked.has(w.id) ? picked.delete(w.id) : picked.add(w.id); b.setAttribute('aria-pressed', picked.has(w.id)); return bottom(); }
    b.disabled = true; const tap = ++taps, full = await works.load(w.id).catch(() => 0); if (gone || tap !== taps) return void (b.disabled = false); /* closed meanwhile, or another one was tapped */ if (!full?.frames?.length) { b.disabled = false; return toast(full === 0 ? '現在讀不到這一張。確認網路，再按一次。' : '這一張讀不出來了。', 4000); } ui.shut(); full.thumb = w.thumb; full.edit = whole(full.edit); open(full);
  }
  function bottom() { foot.hidden = !picked; if (!picked) return; const n = picked.size; foot.replaceChildren(h('button.btn', { type: 'button', disabled: !n, onclick: change }, `換底片${n ? `（${n}）` : ''}`), h('button.btn.danger', { type: 'button', disabled: !n, onclick: remove }, '刪除')); }
  async function remove() { const n = picked.size; if (!await confirm(`刪掉 ${n} 張？`, '刪掉就救不回來了。已經存到相簿的影片和 GIF 不受影響。', '刪掉', true)) return; const ids = [...picked]; picked = null; list = list.filter(w => !ids.includes(w.id)); draw(); const how = await works.remove(ids, (k, n) => toast(`刪第 ${k} / ${n} 張`, 20000)).catch(() => ids.map(() => 'here')), of = x => how.filter(y => y === x).length, stuck = of('here'), left = of(false), maybe = of('maybe'); await read(); first(); toast(stuck ? `${stuck} 張沒有刪掉，這個瀏覽器現在不讓我刪。關掉其他開著晃片的分頁，再刪一次。` : left ? `${left} 張還在你的 Claude 帳號裡。網路好了會自動刪掉，先別關掉網頁。` : maybe ? `刪掉 ${n} 張了。你的 Claude 帳號現在沒有回應，那裡如果也有，連上就會一起刪掉。` : `刪掉 ${n} 張了`, stuck || left || maybe ? 6500 : undefined); }
  function change() {
    sheet('全部換成', close => { const rail = shelf({ onpick: it => { close(); run(it); } }); rail.fill([...mine(), ...films(), ...sets()], ''); return [rail]; });
    const run = async item => {
      if ((item.motion || item.layout) && !await confirm(`${picked.size} 張都套用「${item.name}」？`, '裁切、邊框、日期和晃動會一起換掉，換了不能復原。只想換底片的話，選前面的底片罐。', '套用')) return;
      const ids = [...picked], n = ids.length; let done = 0, bad = 0, end; picked = null; running = true; app.batch = new Promise(r => { end = r; }); draw();
      try {
        await clear?.();
        for (const [i, id] of ids.entries()) {
          if (gone || app.work) break; /* closed, or a new shot is ready and needs the stage */ toast(`沖洗第 ${i + 1} / ${n} 張`, 9000);
          try { const w = await works.load(id); if (gone || app.work) break; /* the same, after a slow net */ w.edit = load(whole(w.edit), item, { shot: w }); if (!await app.stage.open(w, w.edit) && (gone || app.work || !await app.stage.open(w, w.edit))) break; /* overtaken: once more if it was only the finder behind the roll, else it stays as it was */ await app.stage.calm(); /* the words, too */ await works.update(id, { edit: w.edit, thumb: await app.stage.thumb() }); done++; } catch (e) { bad++; console.warn(e); }
        }
        running = false; await read(); if (!app.work) await first();
      } finally { running = false; app.batch = null; end(); }
      toast(done < n ? `換了 ${done} 張，其他 ${n - done} 張沒有動。${bad ? '有的現在讀不到，確認網路再試一次。' : ''}` : `${n} 張都換成「${item.name}」了`, 4000);
    };
  }
  function draw() { shown = sign(); select.textContent = picked ? '完成' : '選取'; select.hidden = !list.length || running; grid.replaceChildren(...list.map(face)); bottom(); }
  const tell = () => info.replaceChildren(...[!list.length && h('p', works.joining() || !asked ? '讀取中…' : works.away() ? '' : '還沒有作品。拍一張，之後隨時回來換底片。'), where()].filter(Boolean)), sign = () => JSON.stringify([works.keeps(), running, !!picked, ...list.map(w => [w.id, w.edit, w.thumb?.size ?? w.thumb, works.saving(w.id), works.stored(w.id)])]); let asked = false, shown = '';
  /** What is known here stands there at once, what the account says comes after it. Drawn anew only when something is different: a tap on a picture that goes away is lost. */
  async function read() { if (!asked) { const l = await works.list(true); if (gone) return; if (!asked) { list = l; tell(); draw(); } } const l = await works.list(); if (gone) return; asked = true; list = l; tell(); if (sign() !== shown) draw(); const u = await works.usage(); if (gone || !u) return; used = u; tell(); }
  /** Where the works are kept, and the switch for the person's own storage. */
  function where() {
    const u = used, on = works.keeps(), lacking = on ? list.filter(works.lacks) : [], open = lacking.filter(works.waits).length, rest = lacking.length - open, bring = () => works.bring((k, n) => toast(`存第 ${k} / ${n} 張`, 20000)).then(all => all && toast('存好了'), e => toast(say(e), 6000)), line = h('p.dim', open ? `有 ${open} 張還沒存進你的 Claude 帳號，先別關掉網頁。` : works.about(), u?.maxBytes ? ` 已用 ${size(u.bytes)}／${size(u.maxBytes)}。` : ''); if (!works.can()) return inClaude ? line : h('p.dim', line.textContent, h('button.link', { type: 'button', onclick: () => privacySheet({ closed: () => read() }) }, '照片去哪了'));
    return h('div', line, rest > 0 && h('p.dim', `有 ${rest} 張只在這個瀏覽器裡。`, h('button.link', { type: 'button', onclick: async e => { e.currentTarget.disabled = true; await bring(); read(); } }, '也存進帳號')), h('button.check', { type: 'button', role: 'checkbox', 'aria-checked': on, onclick: async () => { await works.decide(!on); read(); if (!on) await bring(); else { toast('之後拍的不再存進去。已經存的還在，刪作品時會一起刪掉。', 5000); if (!works.lasting && !await settings.landed('cloud')) toast('這個決定還沒記進你的 Claude 帳號。網路好了會自動補上，先別關掉網頁。', 6500); } read(); } }, '把作品存到我的 Claude 帳號'));
  }
  read(); return ui;
}
