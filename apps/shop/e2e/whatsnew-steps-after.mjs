/** The same screens after the merge, and the new ones that can be opened by reading only. live30.mjs takes the rest. */
export default async ({ p, go, step, settle }) => {
  const VENUE = process.env.VENUE ?? 'Sample Saturday market';
  const page = (n, path) => step(n, () => go(path));
  const at = (l) => l.first().evaluate((e) => { e.scrollIntoView({ block: 'start' }); window.scrollBy(0, -90); });
  await page('dashboard', '/');
  await page('order-new', '/orders');
  await step('orders', async () => { await go('/orders'); await at(p.getByText('Order List')); });
  const order = async () => { await go('/orders'); await p.locator('tr', { hasText: 'Synthetic' }).getByRole('link', { name: 'Open' }).or(p.locator('tr', { hasText: 'Synthetic' }).getByRole('button', { name: 'Open' })).first().click(); await p.waitForURL('**/orders/*'); await settle(); };
  await step('order-page', order);
  await page('invoices', '/invoices');
  await page('payment-record', '/payments');
  await page('dues', '/payments?tab=dues');
  await page('products', '/products');
  await step('product-new', async () => { await go('/products'); await p.getByRole('button', { name: 'Add product' }).first().click(); });
  await page('batches', '/batches');
  await step('batch-pack', async () => { await go('/batches'); await p.getByRole('link', { name: 'Pack into packets' }).first().click(); await p.getByLabel('Size 1').waitFor(); await at(p.locator('#pack')); });
  await page('raw-materials', '/raw-materials');
  await page('stock', '/stock');
  await page('stock-movements', '/stock-movements');
  await page('market-days', '/market-events');
  let market;
  const day = async (s) => {
    if (!market) { await go('/market-events'); market = (await p.locator('a[href*="/market-events/"]', { hasText: VENUE }).first().getAttribute('href')).split('?')[0]; }
    await go(`${market}?step=${s}`);
  };
  await step('market-day', () => day('plan'));
  await step('market-preorders', () => day('pre-orders'));
  await step('market-check', () => day('check'));
  await step('market-report', () => day('close'));
  await page('settings', '/settings');
  const card = async (id) => { await go('/settings'); await p.getByRole('tab', { name: 'Website' }).click(); await p.getByTestId(`website-${id}`).waitFor(); if (id !== 'brand') await at(p.getByTestId(`website-${id}`)); };
  for (const id of ['brand', 'band', 'hero', 'photos', 'story', 'founders', 'gallery', 'reviews']) await step(`website-${id}`, () => card(id));
  await page('activity', '/activity');
};
