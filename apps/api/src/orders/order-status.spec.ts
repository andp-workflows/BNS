import {
  canDispatch,
  dispatchStatusOf,
  invoiceStatusOf,
  orderWhere,
  paymentStatusOf,
} from './order-status';

describe('order-status helpers', () => {
  it('derives payment, invoice and dispatch status', () => {
    const items = [{ quantity: 2, unitPrice: 500 }];
    expect(paymentStatusOf({ items })).toBe('UNPAID');
    expect(
      paymentStatusOf({ items, payment: { mode: 'PENDING', amount: 0 } }),
    ).toBe('UNPAID');
    expect(
      paymentStatusOf({ items, payment: { mode: 'UPI', amount: 400 } }),
    ).toBe('PARTIAL');
    expect(
      paymentStatusOf({ items, payment: { mode: 'UPI', amount: 1000 } }),
    ).toBe('PAID');
    expect(invoiceStatusOf({ invoice: { id: 'i' } })).toBe('INVOICED');
    expect(invoiceStatusOf({ invoice: null })).toBe('NOT_INVOICED');
    expect(dispatchStatusOf({ dispatch: null })).toBe('NOT_DISPATCHED');
    expect(dispatchStatusOf({ dispatch: { status: 'READY' } })).toBe('READY');
  });

  it('canDispatch: WEBSITE needs PAID; DIRECT unchanged', () => {
    expect(canDispatch({ orderType: 'WEBSITE' }).ok).toBe(false);
    expect(
      canDispatch({
        orderType: 'WEBSITE',
        items: [{ quantity: 1, unitPrice: 100 }],
        payment: { mode: 'CASH', amount: 40 },
      }),
    ).toEqual({
      ok: false,
      reason:
        'Website orders must be paid before dispatch: record the payment first',
    });
    expect(
      canDispatch({
        orderType: 'WEBSITE',
        items: [{ quantity: 1, unitPrice: 100 }],
        payment: { mode: 'CASH', amount: 100 },
      }).ok,
    ).toBe(true);
    expect(
      canDispatch({
        orderType: 'DIRECT',
        items: [{ quantity: 1, unitPrice: 100 }],
        payment: { mode: 'CASH', amount: 40 },
      }).ok,
    ).toBe(true);
  });

  it('orderWhere: plain dates are whole IST days, to inclusive', () => {
    const w = orderWhere({
      source: 'WEBSITE',
      from: '2026-11-01',
      to: '2026-11-01',
    });
    expect(w.orderType).toBe('WEBSITE');
    expect(w.createdAt).toEqual({
      gte: new Date('2026-10-31T18:30:00.000Z'),
      lt: new Date('2026-11-01T18:30:00.000Z'),
    });
    expect(orderWhere({})).toEqual({});
  });
});
