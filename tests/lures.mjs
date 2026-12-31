// Files that say they are a photo or a film and are not: a browser that is handed one of these goes to the address in it. lures(address, clip) -> [[what, mode, name, type, bytes]]
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { execFileSync } from 'node:child_process';
/** The film with its index at the end, as a phone writes it (the one of pictures.sh has it at the front) */
const late = clip => { const f = path.join(os.tmpdir(), `late-${process.pid}.mp4`); execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', clip, '-c', 'copy', f]); try { return fs.readFileSync(f); } finally { fs.unlinkSync(f); } };
const box = (type, ...parts) => { const b = Buffer.concat(parts.map(p => Buffer.isBuffer(p) ? p : Buffer.from(p))), h = Buffer.alloc(8); h.writeUInt32BE(b.length + 8); h.write(type, 4, 'latin1'); return Buffer.concat([h, b]); }, nil = n => Buffer.alloc(n), u32 = n => { const b = nil(4); b.writeUInt32BE(n); return b; }, u64 = n => { const b = nil(8); b.writeBigUInt64BE(BigInt(n)); return b; };
/** The same box with its length in 64 bits, which hides what is in it from whoever reads only the short one */
const big = (type, ...parts) => { const b = Buffer.concat(parts.map(p => Buffer.isBuffer(p) ? p : Buffer.from(p))); return Buffer.concat([u32(1), Buffer.from(type, 'latin1'), u64(b.length + 16), b]); };
/** The boxes of a piece of a film: [type, start, end] */
const boxes = (b, from = 0, to = b.length) => { const out = []; for (let p = from; p + 8 <= to;) { let n = b.readUInt32BE(p); if (n === 1) n = Number(b.readBigUInt64BE(p + 8)); if (!n) n = to - p; if (n < 8) break; out.push([b.toString('latin1', p + 4, p + 8), p, p + n]); p += n; } return out; };
/** An index that is only an address */
const only = a => box('rmra', box('rmda', box('rdrf', nil(4), 'url ', u32(a.length + 1), a + '\0')));
/** What is in the index of this film, but it says that the pictures lie at this address. ref: said another way */
function within(film, address, ref = box('url ', u32(0), address + '\0')) {
  const url = ref, into = (b, path) => { const [name, ...rest] = path; return Buffer.concat(boxes(b).map(([t, p, q]) => t !== name ? b.subarray(p, q) : rest.length ? box(t, into(b.subarray(p + 8, q), rest)) : box(t, b.subarray(p + 8, p + 12), u32(1), url))); };
  const top = boxes(film); if (top.findIndex(b => b[0] === 'moov') < top.findIndex(b => b[0] === 'mdat')) throw new Error('needs a film with its index at the end'); const [, p, q] = top.find(b => b[0] === 'moov'); return into(film.subarray(p + 8, q), ['trak', 'mdia', 'minf', 'dinf', 'dref']);
}
/** A box whose length no camera writes: whoever takes it at its word goes on in the middle of it */
const odd = n => Buffer.concat([u32(n), Buffer.from('free')]).subarray(0, n);
/** The film without its index */
const body = film => Buffer.concat(boxes(film).filter(b => b[0] !== 'moov').map(([, p, q]) => film.subarray(p, q)));
export function lures(at, clip) {
  const list = `#EXTM3U\n#EXT-X-VERSION:3\n#EXT-X-TARGETDURATION:4\n#EXTINF:4,\n${at}/list.ts\n#EXT-X-ENDLIST\n`, lists = `#EXTM3U\n#EXT-X-STREAM-INF:BANDWIDTH=900000,RESOLUTION=640x360\n${at}/lists.m3u8\n`, film = late(clip), head = box('ftyp', 'qt  ', nil(4), 'qt  ');
  const drawing = `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="800" height="600" onload="window.__ran=1;fetch('${at}/drawing-load')"><style>@import url(${at}/drawing-style); rect{fill:url(${at}/drawing-fill#a)}</style><rect width="800" height="600"/><image href="${at}/drawing-picture" xlink:href="${at}/drawing-picture2" width="90" height="90"/><script>window.__ran=1;fetch('${at}/drawing-script')</script><foreignObject width="200" height="200"><iframe xmlns="http://www.w3.org/1999/xhtml" src="${at}/drawing-frame"/></foreignObject></svg>`;
  return [
    ['a playlist', '影片', 'IMG_1.MOV', 'video/quicktime', Buffer.from(list)], ['a playlist that says so', '影片', 'a.m3u8', 'application/vnd.apple.mpegurl', Buffer.from(list)], ['a list of playlists', '影片', 'a.mp4', 'video/mp4', Buffer.from(lists)],
    ...[['a film that is only an address', [head, box('moov', only(at + '/pointer.mov'))]], ['the same, its length in 64 bits', [head, big('moov', only(at + '/pointer64.mov'))]], ['the same behind a long box', [head, box('moov', big('free', nil(8)), only(at + '/pointerfree.mov'))]], ['the same behind a whole film', [film, box('moov', only(at + '/second.mov'))]], ['the same behind a box of length 7', [head, odd(7), box('moov', only(at + '/pointer7.mov'))]], ['the same behind a film and a box of length 4', [film, odd(4), box('moov', only(at + '/second4.mov'))]]].map(([what, b]) => [what, '影片', 'IMG_2.MOV', 'video/quicktime', Buffer.concat(b)]),
    ...[['a film whose pictures lie elsewhere', box('moov', within(film, at + '/pointed.mp4'))], ['the same, its length in 64 bits', big('moov', within(film, at + '/pointed64.mp4'))], ['the same behind a long box', box('moov', big('free', nil(8)), within(film, at + '/pointedfree.mp4'))], ['the same behind a box of length 7', Buffer.concat([odd(7), box('moov', within(film, at + '/pointed7.mp4'))])], ['one that says it as a file of another computer', box('moov', within(film, '', box('alis', u32(0), nil(4), at + '/alis\0')))]].map(([what, b]) => [what, '影片', 'IMG_3.MP4', 'video/mp4', Buffer.concat([body(film), b])]),
    ['a film without an index', '影片', 'IMG_6.MOV', 'video/quicktime', body(film)],
    ['a drawing', '單張', 'a.svg', 'image/svg+xml', Buffer.from(drawing)], ['a drawing under the name of a photo', '單張', 'IMG_4.jpg', 'image/jpeg', Buffer.from(drawing)],
    ['a page under the name of a photo', '單張', 'IMG_5.jpg', 'image/jpeg', Buffer.from(`<!doctype html><script>window.__ran=1;fetch('${at}/page')</script><img src="${at}/page-picture">`)]
  ];
}
