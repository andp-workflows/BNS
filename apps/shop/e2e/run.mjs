// Fresh disposable database + API + shop → the e2e suite → everything stopped and dropped.
//   SHOP_PW_DIR=<dir with playwright> OUT=<dir> node e2e/run.mjs [--build] [--keep]
process.env.DEMO_DB ??= 'bhini_t17_e2e';
process.env.DEMO_API_PORT ??= '4100';
process.env.DEMO_SHOP_PORT ??= '5101';
process.env.DEMO_WEB_PORT ??= '5001';
// TASK-23: the shop keeps website content 60 s; the tests edit it and look straight away.
process.env.SHOP_CONTENT_TTL_MS ??= '1000';
const { spawnSync } = await import('node:child_process');
const { fileURLToPath } = await import('node:url');
const { DB, dropDb, pnpm, recreateDb, start, stop } = await import('../../../scripts/demo/lib.mjs');
const { seed } = await import('../../../scripts/demo/seed.mjs');
if (!/^bhini_t17_/.test(DB)) throw new Error('the shop e2e runs only on bhini_t17_* databases');

let code = 1;
try {
  for (const n of ['shop', 'api']) await stop(n);
  if (process.argv.includes('--build')) pnpm(['--filter', 'shop', 'build']);
  recreateDb();
  await start('api');
  await seed();
  await start('shop');
  code = spawnSync(process.execPath, [fileURLToPath(new URL('./shop.e2e.mjs', import.meta.url))], { stdio: 'inherit', env: process.env }).status ?? 1;
} finally {
  if (!process.argv.includes('--keep')) {
    for (const n of ['shop', 'api']) await stop(n);
    dropDb();
  }
}
process.exit(code);
