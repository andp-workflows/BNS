/**
 * TASK-21 WP-C: npm run check:sale-price
 * Read-only counts and totals for the sale-price migration rehearsal (RUNBOOK §15).
 * Run it before and after `prisma migrate deploy` on the restored copy: every "same" figure
 * must match, and after the migration no line may be left without a price.
 * Only SELECT statements; prints figures, never names, phones or passwords.
 */
import { existsSync } from 'fs';

import { PrismaClient } from '@prisma/client';

if (!process.env.DATABASE_URL && existsSync('.env'))
  process.loadEnvFile('.env');

const prisma = new PrismaClient();
const one = async (sql: string) =>
  Object.values(
    (await prisma.$queryRawUnsafe<Record<string, unknown>[]>(sql))[0],
  ).map((v) => (typeof v === 'bigint' ? Number(v) : Number(v ?? 0)));

async function main() {
  const db = new URL(process.env.DATABASE_URL ?? '').pathname.slice(1);
  const [sales, salesQty, pending] = await one(
    'SELECT COUNT(*) AS a, COALESCE(SUM("quantity"),0) AS b, COALESCE(SUM("pendingAmount"),0) AS c FROM "sales"',
  );
  const [marketSales, marketQty] = await one(
    `SELECT COUNT(*) AS a, COALESCE(SUM("quantity"),0) AS b FROM "sales" WHERE "source" = 'FARMER_MARKET'`,
  );
  const [items, itemsQty] = await one(
    'SELECT COUNT(*) AS a, COALESCE(SUM("quantity"),0) AS b FROM "farmer_market_order_items"',
  );
  const [collected] = await one(
    'SELECT COALESCE(SUM("amount"),0) FROM "sale_payment_transactions"',
  );
  const [orderValue] = await one(
    'SELECT COALESCE(SUM("quantity" * "unitPrice"),0) FROM "order_items"',
  );
  const same = {
    sales,
    salesQty,
    pending,
    marketSales,
    marketQty,
    marketOrderItems: items,
    marketOrderItemsQty: itemsQty,
    marketCollected: collected,
    orderValue,
  };
  const [hasColumn] = await one(
    `SELECT COUNT(*) FROM information_schema.columns WHERE table_name = 'sales' AND column_name = 'unitPrice'`,
  );
  let after: Record<string, number> | string =
    'unitPrice not there yet (before the migration)';
  if (hasColumn) {
    const [salesNoPrice, itemsNoPrice] = await one(
      `SELECT (SELECT COUNT(*) FROM "sales" WHERE "unitPrice" IS NULL) AS a,
              (SELECT COUNT(*) FROM "farmer_market_order_items" WHERE "unitPrice" IS NULL) AS b`,
    );
    const [orderSalesOff] = await one(
      `SELECT COUNT(*) FROM "sales" s JOIN "order_items" oi
         ON oi."orderId" = s."orderId" AND oi."productId" = s."productId"
       WHERE s."unitPrice" <> oi."unitPrice"`,
    );
    const [marketValue] = await one(
      `SELECT COALESCE(SUM("quantity" * "unitPrice"),0) FROM "sales" WHERE "source" = 'FARMER_MARKET'`,
    );
    after = { salesNoPrice, itemsNoPrice, orderSalesOff, marketValue };
  }
  console.log(JSON.stringify({ database: db, same, after }, null, 2));
}

main()
  .catch((e: unknown) => {
    console.error(`check:sale-price failed: ${(e as Error).message}`);
    process.exitCode = 1;
  })
  .finally(() => void prisma.$disconnect());
