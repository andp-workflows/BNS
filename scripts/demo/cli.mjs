// pnpm demo:reset | demo:start | demo:stop  (TASK-17). See docs/DEMO.md.
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { API, assertDemoDb, DB, OWNER, pnpm, PORTS, recreateDb, ROOT, SHOP, STAFF, start, stop, WEB } from './lib.mjs';
import { ensureToday, seed } from './seed.mjs';

const cmd = process.argv[2];
const build = process.argv.includes('--build');
const step = (t) => console.log(`- ${t}`);

async function stopAll() {
  for (const n of ['shop', 'web', 'api']) if (await stop(n)) step(`stopped ${n} (${PORTS[n]})`);
}

async function reset() {
  assertDemoDb(DB);
  await stopAll();
  if (build || !existsSync(join(ROOT, 'apps/api/dist/main.js'))) { step('building the API'); pnpm(['--filter', 'api', 'exec', 'prisma', 'generate']); pnpm(['--filter', 'api', 'build']); }
  step(`recreating ${DB} and running migrations`);
  recreateDb();
  step('starting the API to load the data through it');
  await start('api');
  try {
    const r = await seed();
    step(`loaded ${r.products} products, markets, customers and website orders (all synthetic)`);
  } finally {
    await stop('api');
  }
  console.log('Demo data is ready. Run: pnpm demo:start');
}

async function startAll() {
  assertDemoDb(DB);
  for (const [filter, file, env] of [['api', 'apps/api/dist/main.js', {}], ['web', 'apps/web/.next/BUILD_ID', { NEXT_PUBLIC_API_URL: API, NEXT_PUBLIC_SHOP_URL: SHOP }], ['shop', 'apps/shop/.next/BUILD_ID', {}]])
    if (build || !existsSync(join(ROOT, file))) {
      // TASK-21: a new migration changes the Prisma client, so the API build regenerates it first.
      if (filter === 'api') { step('generating the Prisma client'); pnpm(['--filter', 'api', 'exec', 'prisma', 'generate']); }
      step(`building ${filter}`); pnpm(['--filter', filter, 'build'], env);
    }
  for (const n of ['api', 'web', 'shop']) { await start(n); step(`${n} is up on port ${PORTS[n]}`); }
  if (await ensureToday()) step("opened a market for today (the data was loaded on another day)");
  console.log(`\nShop  ${SHOP}\nOPS   ${WEB}\nOwner ${OWNER.email}   Staff ${STAFF.email}   (passwords: docs/DEMO.md)\nStop with: pnpm demo:stop`);
}

const run = { reset, start: startAll, stop: stopAll }[cmd];
if (!run) {
  console.error('usage: node scripts/demo/cli.mjs reset|start|stop [--build]');
  process.exit(2);
}
run().catch((e) => {
  console.error(`demo ${cmd} failed: ${e.message}`);
  process.exit(1);
});
