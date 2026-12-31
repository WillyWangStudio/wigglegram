// A 35 mm film canister (films) or a film box (ready-made sets), drawn from a few colours. Every one has its own wrapper.
const esc = s => String(s).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
/** What is kept in the browser may have been written by anybody: colours are colours here, and nothing else. */
const clean = can => { can ||= {}; const c = v => /^#[0-9a-f]{3,8}$/i.test(v) ? v : '#888'; return { ...can, a: c(can.a), b: c(can.b), t: c(can.t), w: Object.hasOwn(WRAPS, can.w) ? can.w : 'plain' }; };
const WRAPS = {
  band: c => `<rect x="8" y="27" width="40" height="22" fill="${c.b}"/>`,
  split: c => `<path d="M8 13h40v20L8 53z" fill="${c.b}"/>`,
  stripes: c => `<path d="M8 19h40v4H8zm0 8h40v4H8zm0 8h40v4H8z" fill="${c.b}"/>`,
  half: c => `<rect x="8" y="40" width="40" height="28" fill="${c.b}"/>`,
  disc: c => `<circle cx="28" cy="37" r="14.5" fill="${c.b}"/>`,
  edge: c => `<path d="M8 13h13v55H8z" fill="${c.b}"/>`,
  sun: c => `<circle cx="28" cy="62" r="19" fill="${c.b}"/>`,
  halo: c => `<circle cx="28" cy="37" r="17" fill="${c.b}" opacity=".28"/><circle cx="28" cy="37" r="12" fill="${c.b}" opacity=".55"/><circle cx="28" cy="37" r="7.5" fill="${c.b}"/>`,
  frame: c => `<path d="M14 20h28v30H14z" fill="${c.b}"/><path d="M14 50V38l8-9 8 9 5-5 7 8v9z" fill="#fff" opacity=".45"/><circle cx="35" cy="27" r="3" fill="#fff" opacity=".7"/>`,
  eyes: c => `<rect x="8" y="22" width="40" height="13" fill="${c.b}"/>${[14, 23.3, 32.7, 42].map(x => `<circle cx="${x}" cy="28.5" r="3.4" fill="#8d99a8"/><circle cx="${x}" cy="28.5" r="1.9" fill="#0b0d10"/>`).join('')}`,
  holes: c => [16, 60].map(y => [10, 19, 28, 37, 46].map(x => `<rect x="${x - 2.2}" y="${y}" width="4.4" height="5" rx="1.2" fill="#efe9dc"/>`).join('')).join('') + `<path d="M8 26h40v1.4H8zm0 28.6h40V56H8z" fill="${c.b}"/>`,
  plain: () => ''
};
export const WRAP_NAMES = ['band', 'split', 'stripes', 'half', 'disc', 'edge', 'sun', 'halo'];
const TEXT_Y = { half: 34, stripes: 59, sun: 34, eyes: 55, holes: 48 }, TEXT_X = { edge: 34 };
/** An own film in 斜切 has its word in the colour of the lower half: it stands above the line then. */
const high = can => can.w === 'split' && can.t === can.a ? 33 : TEXT_Y[can.w] || 44.5;
const label = (can, x, size) => can.n ? `<text x="${TEXT_X[can.w] || x}" y="${high(can)}" text-anchor="middle" font-family="Barlow Condensed,PingFang TC,Noto Sans TC,sans-serif" font-weight="600" font-size="${size}" fill="${can.t}">${esc(can.n)}</text>` : '';
const sizeOf = n => { n = String(n || ''); return /[^\x00-\xff]/.test(n) ? n.length > 1 ? 15 : 20 : n.length > 3 ? 14 : n.length > 2 ? 17 : 21; };
const METAL = '<stop offset="0" stop-color="#3a3a3c"/><stop offset=".25" stop-color="#d9dadd"/><stop offset=".42" stop-color="#f7f7f8"/><stop offset=".6" stop-color="#9b9ca0"/><stop offset="1" stop-color="#2c2c2e"/>';
const SHADE = '<stop offset="0" stop-color="#000" stop-opacity=".5"/><stop offset=".16" stop-color="#000" stop-opacity=".12"/><stop offset=".3" stop-color="#fff" stop-opacity=".34"/><stop offset=".42" stop-color="#fff" stop-opacity="0"/><stop offset=".72" stop-color="#000" stop-opacity=".08"/><stop offset="1" stop-color="#000" stop-opacity=".55"/>';
let uid = 0;
/** can: { a: wrapper, b: accent, t: text, w: wrap name, n: number or word on the label }. The film leader is only seen on the chosen one. */
export function canister(can, { leader = false } = {}) {
  const id = 'c' + ++uid; can = clean(can);
  return `<svg viewBox="0 0 ${leader ? 86 : 58} 78" aria-hidden="true" focusable="false"><defs><clipPath id="${id}b"><rect x="8" y="13" width="40" height="55"/></clipPath><linearGradient id="${id}s">${SHADE}</linearGradient><linearGradient id="${id}m">${METAL}</linearGradient></defs>
${leader ? `<path d="M50 17h33a3 3 0 0 1 3 3v24H50z" fill="#4b2f25"/><path d="M50 17h36v2H50z" fill="#6d4838"/>${[0, 1, 2, 3, 4].map(i => `<rect x="${54.5 + i * 6.4}" y="21" width="3.4" height="4.6" rx=".9" fill="#1b100c"/>`).join('')}` : ''}
<rect x="20.5" y="1" width="15" height="8" rx="2" fill="#1c1c1e"/><rect x="24" y="1" width="3" height="8" fill="#5b5b5f"/>
<rect x="46" y="14" width="6.5" height="53" rx="1.5" fill="${can.a}"/><rect x="46" y="14" width="6.5" height="53" rx="1.5" fill="#000" opacity=".5"/>
<g clip-path="url(#${id}b)"><rect x="8" y="13" width="40" height="55" fill="${can.a}"/>${(WRAPS[can.w] || WRAPS.plain)(can)}${label(can, 28, sizeOf(can.n))}</g>
<rect x="8" y="13" width="40" height="55" fill="url(#${id}s)"/>
<rect x="6" y="8" width="44" height="6.5" rx="2" fill="url(#${id}m)"/><rect x="6" y="67" width="44" height="6.5" rx="2" fill="url(#${id}m)"/><rect x="20.5" y="73" width="15" height="4" rx="1.4" fill="#1c1c1e"/></svg>`;
}
/** The cardboard box of a ready-made set. */
export function carton(can) {
  const id = 'k' + ++uid; can = clean(can);
  return `<svg viewBox="0 0 58 78" aria-hidden="true" focusable="false"><defs><clipPath id="${id}"><rect x="8" y="13" width="40" height="55"/></clipPath></defs>
<path d="M5 14 13 6h40l-6 8z" fill="${can.a}"/><path d="M5 14 13 6h40l-6 8z" fill="#fff" opacity=".28"/><path d="M47 14l6-8v56l-6 10z" fill="${can.a}"/><path d="M47 14l6-8v56l-6 10z" fill="#000" opacity=".42"/>
<g transform="translate(-3.4 1) scale(1.05)"><g clip-path="url(#${id})"><rect x="8" y="13" width="40" height="55" fill="${can.a}"/>${(WRAPS[can.w] || WRAPS.plain)(can)}${label(can, 28, sizeOf(can.n))}</g></g><path d="M5 14.6h42" stroke="#fff" stroke-opacity=".5"/></svg>`;
}
export const packing = item => item.kind === 'set' ? carton(item.can) : canister(item.can);
