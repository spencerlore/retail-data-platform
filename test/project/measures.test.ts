// The headline measures against SQL written by hand, most of it against staging so the two sides share as
// little as they can.

import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';

import { MAY, num, only, start } from './start.ts';
import type { Started } from './start.ts';

let s: Started;
before(async () => {
  s = await start();
});
after(async () => {
  await s.close();
});

const LAST_WEEK = { from: '2026-06-01', to: '2026-06-07' };
const close = (actual: number, expected: number, what: string): void => {
  assert.ok(Math.abs(actual - expected) <= 1e-6 * Math.max(1, Math.abs(expected)), `${what}: ${actual} against ${expected}`);
};

test('net sales is what the tills and the website took, before VAT, after discounts and refunds', async () => {
  const [row] = await s.query({ measures: ['net_sales', 'units'], time: LAST_WEEK });
  const [tills] = await s.sql(`
    select
      sum(case when line_type = 'REFUND' then -1 else 1 end * (gross_amount - discount_amount - vat_amount)) as net,
      sum(case when line_type = 'REFUND' then -units else units end) as units
    from src.pos__product_sales
    where week_ending = date '2026-06-07'`);
  const [web] = await s.sql(`
    select
      sum(case when dispatched_date between date '2026-06-01' and date '2026-06-07' then line_amount - discount_amount - vat_amount else 0 end)
        - sum(case when returned_date between date '2026-06-01' and date '2026-06-07' then line_amount - discount_amount - vat_amount else 0 end) as net,
      sum(case when dispatched_date between date '2026-06-01' and date '2026-06-07' then quantity else 0 end)
        - sum(case when returned_date between date '2026-06-01' and date '2026-06-07' then quantity else 0 end) as units
    from src.web__order_lines
    where status in ('dispatched', 'returned') and barcode <> 'DELIVERY'`);
  close(num(row, 'net_sales'), num(tills, 'net') + num(web, 'net'), 'net sales last week');
  close(num(row, 'units'), num(tills, 'units') + num(web, 'units'), 'units last week');

  // The website is about 8% of the year.
  const year = { from: '2025-06-09', to: '2026-06-07' };
  const [all] = await s.query({ measures: ['net_sales'], time: year });
  const [online] = await s.query({ measures: ['net_sales'], time: year, filters: only('channel', 'Online') });
  const total = num(all, 'net_sales');
  assert.ok(total > 29.5e6 && total < 34.5e6, `a year of net sales is £${(total / 1e6).toFixed(1)}m, and the design says about £32m`);
  const share = num(online, 'net_sales') / total;
  assert.ok(share > 0.07 && share < 0.09, `online is ${(share * 100).toFixed(1)}% of net sales`);
});

test('a month of net sales is the weeks inside it and a share of the weeks that cross its ends', async () => {
  // May 2026 runs Friday 1st to Sunday 31st: the week ending 3 May is split, the other four are whole.
  const [row] = await s.query({ measures: ['net_sales'], time: MAY, filters: only('channel', 'Shop') });
  const [byHand] = await s.sql(`
    with weeks as (
      select store_no, week_ending,
        sum(case when line_type = 'REFUND' then -1 else 1 end * (gross_amount - discount_amount - vat_amount)) as net
      from src.pos__product_sales
      where week_ending between date '2026-05-03' and date '2026-05-31'
      group by store_no, week_ending
    ),
    shares as (
      select store_no,
        sum(case when trading_date >= date '2026-05-01' then takings - non_merchandise else 0 end) / sum(takings - non_merchandise) as in_may
      from src.pos__till_summary
      where trading_date between date '2026-04-27' and date '2026-05-03'
      group by store_no
    )
    select sum(case when w.week_ending = date '2026-05-03' then w.net * s.in_may else w.net end) as net
    from weeks w join shares s on s.store_no = w.store_no`);
  // Each row is rounded to the penny when it is split, so the two agree to within a few pounds.
  assert.ok(Math.abs(num(row, 'net_sales') - num(byHand, 'net')) < 25, `${num(row, 'net_sales')} against ${num(byHand, 'net')}`);
});

test('gross margin is net sales less cost at the cost price in force, and margin % is one over the other', async () => {
  const [row] = await s.query({ measures: ['net_sales', 'gross_margin', 'margin_rate'], time: LAST_WEEK, filters: only('channel', 'Shop') });
  const [byHand] = await s.sql(`
    with priced as (
      select s.sku, s.units, s.line_type, s.gross_amount - s.discount_amount - s.vat_amount as net,
        (select h.cost_price from staging.stg_price_history h where h.sku = s.sku and h.effective_date <= s.week_ending order by h.effective_date desc limit 1) as cost_price
      from src.pos__product_sales s
      where s.week_ending = date '2026-06-07' and s.sku not like 'DK%'
    )
    select
      sum(case when line_type = 'REFUND' then -1 else 1 end * net) as net,
      sum(case when line_type = 'REFUND' then -1 else 1 end * units * cost_price) as cost
    from priced`);
  const [scanned] = await s.sql(`select sum(net_sales) as net, sum(cost) as cost, sum(gross_margin) as margin from core.fact_sales where week_ending = date '2026-06-07' and store_key <> 'WEB' and not is_dept_key`);
  close(num(scanned, 'net'), num(byHand, 'net'), 'scanned net sales');
  close(num(scanned, 'cost'), num(byHand, 'cost'), 'cost of scanned sales');
  const [fact] = await s.sql(`select sum(net_sales) as net, sum(gross_margin) as margin from core.fact_sales where week_ending = date '2026-06-07' and store_key <> 'WEB'`);
  close(num(row, 'gross_margin'), num(fact, 'margin'), 'gross margin');
  close(num(row, 'margin_rate'), num(fact, 'margin') / num(fact, 'net'), 'margin %');
  assert.ok(num(row, 'margin_rate') > 0.36 && num(row, 'margin_rate') < 0.45, `margin % is ${num(row, 'margin_rate')}`);
});

test('like-for-like counts a shop only on days it traded this year and on the same weekday last year', async () => {
  const [row] = await s.query({ measures: ['lfl_variance', 'lfl_base', 'lfl_growth'], time: MAY });
  const [byHand] = await s.sql(`
    select
      sum((t.takings - t.non_merchandise) - (ly.takings - ly.non_merchandise)) as variance,
      sum(ly.takings - ly.non_merchandise) as base,
      count(distinct t.store_no) as shops
    from src.pos__till_summary t
    join src.pos__till_summary ly
      on ly.store_no = t.store_no
     and ly.trading_date = t.trading_date - 364
    where t.trading_date between date '2026-05-01' and date '2026-05-31'`);
  close(num(row, 'lfl_variance'), num(byHand, 'variance'), 'up or down on last year');
  close(num(row, 'lfl_base'), num(byHand, 'base'), 'like-for-like base');
  close(num(row, 'lfl_growth'), num(byHand, 'variance') / num(byHand, 'base'), 'like-for-like growth');
  // 22 shops: not Old Wendle, which closed, and not Sallow Quay, which has no last year yet.
  assert.equal(num(byHand, 'shops'), 22);

  // The old report's way, with every shop's takings in both years, gives a different and flattering answer
  // for the autumn Sallow Quay opened in. Counting day by day does not.
  const november = { from: '2025-11-01', to: '2025-11-30' };
  const [proper] = await s.query({ measures: ['lfl_growth'], time: november });
  const [naive] = await s.sql(`
    select sum(case when trading_date >= date '2025-11-01' then takings - non_merchandise end)
      / sum(case when trading_date < date '2025-01-01' then takings - non_merchandise end) - 1 as growth
    from src.pos__till_summary
    where trading_date between date '2025-11-01' and date '2025-11-30' or trading_date between date '2024-11-02' and date '2024-12-01'`);
  assert.ok(num(naive, 'growth') > num(proper, 'lfl_growth') + 0.015, `all shops ${num(naive, 'growth')}, like for like ${num(proper, 'lfl_growth')}`);
  assert.ok(Math.abs(num(proper, 'lfl_growth') - 0.02) < 0.006);

  const closed = await s.query({ measures: ['lfl_variance', 'takings'], dimensions: ['store'], time: november, filters: only('store', 'Old Wendle', 'Sallow Quay') });
  assert.deepEqual(closed.map((r) => [r.store, r.lfl_variance, typeof r.takings]), [['Sallow Quay', null, 'number']], 'Sallow Quay takes money and has no like-for-like; Old Wendle has no rows');
});

test('takings, customers, spend and budget come from the Z-read and the budget sheet', async () => {
  const [row] = await s.query({ measures: ['takings', 'transactions', 'atv', 'budget', 'vs_budget'], time: LAST_WEEK });
  const [tills] = await s.sql(`select sum(takings - non_merchandise) as takings, sum(transactions) as transactions from src.pos__till_summary where trading_date between date '2026-06-01' and date '2026-06-07'`);
  const [sheet] = await s.sql(`select sum(budget_takings) as budget from src.sheets__budget where week_commencing = date '2026-06-01'`);
  close(num(row, 'takings'), num(tills, 'takings'), 'takings');
  close(num(row, 'transactions'), num(tills, 'transactions'), 'customers');
  close(num(row, 'atv'), num(tills, 'takings') / num(tills, 'transactions'), 'average transaction value');
  close(num(row, 'budget'), num(sheet, 'budget'), 'budget for a whole week');
  close(num(row, 'vs_budget'), num(tills, 'takings') / num(sheet, 'budget') - 1, 'against budget');
});

test('availability is the share of ranged, active lines in stock on Sunday night', async () => {
  const week = { from: '2026-05-18', to: '2026-05-24' };
  const [row] = await s.query({ measures: ['availability'], time: week });
  const [byHand] = await s.sql(`
    select
      count(*) filter (where p.on_hand > 0) as in_stock,
      count(*) as ranged
    from src.stock__positions p
    join src.stock__products d on d.sku = p.sku
    where p.position_date = date '2026-05-24' and p.ranged = 'Y' and d.status = 'active'`);
  close(num(row, 'availability'), num(byHand, 'in_stock') / num(byHand, 'ranged'), 'availability');

  // Out now: ranged lines at or below zero on the latest night.
  const [out] = await s.query({ measures: ['lines_out'] });
  const [outByHand] = await s.sql(`
    select count(*) as n
    from src.stock__positions p
    join src.stock__products d on d.sku = p.sku
    where p.position_date = date '2026-06-07' and p.ranged = 'Y' and d.status = 'active' and p.on_hand <= 0`);
  assert.equal(num(out, 'lines_out'), num(outByHand, 'n'));
});

test('lost sales is a week of each out line at full price, and only for lines out on Sunday night', async () => {
  const [row] = await s.query({ measures: ['lost_sales'], time: MAY });
  const [byHand] = await s.sql(`
    select sum(round(f.rate_of_sale * 7 * p.full_price_ex_vat, 2)) as lost, count(*) as rows_out
    from mart.fact_stock_position f
    join core.product_price p on p.sku = f.sku and f.position_date between p.valid_from and p.valid_to
    where f.position_date between date '2026-05-01' and date '2026-05-31'
      and dayofweek(f.position_date) = 0 and f.is_ranged and f.on_hand_units = 0 and f.out_flag = 1`);
  assert.ok(Math.abs(num(row, 'lost_sales') - num(byHand, 'lost')) < 1, `${num(row, 'lost_sales')} against ${num(byHand, 'lost')}`);
  const [stray] = await s.sql(`select count(*) as n from mart.fact_stock_position where lost_sales_est is not null and (out_flag = 0 or not is_week_end)`);
  assert.equal(num(stray, 'n'), 0);

  // The rate of sale is the product's, at that shop, over the four weeks before: one line checked by hand.
  const [line] = await s.sql(`
    select f.store_key, f.product_key, f.rate_of_sale
    from mart.fact_stock_position f
    where f.position_date = date '2026-04-19' and f.out_flag = 0 and f.is_ranged and f.sku = '618201' and f.store_key = '017'`);
  const [units] = await s.sql(`
    select sum(case when line_type = 'REFUND' then 0 else units end) as units
    from src.pos__product_sales
    where store_no = '017' and sku in ('104010', '618201') and week_ending between date '2026-03-22' and date '2026-04-12'`);
  close(num(line, 'rate_of_sale'), num(units, 'units') / 28, 'rate of sale of a renumbered line');
});

test('markdowns are clearance units at the gap between the full price and the clearance price', async () => {
  const quarter = { from: '2026-01-01', to: '2026-03-31' };
  const [row] = await s.query({ measures: ['markdown_value'], time: quarter });
  // Weeks wholly inside the quarter, straight from the tills and the price file.
  const [byHand] = await s.sql(`
    with sold as (
      select s.sku, s.week_ending, sum(s.units) as units
      from src.pos__product_sales s
      where s.price_type = 'FULL' and s.line_type = 'SALE' and s.week_ending between date '2026-01-11' and date '2026-03-29'
      group by s.sku, s.week_ending
    ),
    priced as (
      select o.sku, o.week_ending, o.units,
        (select h.retail_price from staging.stg_price_history h where h.sku = o.sku and h.effective_date <= o.week_ending order by h.effective_date desc limit 1) as now_price,
        (select h.reason from staging.stg_price_history h where h.sku = o.sku and h.effective_date <= o.week_ending order by h.effective_date desc limit 1) as reason,
        (select h.retail_price from staging.stg_price_history h where h.sku = o.sku and h.reason <> 'clearance' order by h.effective_date desc limit 1) as full_price
      from sold o
    )
    select sum(units * (round(full_price / 1.2, 2) - round(now_price / 1.2, 2))) as markdown
    from priced
    where reason = 'clearance'`);
  const [inFact] = await s.sql(`select sum(markdown_value) as markdown from core.fact_sales where week_ending between date '2026-01-11' and date '2026-03-29'`);
  close(num(inFact, 'markdown'), num(byHand, 'markdown'), 'markdowns in whole weeks');
  const [firstWeek] = await s.sql(`select sum(markdown_value) as markdown from core.fact_sales where week_ending = date '2026-01-04' and period_end = date '2026-01-04'`);
  close(num(row, 'markdown_value'), num(inFact, 'markdown') + num(firstWeek, 'markdown'), 'markdowns in the quarter');
});

test('stock at cost and weeks of cover are read on the latest night, never added across nights', async () => {
  const [row] = await s.query({ measures: ['stock_value', 'weekly_cost_of_sales', 'weeks_cover'] });
  const [byHand] = await s.sql(`
    select sum(greatest(p.on_hand, 0) * (
      select h.cost_price from staging.stg_price_history h where h.sku = p.sku and h.effective_date <= p.position_date order by h.effective_date desc limit 1
    )) as stock
    from src.stock__positions p
    where p.position_date = date '2026-06-07'`);
  close(num(row, 'stock_value'), num(byHand, 'stock'), 'stock at cost');
  const [rate] = await s.sql(`select sum(cost_rate_week) as cost from mart.fact_stock_position where position_date = date '2026-06-07'`);
  close(num(row, 'weeks_cover'), num(byHand, 'stock') / num(rate, 'cost'), 'weeks of cover');
  assert.ok(num(row, 'weeks_cover') > 2.5 && num(row, 'weeks_cover') < 6, `cover is ${num(row, 'weeks_cover')} weeks`);
  // A month of it is the month's last night, not four Sundays added up.
  const [april] = await s.query({ measures: ['stock_value'], time: { from: '2026-04-01', to: '2026-04-30' } });
  const [lastSunday] = await s.sql(`select sum(stock_cost) as stock from mart.fact_stock_position where position_date = date '2026-04-26'`);
  close(num(april, 'stock_value'), num(lastSunday, 'stock'), 'stock at the end of April');
});

test('on time in full, late lines and lead time come from the order lines, leaving out bad due dates', async () => {
  const [row] = await s.query({ measures: ['otif', 'late_lines', 'supplier_lead_time'], time: MAY });
  const [byHand] = await s.sql(`
    select
      avg(case when received_date <= due_date and qty_received >= qty_ordered then 1.0 else 0.0 end) as otif,
      count(*) filter (where not coalesce(received_date <= due_date and qty_received >= qty_ordered, false)) as late,
      avg(date_diff('day', order_date, coalesce(received_date, date '2026-06-07'))) as lead
    from src.stock__po_lines
    where status <> 'cancelled' and due_date >= order_date and due_date between date '2026-05-01' and date '2026-05-31'`);
  close(num(row, 'otif'), num(byHand, 'otif'), 'on time in full');
  assert.equal(num(row, 'late_lines'), num(byHand, 'late'));
  close(num(row, 'supplier_lead_time'), num(byHand, 'lead'), 'lead time');
});

test('full-price sell-through is full-price units over units bought, to date', async () => {
  const rows = await s.query({ measures: ['full_price_sell_through', 'range_units_bought', 'range_units_full_price'], dimensions: ['range'] });
  const byHand = await s.sql(`
    with bought as (
      select d.seasonal_range, sum(p.qty_received) as units
      from src.stock__po_lines p join src.stock__products d on d.sku = p.sku
      where d.seasonal_range is not null and p.status <> 'cancelled'
      group by d.seasonal_range
    ),
    sold as (
      select d.seasonal_range, sum(case when s.line_type = 'REFUND' then -s.units else s.units end) as units
      from src.pos__product_sales s
      join src.stock__products d on d.sku = s.sku
      where d.seasonal_range is not null and s.price_type = 'FULL'
        and not exists (
          select 1 from staging.stg_price_history h
          where h.sku = s.sku and h.reason = 'clearance' and h.effective_date <= s.week_ending
        )
      group by d.seasonal_range
    )
    select b.seasonal_range, b.units as bought, o.units as sold
    from bought b join sold o on o.seasonal_range = b.seasonal_range
    order by 1`);
  assert.equal(rows.length, 3);
  for (const expected of byHand) {
    const row = rows.find((r) => r.range === expected.seasonal_range);
    assert.equal(num(row, 'range_units_bought'), num(expected, 'bought'), String(expected.seasonal_range));
    close(num(row, 'range_units_full_price'), num(expected, 'sold'), `${expected.seasonal_range} full-price units`);
    close(num(row, 'full_price_sell_through'), num(expected, 'sold') / num(expected, 'bought'), `${expected.seasonal_range} sell-through`);
  }
});
