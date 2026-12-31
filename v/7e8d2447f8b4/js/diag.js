// Facts about this phone and this place, as text that can be copied.
import { ios, appView, inClaude, framed, canLive, downloads, webkit, facts } from './env.js';
import { works } from './store.js';
import { pace } from './pace.js';
const line = [], put = (k, v) => line.push(`${k}：${typeof v === 'boolean' ? v ? '有' : '沒有' : v}`), safe = async (k, f) => { try { put(k, await Promise.race([f(), new Promise((_, n) => setTimeout(() => n(new Error('逾時')), 6000))])); } catch (e) { put(k, `✕ ${e?.name || ''} ${e?.message || e}`.slice(0, 90)); } };
/** Errors of this visit, newest last. */
export const trouble = globalThis.hpTrouble ||= [];
export async function report() {
  line.length = 0; put('瀏覽器', navigator.userAgent); put('環境', [ios && 'iOS', webkit && 'WebKit', appView && 'App 內', framed && '內嵌', inClaude && 'Claude'].filter(Boolean).join('、') || '一般網頁'); put('位置', location.origin); put('畫面', `${innerWidth} × ${innerHeight} @${devicePixelRatio}`);
  put('即時相機', canLive()); put('錄影', ['video/mp4;codecs=avc1', 'video/mp4;codecs=hvc1'].filter(t => globalThis.MediaRecorder?.isTypeSupported(t)).join('、') || '沒有'); if (inClaude) await safe('Claude 存檔', async () => !!await downloads()); put('系統分享', !!navigator.canShare);
  await safe('影片編碼', async () => { if (!globalThis.VideoEncoder) return '沒有'; const out = []; for (const [n, c] of [['Baseline', 'avc1.42e028'], ['Main', 'avc1.4d0028'], ['High', 'avc1.640028']]) out.push(`${n} ${await frames(c)}`); return out.join('、'); });
  await safe('WebGL', async () => { const g = document.createElement('canvas').getContext('webgl2'); if (!g) return '沒有'; const r = `材質 ${g.getParameter(g.MAX_TEXTURE_SIZE)}，半浮點 ${!!(g.getExtension('EXT_color_buffer_float') || g.getExtension('EXT_color_buffer_half_float'))}`; g.getExtension('WEBGL_lose_context')?.loseContext(); return r; });
  await safe('WASM SIMD', async () => WebAssembly.validate(Uint8Array.of(0, 97, 115, 109, 1, 0, 0, 0, 1, 5, 1, 96, 0, 1, 123, 3, 2, 1, 0, 10, 10, 1, 8, 0, 65, 0, 253, 15, 253, 98, 11)));
  if (framed) await safe('第一次造訪', async () => { let t = localStorage.getItem('hp.first'); if (!t) localStorage.setItem('hp.first', t = new Date().toLocaleString('zh-TW')); return t; }); put('作品會留下', works.lasting); await safe('儲存空間', async () => { const e = await navigator.storage.estimate(); return `${Math.round(e.usage / 1e6)} / ${Math.round(e.quota / 1e6)} MB`; });
  if (inClaude) await safe('雲端空間', async () => { const u = await works.usage(); return u ? `${u.files} / ${u.maxFiles} 個檔，${Math.round(u.bytes / 1e6)} / ${Math.round(u.maxBytes / 1e6)} MB` : '沒有使用'; }); for (const [k, v] of Object.entries(facts)) put(k, v); const l = pace.lines(); if (l.length) put('最近幾次', '\n' + l.slice(0, 8).join('\n')); if (trouble.length) put('錯誤', '\n' + trouble.slice(-6).join('\n')); return line.join('\n');
}
/** How many of 6 frames come back from an encoder, and how fast. */
async function frames(codec) {
  const c = new OffscreenCanvas(720, 960), g = c.getContext('2d'); let n = 0, bad = ''; const t = performance.now(), e = new VideoEncoder({ output: () => n++, error: x => { bad = x.name; } }); try { e.configure({ codec, width: 720, height: 960, bitrate: 6e6, framerate: 30 }); } catch { return '不支援'; }
  for (let i = 0; i < 6; i++) { g.fillStyle = `hsl(${i * 60} 60% 50%)`; g.fillRect(0, 0, 720, 960); const f = new VideoFrame(c, { timestamp: i * 33333 }); e.encode(f, { keyFrame: !i }); f.close(); } await Promise.race([e.flush().catch(() => {}), new Promise(r => setTimeout(r, 1500))]); try { e.close(); } catch { /* failed already */ } return bad || `${n}/6 ${Math.round(performance.now() - t)}ms`;
}
