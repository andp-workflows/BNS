import { Prisma } from '@prisma/client';

import { AuditService, changedFields } from './audit.service';

describe('audit changedFields', () => {
  it('keeps only changed fields and shows price old -> new', () => {
    const diff = changedFields(
      {
        sellingPrice: new Prisma.Decimal('100.00'),
        productName: 'Oil',
        isActive: true,
      },
      {
        sellingPrice: new Prisma.Decimal('120.50'),
        productName: 'Oil',
        isActive: true,
      },
    );
    expect(diff).toEqual({
      before: { sellingPrice: 100 },
      after: { sellingPrice: 120.5 },
    });
  });

  it('never stores secrets or timestamps', () => {
    const diff = changedFields(
      {
        password: 'old-hash',
        tokenHash: 'a',
        role: 'EMPLOYEE',
        updatedAt: new Date(1),
      },
      {
        password: 'new-hash',
        tokenHash: 'b',
        role: 'ADMIN',
        updatedAt: new Date(2),
      },
    );
    expect(diff).toEqual({
      before: { role: 'EMPLOYEE' },
      after: { role: 'ADMIN' },
    });
    expect(JSON.stringify(diff)).not.toMatch(/password|tokenHash|hash/);
  });

  it('limits to the given fields and serializes dates', () => {
    const diff = changedFields(
      { expiryDate: new Date('2027-01-01'), notes: 'a' },
      { expiryDate: new Date('2027-06-30'), notes: 'b' },
      ['expiryDate'],
    );
    expect(diff).toEqual({
      before: { expiryDate: '2027-01-01T00:00:00.000Z' },
      after: { expiryDate: '2027-06-30T00:00:00.000Z' },
    });
  });

  it('create events keep only after; no-op updates are skipped', async () => {
    expect(changedFields(null, { a: 1 })).toEqual({
      before: null,
      after: { a: 1 },
    });
    const tx = { auditLog: { create: jest.fn() } };
    await AuditService.record(
      tx as never,
      'actor',
      'product.update',
      'Product',
      'p1',
      { sellingPrice: 1 },
      { sellingPrice: 1 },
    );
    expect(tx.auditLog.create).not.toHaveBeenCalled();
    await AuditService.record(tx as never, null, 'x', 'Product', 'p1', null, {
      a: 1,
    });
    expect(tx.auditLog.create).not.toHaveBeenCalled();
  });
});
