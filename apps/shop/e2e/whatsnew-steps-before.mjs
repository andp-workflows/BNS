/** The screens as they were before TASK-27 (in-progress 1022ed5). Reading and opening only. */
export default async ({ p, go, step, settle }) => {
  const at = (sel) => p.locator(sel).first().evaluate((e) => e.scrollIntoView({ block: 'start' }));
  const page = (n, path) => step(n, () => go(path));
  await page('dashboard', '/');
  await page('order-new', '/orders');
  await step('orders', async () => { await go('/orders'); await at('h2:text("Order List")'); });
  await step('order-page', async () => { await go('/orders'); await p.locator('tr', { hasText: 'Synthetic Meera' }).getByRole('button', { name: 'View' }).first().click(); await settle(); await p.getByRole('heading', { level: 2, name: /^#/ }).first().evaluate((e) => e.scrollIntoView({ block: 'start' })); });
  await step('order-page-bottom', async () => { await go('/orders'); await p.locator('tr', { hasText: 'Synthetic Meera' }).getByRole('button', { name: 'View' }).first().click(); await settle(); await p.evaluate(() => { scrollTo(0, 1e6); document.querySelector('main').scrollTo?.(0, 1e6); }); });
  await page('invoices', '/invoices');
  await page('payment-record', '/payments');
  await step('dues', async () => { await go('/payments'); await p.getByRole('tab', { name: /dues/i }).click(); });
  await page('products', '/products');
  await step('product-new', async () => { await go('/products'); await p.getByRole('button', { name: 'Add product' }).click(); });
  await page('batches', '/batches');
  await step('batch-pack', async () => { await go('/batches'); await p.locator('a[href^="/batches/bulk/"]').first().click(); await p.waitForURL('**/batches/bulk/**'); await settle(); await at('h2:text("Pack now")'); });
  await page('raw-materials', '/raw-materials');
  await page('stock', '/stock');
  await page('stock-movements', '/stock-movements');
  await page('market-days', '/market-events');
  const day = async () => { await go('/market-events'); const row = p.locator('tr', { hasText: /Mont ?vert/i }); await (await row.count() ? row : p.locator('tr')).getByRole('button', { name: 'View' }).first().click(); await settle(); };
  await step('market-day', async () => { await day(); await p.getByRole('heading', { level: 2, name: /Mont ?vert/i }).first().evaluate((e) => e.scrollIntoView({ block: 'start' })); });
  await step('market-day-bottom', async () => { await day(); await p.evaluate(() => { scrollTo(0, 1e6); document.querySelector('main').scrollTo?.(0, 1e6); }); });
  await page('settings', '/settings');
  await page('activity', '/activity');
};
