// The mess in the sources, and what the models make of it.

import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';

import { num, start } from './start.ts';
import type { Started } from './start.ts';

let s: Started;
before(async () => {
  s = await start();
});
after(async () => {
  await s.close();
});

const one = async (text: string): Promise<number> => num((await s.sql(text))[0], 'n');

test('a week sent twice is counted once', async () => {
  const where = `store_no = '031' and week_ending = date '2026-03-15'`;
  const raw = await one(`select count(*) as n from raw.pos__product_sales where ${where}`);
  const kept = await one(`select count(*) as n from staging.stg_product_sales where store_key = '031' and week_ending = date '2026-03-15'`);
  assert.equal(raw, kept * 2, 'every row of that week is in raw twice');
  // And the week still ties to its Z-reads, which it would not if it were counted twice.
  const [tie] = await s.sql(`
    select
      (select sum(net_sales) from core.fact_sales where store_key = '031' and week_ending = date '2026-03-15') as net,
      (select sum(case when line_type = 'REFUND' then -1 else 1 end * (gross_amount - discount_amount - vat_amount)) / 2 from raw.pos__product_sales where ${where}) as once`);
  assert.equal(tie.net, tie.once);
});

test('three ways of writing a shop number become one', async () => {
  assert.equal(await one(`select count(*) as n from staging.stg_positions p where not exists (select 1 from core.dim_store d where d.store_key = p.store_key)`), 0);
  assert.equal(await one(`select count(*) as n from staging.stg_budget b where not exists (select 1 from core.dim_store d where d.store_key = b.store_key)`), 0);
  assert.equal(await one(`select count(distinct store_key) as n from staging.stg_positions`), 25, '24 shops and the website warehouse');
  const [web] = await s.sql(`select store_name, region, format, channel from core.dim_store where store_key = 'WEB'`);
  assert.deepEqual(web, { store_name: 'Website', region: '(not a shop)', format: '(not a shop)', channel: 'Online' });
});

test('a renumbered product is one product, with its history and both suppliers', async () => {
  assert.equal(await one(`select count(*) as n from core.dim_product where not is_dept_key`), 150);
  assert.equal(await one(`select count(*) as n from core.bridge_sku`), 164);
  assert.equal(await one(`select count(*) as n from (select product_key from core.bridge_sku group by 1 having count(*) = 2) as chains`), 14);
  // The eight dry dog foods: old and new number on one product, three of them matched by barcode alone.
  const dog = await s.sql(`
    select b.sku, b.product_key, b.supplier_key, b.active_from, b.active_to, p.replaces_sku
    from core.bridge_sku b join staging.stg_products p on p.sku = b.sku
    where b.sku like '6182%' order by b.sku`);
  assert.equal(dog.length, 8);
  dog.forEach((row, i) => {
    assert.equal(row.product_key, String(104010 + i));
    assert.equal(row.supplier_key, 'S1024');
    assert.equal(row.active_from, '2026-03-02');
  });
  assert.equal(dog.filter((r) => r.replaces_sku === null).length, 3);
  const [old] = await s.sql(`select active_to, supplier_key from core.bridge_sku where sku = '104010'`);
  assert.deepEqual(old, { active_to: '2026-03-01', supplier_key: 'S1010' });

  // One row in the product table, and sales under it from both stock numbers, each with its own supplier.
  const sales = await s.sql(`
    select f.sku, s.supplier_name, min(f.week_ending) as first_week, max(f.week_ending) as last_week
    from core.fact_sales f join core.dim_supplier s on s.supplier_key = f.supplier_key
    where f.product_key = '104010' and f.store_key <> 'WEB'
    group by 1, 2 order by 1`);
  assert.deepEqual(sales.map((r) => [r.sku, r.supplier_name]), [['104010', 'Corbeck Feeds'], ['618201', 'Maris Vale Nutrition']]);
  assert.ok(String(sales[0].last_week) <= '2026-03-15' && String(sales[1].first_week) === '2026-03-08');
  assert.equal(await one(`select count(*) as n from core.dim_product where product_name = 'Tibb''s Own Chicken & Rice Adult 12kg'`), 1);
});

test('a website line takes the stock number that was live the day it was dispatched', async () => {
  const rows = await s.sql(`
    select sku, min(period_end) as first_day, max(week_ending) as last_week
    from core.fact_sales where store_key = 'WEB' and product_key = '104010' and line_type = 'Sale' group by 1 order by 1`);
  assert.deepEqual(rows.map((r) => r.sku), ['104010', '618201']);
  assert.ok(String(rows[0].last_week) <= '2026-03-08' && String(rows[1].first_day) >= '2026-03-02');
  // Cancelled lines and delivery charges are not sales, and nothing past the latest till week is counted.
  assert.equal(await one(`select count(*) as n from staging.stg_order_lines where status = 'cancelled' or barcode = 'DELIVERY'`), 0);
  assert.ok((await one(`select count(*) as n from raw.web__order_lines where barcode = 'DELIVERY'`)) > 1000);
  assert.equal(await one(`select count(*) as n from core.fact_sales where week_ending > (select max(week_ending) from staging.stg_product_sales)`), 0);
});

test('a price keyed wrong and corrected is read as corrected', async () => {
  const twice = await s.sql(`select sku, effective_date, count(*) as n, max(retail_price) as high, min(retail_price) as low from raw.stock__price_history group by 1, 2 having count(*) > 1 order by 1`);
  assert.equal(twice.length, 2);
  for (const row of twice) {
    const [kept] = await s.sql(`select retail_price from staging.stg_price_history where sku = '${row.sku}' and effective_date = date '${row.effective_date}'`);
    assert.equal(kept.retail_price, row.low, `${row.sku}: the later entry is the lower, right one`);
    assert.ok(num(row, 'high') > num(row, 'low') * 5);
  }
});

test('clearance the tills did not mark is found from the price file, and VAT comes off at the line\'s own rate', async () => {
  const clearance = await s.sql(`
    select d.range, min(f.week_ending) as first_week, max(f.week_ending) as last_week
    from core.fact_sales f join core.dim_product d on d.product_key = f.product_key
    where f.price_type = 'Clearance' group by 1 order by 1`);
  assert.deepEqual(clearance, [
    { range: 'Christmas 2025', first_week: '2026-01-04', last_week: '2026-02-01' },
    { range: 'Summer 2025', first_week: '2025-09-07', last_week: '2025-10-05' },
  ]);
  assert.equal(await one(`select count(*) as n from raw.pos__product_sales where price_type not in ('FULL', 'PROMO', 'STAFF')`), 0);
  assert.equal(await one(`select count(*) as n from core.fact_sales where (price_type = 'Clearance') <> (markdown_value is not null)`), 0);
  // Wild bird food is zero-rated: its price before VAT is its shelf price. Everything else loses a sixth.
  const [bird] = await s.sql(`
    select count(*) as n, count(*) filter (where p.retail_ex_vat = h.retail_price) as same
    from core.product_price p
    join staging.stg_price_history h on h.sku = p.sku and h.effective_date = p.valid_from
    join staging.stg_products d on d.sku = p.sku where d.department = 'Wild bird'`);
  assert.ok(num(bird, 'n') > 10 && bird.n === bird.same);
  assert.equal(await one(`
    select count(*) as n from core.product_price p
    join staging.stg_price_history h on h.sku = p.sku and h.effective_date = p.valid_from
    join staging.stg_products d on d.sku = p.sku
    where d.department <> 'Wild bird' and p.retail_ex_vat <> round(h.retail_price / 1.2, 2)`), 0);
});

test('department-key sales are about one and a half percent, and take their department\'s margin', async () => {
  const [share] = await s.sql(`select sum(net_sales) filter (where is_dept_key) / sum(net_sales) as share from core.fact_sales where store_key <> 'WEB'`);
  assert.ok(num(share, 'share') > 0.012 && num(share, 'share') < 0.018, `${num(share, 'share')}`);
  const rows = await s.sql(`
    select d.department,
      sum(f.gross_margin) filter (where f.is_dept_key) / sum(f.net_sales) filter (where f.is_dept_key) as on_keys,
      sum(f.gross_margin) filter (where not f.is_dept_key and f.store_key <> 'WEB') / sum(f.net_sales) filter (where not f.is_dept_key and f.store_key <> 'WEB') as scanned
    from core.fact_sales f join core.dim_product d on d.product_key = f.product_key
    group by 1 order by 1`);
  assert.equal(rows.length, 7);
  for (const row of rows) assert.ok(Math.abs(num(row, 'on_keys') - num(row, 'scanned')) < 0.01, `${row.department}: ${row.on_keys} against ${row.scanned}`);
});

test('a shop that has closed stops, a shop that has opened starts, and neither is like-for-like out of turn', async () => {
  const [wendle] = await s.sql(`select max(trading_date) as last_day, count(*) filter (where trading_date > date '2025-09-27') as n from mart.fact_shop_day where store_key = '011'`);
  assert.deepEqual(wendle, { last_day: '2025-09-27', n: 0 });
  assert.equal(await one(`select count(*) as n from core.fact_sales where store_key = '011' and week_ending > date '2025-09-28'`), 0);
  const [quay] = await s.sql(`select min(trading_date) as first_day, count(*) filter (where is_lfl) as n from mart.fact_shop_day where store_key = '031'`);
  assert.deepEqual(quay, { first_day: '2025-10-18', n: 0 });
  // Old Wendle counted while it traded, and then dropped out.
  assert.ok((await one(`select count(*) as n from mart.fact_shop_day where store_key = '011' and is_lfl and trading_date between date '2025-08-01' and date '2025-09-27'`)) > 50);
  // Easter Sunday: shut in both years on different dates, so the day it would be compared with is skipped.
  assert.equal(await one(`select count(*) as n from mart.fact_shop_day where trading_date = date '2026-04-19' and is_lfl`), 0);
  assert.equal(await one(`select count(*) as n from mart.fact_shop_day where trading_date = date '2026-04-05'`), 0);
});

test('book stock below zero is nothing on the shelf, and bad due dates are flagged and left out', async () => {
  assert.ok((await one(`select count(*) as n from staging.stg_positions where on_hand < 0`)) > 1000);
  assert.equal(await one(`select count(*) as n from mart.fact_stock_position where on_hand_units < 0 or stock_cost < 0`), 0);
  const bad = await one(`select count(*) as n from core.fact_po_line where not date_ok`);
  assert.ok(bad > 20 && bad < 150, `${bad} due dates before their order date`);
  const [all] = await s.sql(`select avg(otif_flag) filter (where is_due) as with_bad, avg(otif_flag) filter (where is_due and date_ok) as without from core.fact_po_line`);
  const [measure] = await s.query({ measures: ['otif'] });
  assert.equal(measure.otif, all.without);
  assert.notEqual(all.with_bad, all.without);
  assert.equal(await one(`select count(*) as n from core.fact_po_line p join raw.stock__po_lines r on r.po_line_id = p.po_line_id where r.status = 'cancelled' and r._seq = (select max(x._seq) from raw.stock__po_lines x where x.po_line_id = r.po_line_id)`), 0);
});

test('only Sunday nights are kept for good; reporting starts on the first whole month', async () => {
  assert.equal(await one(`select count(*) as n from mart.fact_stock_position where dayofweek(position_date) <> 0`), 0);
  const [span] = await s.sql(`select (select min(trading_date) from mart.fact_shop_day) as trading, (select min(period_end) from core.fact_sales) as sales, (select history_from from core.as_of) as history, (select as_of_date from core.as_of) as as_of`);
  assert.deepEqual(span, { trading: '2025-01-01', sales: '2025-01-05', history: '2025-01-01', as_of: '2026-06-07' });
});
