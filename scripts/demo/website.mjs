// TASK-23: synthetic website content for the demo and staging (through the OPS API, like the rest of the seed).
// Two founders, three generated pattern pictures for the gallery, and reviews from synthetic people.
// Never real people, never real quotes: every name says "Synthetic", every text is generic demo text.
import { deflateSync } from 'node:zlib';
import { API, call } from './lib.mjs';

// ---------- a tiny PNG encoder (no image library) ----------
const CRC = new Uint32Array(256).map((_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
const crc32 = (buf) => {
  let c = 0xffffffff;
  for (const b of buf) c = CRC[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};
const chunk = (type, data) => {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
};
/** RGB PNG from a pixel function (x, y) → [r, g, b]. */
export function png(w, h, px) {
  const raw = Buffer.alloc((w * 3 + 1) * h);
  for (let y = 0; y < h; y++) {
    raw[y * (w * 3 + 1)] = 0;
    for (let x = 0; x < w; x++) raw.set(px(x, y), y * (w * 3 + 1) + 1 + x * 3);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // RGB
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}
const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const C = { leaf7: rgb('#4E5E3E'), leaf5: rgb('#A3B28A'), leaf2: rgb('#DDE4CF'), sand5: rgb('#B88A4A'), sand2: rgb('#EAD9BD'), sand1: rgb('#F3E8D3'), paper: rgb('#F6F1E7') };

/** The three gallery pictures and two portraits: plain palette patterns, clearly not photos. */
export const PICTURES = {
  stripes: () => png(640, 480, (x, y) => (Math.floor((x + y) / 40) % 2 ? C.leaf2 : C.leaf5)),
  dots: () => png(640, 480, (x, y) => ((x % 64) - 32) ** 2 + ((y % 64) - 32) ** 2 < 300 ? C.sand5 : C.sand1),
  waves: () => png(640, 480, (x, y) => (Math.floor((y + 18 * Math.sin(x / 30)) / 32) % 2 ? C.paper : C.leaf7)),
  portraitA: () => png(360, 420, (x, y) => ((x - 180) ** 2 + (y - 170) ** 2 < 90 ** 2 || ((x - 180) ** 2) / 1.6 + (y - 420) ** 2 < 150 ** 2 ? C.leaf7 : C.leaf2)),
  portraitB: () => png(360, 420, (x, y) => ((x - 180) ** 2 + (y - 170) ** 2 < 90 ** 2 || ((x - 180) ** 2) / 1.6 + (y - 420) ** 2 < 150 ** 2 ? C.sand5 : C.sand2)),
};

async function upload(path, token, file, fields) {
  const form = new FormData();
  form.append('file', new Blob([file], { type: 'image/png' }), 'pattern.png');
  for (const [k, v] of Object.entries(fields)) form.append(k, v);
  const res = await fetch(API + path, { method: 'POST', headers: { Authorization: `Bearer ${token}` }, body: form });
  const json = await res.json().catch(() => null);
  if (!res.ok) throw new Error(`POST ${path} → ${res.status} ${JSON.stringify(json?.message ?? '').slice(0, 200)}`);
  return json?.data;
}

const BIO = (who) =>
  `${who} is a synthetic person made for the demo. This text stands in for the real founder story, which Bhini will send. ` +
  'It is long enough to show how a bio of about a hundred words looks on the Our Story page, on a phone and on a wide screen. ' +
  'It talks about small batches, careful sourcing and making things by hand, without naming any real person, place or event. ' +
  'The Owner replaces it in OPS under Settings, Website, Founders, and the website shows the new words within a minute of saving.';

/** Adds the website demo content. `bySku` maps SKU → product id. Safe to run once per fresh database. */
export async function seedWebsite(owner, bySku) {
  const t = owner;
  const put = (path, body) => call('PUT', path, { token: t, body });
  const post = async (path, body) => (await call('POST', path, { token: t, body })).data;
  const view = (await call('GET', '/website', { token: t })).data;

  // Founders: the migration's placeholder becomes founder A; founder B is added.
  const photoA = await upload('/website/media', t, PICTURES.portraitA(), { alt: 'Synthetic Founder A' });
  const photoB = await upload('/website/media', t, PICTURES.portraitB(), { alt: 'Synthetic Founder B' });
  const a = { name: 'Synthetic Founder A', role: 'Founder (demo)', bio: BIO('Synthetic Founder A'), quote: 'Demo quote: small batches, made with care.', photoId: photoA.id, visible: true };
  const b = { name: 'Synthetic Founder B', role: 'Co-founder (demo)', bio: BIO('Synthetic Founder B'), quote: 'Demo quote: we write the batch on every pack.', photoId: photoB.id, visible: true };
  const first = view.people[0];
  if (first) await call('PATCH', `/website/founders/${first.id}`, { token: t, body: a });
  else await post('/website/founders', a);
  await post('/website/founders', b);

  // Gallery: three generated patterns, shown on Our Story and on Home.
  for (const [k, alt, caption] of [
    ['stripes', 'A leaf-green striped pattern (demo picture)', 'Demo picture 1'],
    ['dots', 'A sand-coloured dotted pattern (demo picture)', 'Demo picture 2'],
    ['waves', 'A dark green wave pattern (demo picture)', 'Demo picture 3'],
  ])
    await upload('/website/gallery', t, PICTURES[k](), { alt, caption });
  await put('/website/gallery-settings', { onStory: true, onHome: true });

  // Reviews from synthetic people. Four are featured on Home.
  const R = [
    ['Synthetic Asha', 'SOAP-HALDI', 5, 'Demo review: a gentle bar that lathers well and lasts a long time.', -3, 'Direct', true],
    ['Synthetic Ravi', 'HAIR-OIL-90', 5, 'Demo review: light oil, easy to wash out, and the bottle does not leak.', -6, 'Google', true],
    ['Synthetic Meera', 'LIP-BALM-ROSE', 4, 'Demo review: soft on the lips with a mild scent.', -9, 'Instagram', true],
    ['Synthetic Kabir', 'DYE-HENNA-50', 5, 'Demo review: clear instructions and an even colour.', -12, 'Direct', true],
    ['Synthetic Nisha', 'SOAP-NEEM', 4, 'Demo review: good for everyday use.', -15, 'Facebook', false],
    ['Synthetic Arjun', 'BAMBOO-BRUSH', 5, 'Demo review: the brush feels sturdy.', -18, 'Direct', false],
    ['Synthetic Tara', 'LOTION-50', 3, 'Demo review: nice texture, I would like a larger size.', -21, 'Google', false],
    ['Synthetic Dev', 'HAIR-OIL-90', 4, 'Demo review: I use it twice a week.', -25, 'Direct', false],
    ['Synthetic Isha', null, 5, 'Demo review: careful packing and quick replies on WhatsApp.', -30, 'Direct', false],
  ];
  const day = (n) => new Date(Date.now() + 5.5 * 3600_000 + n * 864e5).toISOString().slice(0, 10);
  for (const [name, sku, stars, text, ago, source, featured] of R)
    await post('/website/reviews', { name, productId: sku ? bySku[sku] : null, stars, text, reviewedOn: day(ago), source, visible: true, featured });
  return { founders: 2, pictures: 3, reviews: R.length };
}
