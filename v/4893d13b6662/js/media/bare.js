// A photo without what the camera wrote into it: where and when it was taken, with which phone, a second small picture, and what hangs behind the end (Android puts a film with sound there, iPhones a depth map).
// Only which way up it is stays, and the profile of its colours (without it a photo of an iPhone would look dull). The picture itself is copied as it is, nothing is coded anew.
const told = (b, i, s) => { for (let k = 0; k < s.length; k++) if (b[i + k] !== s.charCodeAt(k)) return false; return true; };
/** Which way up: 1 to 8. from: where the TIFF part of an Exif block begins */
function upOf(b, from, end) {
  const le = b[from] === 0x49, at = (i, n) => { let v = 0; for (let k = 0; k < n; k++) v = v * 256 + (b[from + i + (le ? n - 1 - k : k)] || 0); return v; }, dir = at(4, 4), n = at(dir, 2);
  for (let k = 0; k < n && from + dir + 14 + 12 * k <= end; k++) { const i = dir + 2 + 12 * k; if (at(i, 2) === 0x112) { const v = at(i + 8, 2); return v >= 1 && v <= 8 ? v : 1; } } return 1;
}
/** b: Uint8Array of a JPEG -> a Blob, or null when it is none that can be read to its end. */
export function bare(b) {
  if (b[0] !== 0xff || b[1] !== 0xd8) return null; const keep = [], n = b.length; let i = 2, up = 0, seen = false; // up: the first of several says it, as in the browsers. seen: the picture itself has come
  for (;;) {
    while (b[i] === 0xff && b[i + 1] === 0xff) i++; if (b[i] !== 0xff || i + 1 >= n) return null; const m = b[i + 1]; if (m === 0xd9) break;
    const next = i + 2 + (b[i + 2] << 8 | b[i + 3]); if (i + 4 > n || next < i + 4 || next > n) return null;
    const short = len => { if (next - i < len) return; const c = b.slice(i, i + len); c[2] = 0; c[3] = len - 2; if (m === 0xe0) c[16] = c[17] = 0; keep.push(c); }; // as long as it has to be: a small picture of its own, or whatever hangs behind, stays out
    if (m === 0xe1) { if (told(b, i + 4, 'Exif\0\0')) up ||= upOf(b, i + 10, next); } else if (m === 0xe0 && told(b, i + 4, 'JFIF\0')) short(18); else if (m === 0xee && told(b, i + 4, 'Adobe')) short(16); else if (m >= 0xc0 && m <= 0xdf && m !== 0xc8 /* what the picture is made of */ || m === 0xe2 && told(b, i + 4, 'ICC_PROFILE\0')) keep.push(b.subarray(i, next));
    i = next; if (m !== 0xda) continue; const from = i; seen = true; // up to the next mark that is not a part of the picture
    for (;;) { i = b.indexOf(0xff, i); if (i < 0 || i + 1 >= n) { i = n; break; } const k = b[i + 1]; if (k === 0 || k >= 0xd0 && k <= 0xd7) i += 2; else if (k === 0xff) i++; else break; }
    keep.push(b.subarray(from, i)); if (i === n) break; // cut off: what there is
  }
  return seen ? new Blob([Uint8Array.of(0xff, 0xd8), ...(up > 1 ? [Uint8Array.of(0xff, 0xe1, 0, 34, 69, 120, 105, 102, 0, 0, 77, 77, 0, 42, 0, 0, 0, 8, 0, 1, 1, 18, 0, 3, 0, 0, 0, 1, 0, up, 0, 0, 0, 0, 0, 0)] : []), ...keep, Uint8Array.of(0xff, 0xd9)], { type: 'image/jpeg' }) : null;
}
