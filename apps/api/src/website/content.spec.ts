import {
  DEFAULTS,
  imageSize,
  marketMessage,
  marketWarnings,
  sniffImage,
  socialUrl,
  withDefaults,
  wordCount,
} from './content';

const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64',
);
const JPEG = Buffer.from(
  '/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA=',
  'base64',
);
const WEBP = Buffer.from(
  'UklGRhoAAABXRUJQVlA4TA0AAAAvAAAAEAcQERGIiP4HAA==',
  'base64',
);

describe('TASK-23 website content helpers', () => {
  it('knows a picture by its bytes, not its name; SVG and text are not pictures', () => {
    expect(sniffImage(PNG)).toBe('image/png');
    expect(sniffImage(JPEG)).toBe('image/jpeg');
    expect(sniffImage(WEBP)).toBe('image/webp');
    expect(
      sniffImage(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>')),
    ).toBeNull();
    expect(sniffImage(Buffer.from('GIF89a'))).toBeNull();
    expect(sniffImage(Buffer.alloc(0))).toBeNull();
  });

  it('reads width and height from the header', () => {
    expect(imageSize(PNG, 'image/png')).toEqual({ width: 1, height: 1 });
    expect(imageSize(JPEG, 'image/jpeg')).toEqual({ width: 1, height: 1 });
    expect(imageSize(WEBP, 'image/webp')).toEqual({ width: 1, height: 1 });
    expect(imageSize(Buffer.from([0xff, 0xd8, 0xff]), 'image/jpeg')).toBeNull();
  });

  it('turns a handle into a link and keeps links', () => {
    expect(socialUrl('instagram', '@bhini.naturals')).toBe(
      'https://instagram.com/bhini.naturals',
    );
    expect(socialUrl('facebook', 'bhininaturals')).toBe(
      'https://facebook.com/bhininaturals',
    );
    expect(socialUrl('youtube', '@bhini')).toBe('https://youtube.com/@bhini');
    expect(socialUrl('instagram', 'http://instagram.com/x')).toBe(
      'https://instagram.com/x',
    );
    expect(socialUrl('instagram', '  ')).toBe('');
    expect(socialUrl('instagram', 'two words')).toBe('two words');
  });

  it('fills a missing or broken stored value from the defaults', () => {
    expect(withDefaults('brand', null)).toEqual(DEFAULTS.brand);
    expect(
      withDefaults('brand', { email: 'a@b.co', phone: 5, extra: 1 }),
    ).toEqual({ ...DEFAULTS.brand, email: 'a@b.co' });
    expect(withDefaults('band', { messages: 'nope' }).messages).toEqual(
      DEFAULTS.band.messages,
    );
    const p = withDefaults('policies', { refund: { body: 'x' } });
    expect(p.refund).toEqual({ ...DEFAULTS.policies.refund, body: 'x' });
    expect(p.terms).toEqual(DEFAULTS.policies.terms);
  });

  it('names every field that mentions the farmers market (warn, never block)', () => {
    expect(
      marketWarnings('Top band', {
        messages: [{ text: 'ok' }, { text: 'Visit our stall' }],
      }),
    ).toEqual(['Top band → messages 2 → text']);
    expect(
      marketWarnings('Our Story', {
        story: 'Supermarkets? no.',
        intro: 'Made by farmers',
      }),
    ).toEqual(['Our Story → intro']);
    expect(marketMessage([])).toBeNull();
    expect(marketMessage(['Founders → bio'])).toContain('Founders → bio');
  });

  it('counts words', () => {
    expect(wordCount('')).toBe(0);
    expect(wordCount(' one  two\nthree ')).toBe(3);
  });
});
