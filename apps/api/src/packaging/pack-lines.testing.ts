/**
 * TASK-13 WP-A test helper: build PACKED lines from a GET
 * /packagings/:id/batch-options response, taking batches in the listed order
 * until each product's ordered quantity is covered. Used by the e2e suites that
 * pack orders; the app itself never picks batches (D46).
 */
interface Options {
  productId: string;
  ordered: number;
  batches: { batchId: string; currentQuantity: number }[];
}

export function packLinesFrom(response: { body: unknown }) {
  const options = (response.body as { data: Options[] }).data;
  const lines: { productId: string; batchId: string; quantity: number }[] = [];
  for (const p of options) {
    let left = p.ordered;
    for (const b of p.batches) {
      if (left <= 0) break;
      const take = Math.min(left, b.currentQuantity);
      lines.push({
        productId: p.productId,
        batchId: b.batchId,
        quantity: take,
      });
      left = Number((left - take).toFixed(2));
    }
    if (left > 0) {
      throw new Error(`not enough stock to pack product ${p.productId}`);
    }
  }
  return lines;
}
