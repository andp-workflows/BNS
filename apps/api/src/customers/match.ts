import { Prisma, PrismaClient } from '@prisma/client';

import { asString, normalizePhone } from './phone';

/**
 * Customer matching rule shared by POST /customers, farmer-market linking and
 * the historical import.
 *
 * a) same phoneNormalized AND same nameKey (or one nameKey is a word-prefix of
 *    the other, e.g. "trupti" vs "trupti pawar") -> link to the oldest such customer
 * b) same phoneNormalized, different name -> create a NEW customer with the note
 *    "[shares phone with <id>]". Never auto-link.
 * c) no valid phone -> exact nameKey match among customers with no phone -> link;
 *    otherwise create.
 */

export function nameKey(name: unknown): string {
  return asString(name)
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function namesMatch(a: string, b: string): boolean {
  const ka = nameKey(a);
  const kb = nameKey(b);
  if (!ka || !kb) return false;
  if (ka === kb) return true;
  return kb.startsWith(`${ka} `) || ka.startsWith(`${kb} `);
}

export function sharesPhoneNote(id: string): string {
  return `[shares phone with ${id}]`;
}

export function appendNote(notes: string | null | undefined, note: string) {
  if (!notes) return note;
  if (notes.includes(note)) return notes;
  return `${notes} ${note}`;
}

export interface MatchCandidate {
  id: string;
  customerName: string;
  phoneNormalized: string | null;
  createdAt: Date;
}

export type MatchDecision =
  | { kind: 'link'; customerId: string }
  | { kind: 'create'; sharesPhoneWith: MatchCandidate[] };

/** Pure decision over candidate customers (non-merged). */
export function decideMatch(
  candidates: MatchCandidate[],
  input: { name: string; phoneNormalized: string | null },
): MatchDecision {
  const sorted = [...candidates].sort(
    (x, y) => x.createdAt.getTime() - y.createdAt.getTime(),
  );

  if (input.phoneNormalized) {
    const samePhone = sorted.filter(
      (c) => c.phoneNormalized === input.phoneNormalized,
    );
    const linked = samePhone.find((c) =>
      namesMatch(c.customerName, input.name),
    );
    if (linked) return { kind: 'link', customerId: linked.id };
    return { kind: 'create', sharesPhoneWith: samePhone };
  }

  const key = nameKey(input.name);
  const sameName = sorted.find(
    (c) => !c.phoneNormalized && key && nameKey(c.customerName) === key,
  );
  if (sameName) return { kind: 'link', customerId: sameName.id };
  return { kind: 'create', sharesPhoneWith: [] };
}

type Db = PrismaClient | Prisma.TransactionClient;

/** Load the candidates relevant to one input from the database. */
export async function loadCandidates(
  db: Db,
  input: { name: string; phoneNormalized: string | null },
): Promise<MatchCandidate[]> {
  const select = {
    id: true,
    customerName: true,
    phoneNormalized: true,
    createdAt: true,
  } as const;

  if (input.phoneNormalized) {
    return db.customer.findMany({
      where: { phoneNormalized: input.phoneNormalized, mergedIntoId: null },
      select,
    });
  }

  const firstWord = nameKey(input.name).split(' ')[0];
  if (!firstWord) return [];
  const rows = await db.customer.findMany({
    where: {
      phoneNormalized: null,
      mergedIntoId: null,
      customerName: { contains: firstWord, mode: 'insensitive' },
    },
    select,
  });
  return rows;
}

export interface FindOrCreateResult {
  customerId: string;
  created: boolean;
  sharesPhoneWith: string[];
}

/** Apply the matching rule against the DB and create the customer when needed. */
export async function findOrCreateCustomer(
  db: Db,
  input: {
    name?: string | null;
    phoneRaw?: string | null;
    createdById?: string | null;
  },
): Promise<FindOrCreateResult> {
  const phoneNormalized = normalizePhone(input.phoneRaw);
  const name =
    input.name?.trim() ||
    (phoneNormalized ? `Walk-in ${phoneNormalized.slice(-4)}` : 'Walk-in');

  const candidates = await loadCandidates(db, { name, phoneNormalized });
  const decision = decideMatch(candidates, { name, phoneNormalized });

  if (decision.kind === 'link') {
    return {
      customerId: decision.customerId,
      created: false,
      sharesPhoneWith: [],
    };
  }

  const oldest = decision.sharesPhoneWith[0];
  const created = await db.customer.create({
    data: {
      customerName: name,
      phone: input.phoneRaw?.trim() || null,
      phoneNormalized,
      notes: oldest ? sharesPhoneNote(oldest.id) : null,
      createdById: input.createdById ?? null,
    },
  });

  return {
    customerId: created.id,
    created: true,
    sharesPhoneWith: decision.sharesPhoneWith.map((c) => c.id),
  };
}
