import { normalizePhone } from './phone';
import { decideMatch, nameKey, namesMatch } from './match';

describe('normalizePhone', () => {
  it.each([
    ['+91 90000 00099', '9000000099'],
    ['09000000099', '9000000099'],
    ['9000000099', '9000000099'],
    ['91-90000-00099', '9000000099'],
    ['12345', null],
    ['5822060793', null],
    ['', null],
    [null, null],
  ])('%p -> %p', (raw, expected) => {
    expect(normalizePhone(raw)).toBe(expected);
  });
});

describe('customer matching', () => {
  const at = (n: number) => new Date(2026, 0, n);

  it('builds name keys: lowercase, trim, collapse spaces, strip punctuation', () => {
    expect(nameKey('  Trupti   PAWAR. ')).toBe('trupti pawar');
    expect(nameKey('Mrs. A.B. Rao')).toBe('mrs a b rao');
  });

  it('treats a word-prefix as the same name', () => {
    expect(namesMatch('Trupti', 'Trupti Pawar')).toBe(true);
    expect(namesMatch('Trupti Pawar', 'trupti')).toBe(true);
    expect(namesMatch('Tru', 'Trupti')).toBe(false);
    expect(namesMatch('Asha', 'Usha')).toBe(false);
  });

  it('a) same phone + same/prefix name links to the oldest', () => {
    const d = decideMatch(
      [
        {
          id: 'new',
          customerName: 'Trupti Pawar',
          phoneNormalized: '9000000001',
          createdAt: at(5),
        },
        {
          id: 'old',
          customerName: 'Trupti',
          phoneNormalized: '9000000001',
          createdAt: at(1),
        },
      ],
      { name: 'trupti pawar', phoneNormalized: '9000000001' },
    );
    expect(d).toEqual({ kind: 'link', customerId: 'old' });
  });

  it('b) same phone + different name creates a new flagged customer', () => {
    const d = decideMatch(
      [
        {
          id: 'a',
          customerName: 'Asha',
          phoneNormalized: '9000000001',
          createdAt: at(1),
        },
      ],
      { name: 'Ravi', phoneNormalized: '9000000001' },
    );
    expect(d.kind).toBe('create');
    expect(d.kind === 'create' && d.sharesPhoneWith.map((c) => c.id)).toEqual([
      'a',
    ]);
  });

  it('c) no phone: exact name among customers without phone, else create', () => {
    const candidates = [
      {
        id: 'p',
        customerName: 'Asha',
        phoneNormalized: '9000000001',
        createdAt: at(1),
      },
      {
        id: 'n',
        customerName: 'Asha',
        phoneNormalized: null,
        createdAt: at(2),
      },
    ];
    expect(
      decideMatch(candidates, { name: 'ASHA', phoneNormalized: null }),
    ).toEqual({
      kind: 'link',
      customerId: 'n',
    });
    expect(
      decideMatch(candidates, { name: 'Asha K', phoneNormalized: null }).kind,
    ).toBe('create');
  });
});
