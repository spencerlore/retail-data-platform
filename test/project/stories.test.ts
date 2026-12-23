// The three stories planted in the data, at the figures the design gives.
//
// At the full size every figure has to land within a tenth of the design's, and percentages within 0.6 of a
// point unless a test says otherwise. The small estate has a third of the shops, so its pounds are smaller;
// there the shape is checked: the same shop, supplier and range stand out, and the same alerts would fire.

import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';

import { driversBy } from '../../platform/drivers.ts';
import type { DriverRow } from '../../platform/drivers.ts';
import { APRIL, MAY, near, nearPoints, num, only, start } from './start.ts';
import type { Started } from './start.ts';

let full: Started;
let small: Started;
before(async () => {
  [full, small] = await Promise.all([start({ scale: 'full' }), start({ scale: 'small' })]);
});
after(async () => {
  await full.close();
  await small.close();
});

const Q4 = { from: '2025-10-01', to: '2025-12-31' };
const Q1 = { from: '2026-01-01', to: '2026-03-31' };
const K = 1000;

/** What moved a measure between two periods along one dimension, biggest move first. */
async function movers(s: Started, measure: string, dimension: string, current: typeof MAY, previous: typeof MAY): Promise<(DriverRow & { change: number })[]> {
  const split = await driversBy(s.engine, s.project.semantic, { measure, current, previous }, dimension, s.platform.today);
  return split.rows.filter((r): r is DriverRow & { change: number } => r.change !== null && r.change !== 0);
}
const total = (rows: { change: number }[]): number => rows.reduce((sum, r) => sum + r.change, 0);

// ------------------------------------------------------------------------------------------------ A. the new supplier

test('A. lost sales go from about £24k in April to about £71k in May, and Maris Vale Nutrition is about £43k of it', async () => {
  const [april] = await full.query({ measures: ['lost_sales', 'late_lines'], time: APRIL });
  const [may] = await full.query({ measures: ['lost_sales', 'late_lines'], time: MAY });
  near(num(april, 'lost_sales'), 24 * K, 'lost sales in April');
  near(num(may, 'lost_sales'), 71 * K, 'lost sales in May');
  near(num(may, 'lost_sales') - num(april, 'lost_sales'), 47 * K, 'the rise in lost sales');
  near(num(april, 'late_lines'), 21, 'late lines in April');
  near(num(may, 'late_lines'), 66, 'late lines in May');

  const bySupplier = await movers(full, 'lost_sales', 'supplier', MAY, APRIL);
  assert.equal(bySupplier[0].value, 'Maris Vale Nutrition');
  near(bySupplier[0].change, 43 * K, "Maris Vale's share of the rise");
  assert.ok(bySupplier[0].change > total(bySupplier) / 2, 'one supplier is more than half of the rise');
  assert.ok(Math.abs(bySupplier[1].change) < 5 * K, `the next supplier moved ${bySupplier[1].change}`);
  assert.equal((await movers(full, 'lost_sales', 'department', MAY, APRIL))[0].value, 'Dog food');
  // Coast most by region.
  const byRegion = await full.query({ measures: ['lost_sales'], dimensions: ['region'], time: MAY, filters: only('supplier', 'Maris Vale Nutrition') });
  assert.equal(byRegion[0].region, 'Coast');
});

test('A. availability, normally about 97.5%, reads 93.1%, 91.4%, 93.9% and 94.6% over four weeks', async () => {
  const [normal] = await full.query({ measures: ['availability'], time: { from: '2026-01-01', to: '2026-05-10' } });
  nearPoints(num(normal, 'availability'), 97.5, 'availability before the slip');
  const weeks = await full.query({ measures: ['availability'], time: { grain: 'week', from: '2026-05-11', to: '2026-06-07' } });
  assert.deepEqual(weeks.map((w) => w.period), ['2026-05-11', '2026-05-18', '2026-05-25', '2026-06-01']);
  [93.1, 91.4, 93.9, 94.6].forEach((design, i) => nearPoints(num(weeks[i], 'availability'), design, `availability in the week of ${weeks[i].period}`));

  // By 7 June only Coast shops are still out of the dry dog food.
  const out = await full.query({ measures: ['lines_out'], dimensions: ['region'], filters: only('supplier', 'Maris Vale Nutrition') });
  assert.deepEqual(out.filter((r) => r.lines_out !== null).map((r) => r.region), ['Coast']);
  assert.ok(num(out[0], 'lines_out') >= 48, `${out[0].lines_out} Coast shop lines out`);
});

test('A. Maris Vale: 44 late lines in May, 35% on time in full, 19 days against 7 promised, the Coast drop longest', async () => {
  const bySupplier = await full.query({ measures: ['late_lines', 'otif', 'supplier_lead_time'], dimensions: ['supplier'], time: MAY });
  assert.equal(bySupplier[0].supplier, 'Maris Vale Nutrition');
  near(num(bySupplier[0], 'late_lines'), 44, "Maris Vale's late lines in May");
  nearPoints(num(bySupplier[0], 'otif'), 35, "Maris Vale's on time in full", 3.5);
  near(num(bySupplier[0], 'supplier_lead_time'), 19, "Maris Vale's lead time");
  for (const row of bySupplier.slice(1)) assert.ok(num(row, 'late_lines') <= 5, `${row.supplier} has ${row.late_lines} late lines`);

  const byDrop = await full.query({ measures: ['supplier_lead_time'], dimensions: ['delivery_drop'], time: MAY, filters: only('supplier', 'Maris Vale Nutrition') });
  assert.equal(byDrop[0].delivery_drop, 'Coast drop');
  // Its May orders are still outstanding on 8 June, so the wait is still growing: 26 days once they land.
  assert.ok(num(byDrop[0], 'supplier_lead_time') >= 20, `the Coast drop has waited ${byDrop[0].supplier_lead_time} days`);

  // The supplier it replaced: six days, about 95% on time in full.
  const [corbeck] = await full.query({ measures: ['otif', 'supplier_lead_time'], time: { from: '2025-01-01', to: '2026-02-28' }, filters: only('supplier', 'Corbeck Feeds') });
  near(num(corbeck, 'supplier_lead_time'), 6, "Corbeck Feeds' lead time");
  nearPoints(num(corbeck, 'otif'), 95, "Corbeck Feeds' on time in full", 2.5);
});

test('A. the small estate tells the same story', async () => {
  const [april] = await small.query({ measures: ['lost_sales'], time: APRIL });
  const [may] = await small.query({ measures: ['lost_sales'], time: MAY });
  assert.ok(num(may, 'lost_sales') > num(april, 'lost_sales') * 2, `${april.lost_sales} to ${may.lost_sales}`);
  const bySupplier = await movers(small, 'lost_sales', 'supplier', MAY, APRIL);
  assert.equal(bySupplier[0].value, 'Maris Vale Nutrition');
  assert.ok(bySupplier[0].change > total(bySupplier) / 2);
  const weeks = await small.query({ measures: ['availability'], time: { grain: 'week', from: '2026-05-11', to: '2026-06-07' } });
  for (const week of weeks) assert.ok(num(week, 'availability') < 0.95, `${week.period}: ${week.availability}`);
  const late = await small.query({ measures: ['late_lines'], dimensions: ['supplier'], time: MAY });
  assert.equal(late[0].supplier, 'Maris Vale Nutrition');
  for (const row of late.slice(1)) assert.ok(num(row, 'late_lines') <= 5);
});

// ------------------------------------------------------------------------------------------------ B. roadworks at Hexby

test('B. Hexby loses a third of its customers from 4 May: 2,050 a week to 1,400, £159k in April to £113k in May', async () => {
  for (const s of [full, small]) {
    const hexby = only('store', 'Hexby');
    const before = await s.query({ measures: ['transactions'], time: { grain: 'week', from: '2026-04-06', to: '2026-05-03' }, filters: hexby });
    const during = await s.query({ measures: ['transactions'], time: { grain: 'week', from: '2026-05-04', to: '2026-05-31' }, filters: hexby });
    const mean = (rows: typeof before): number => rows.reduce((sum, r) => sum + num(r, 'transactions'), 0) / rows.length;
    assert.equal(before.length, 4);
    assert.equal(during.length, 4);
    near(mean(before), 2050, 'weekly customers before the roadworks', 0.05);
    near(mean(during), 1400, 'weekly customers during the roadworks', 0.05);
    const [april] = await s.query({ measures: ['takings'], time: APRIL, filters: hexby });
    const [may] = await s.query({ measures: ['takings', 'lfl_growth'], time: MAY, filters: hexby });
    near(num(april, 'takings'), 159 * K, "Hexby's takings in April");
    near(num(may, 'takings'), 113 * K, "Hexby's takings in May");
    nearPoints(num(may, 'lfl_growth'), -29, "Hexby's like-for-like in May", 1.5);
  }
});

test('B. the group is +2.1% (+£55k) on last year in April and -0.3% (-£8k) in May, and Hexby is about £50k of the £63k swing', async () => {
  const [april] = await full.query({ measures: ['lfl_growth', 'lfl_variance'], time: APRIL });
  const [may] = await full.query({ measures: ['lfl_growth', 'lfl_variance'], time: MAY });
  nearPoints(num(april, 'lfl_growth'), 2.1, 'like-for-like in April', 0.2);
  nearPoints(num(may, 'lfl_growth'), -0.3, 'like-for-like in May', 0.1);
  near(num(april, 'lfl_variance'), 55 * K, 'up on last year in April');
  near(num(may, 'lfl_variance'), -8 * K, 'down on last year in May');
  near(num(may, 'lfl_variance') - num(april, 'lfl_variance'), -63 * K, 'the swing');

  const byShop = await movers(full, 'lfl_variance', 'store', MAY, APRIL);
  assert.equal(byShop[0].value, 'Hexby');
  near(byShop[0].change, -50 * K, "Hexby's share of the swing");
  assert.ok(byShop[0].change < total(byShop) / 2, 'one shop is more than half of the swing');
  assert.ok(Math.abs(byShop[1].change) < 8 * K);

  // Every other shop is between -3% and +6% in May. The list starts with the worst, and that is Hexby.
  const shops = await full.query({ measures: ['lfl_growth'], dimensions: ['store'], time: MAY });
  const compared = shops.filter((r) => r.lfl_growth !== null);
  assert.equal(compared.length, 22);
  assert.equal(compared[0].store, 'Hexby');
  for (const row of compared.slice(1)) assert.ok(num(row, 'lfl_growth') >= -0.03 && num(row, 'lfl_growth') <= 0.06, `${row.store}: ${row.lfl_growth}`);
});

test('B. in the small estate Hexby is still the shop behind the fall', async () => {
  const byShop = await movers(small, 'lfl_variance', 'store', MAY, APRIL);
  assert.equal(byShop[0].value, 'Hexby');
  near(byShop[0].change, -50 * K, "Hexby's share of the swing");
  assert.ok(byShop[0].change < total(byShop) / 2);
  const shops = await small.query({ measures: ['lfl_growth'], dimensions: ['store'], time: MAY });
  for (const row of shops.filter((r) => r.lfl_growth !== null && r.store !== 'Hexby')) assert.ok(num(row, 'lfl_growth') >= -0.03 && num(row, 'lfl_growth') <= 0.06, `${row.store}: ${row.lfl_growth}`);
});

// ------------------------------------------------------------------------------------------------ C. Christmas over-bought

test('C. Christmas 2025: 18 lines, 41,000 units, 56% sold at full price against 91% for Summer 2025, 2,000 left', async () => {
  const ranges = await full.query({ measures: ['full_price_sell_through', 'range_units_bought'], dimensions: ['range'] });
  const of = (name: string) => ranges.find((r) => r.range === name);
  nearPoints(num(of('Christmas 2025'), 'full_price_sell_through'), 56, 'Christmas 2025 sell-through', 1);
  nearPoints(num(of('Summer 2025'), 'full_price_sell_through'), 91, 'Summer 2025 sell-through', 1);
  assert.equal(num(of('Christmas 2025'), 'range_units_bought'), 41000);
  const [lines] = await full.sql(`select count(*) as n from core.dim_product where range = 'Christmas 2025' and department = 'Seasonal'`);
  assert.equal(lines.n, 18);
  const [left] = await full.sql(`
    select sum(f.on_hand_units) as units
    from mart.fact_stock_position f join core.dim_product d on d.product_key = f.product_key
    where d.range = 'Christmas 2025' and f.position_date = date '2026-06-07'`);
  near(num(left, 'units'), 2000, 'Christmas units still in stock');
  for (const s of [small]) {
    const few = await s.query({ measures: ['full_price_sell_through'], dimensions: ['range'] });
    nearPoints(num(few.find((r) => r.range === 'Christmas 2025'), 'full_price_sell_through'), 56, 'Christmas 2025 sell-through, small', 3);
    nearPoints(num(few.find((r) => r.range === 'Summer 2025'), 'full_price_sell_through'), 91, 'Summer 2025 sell-through, small', 3);
  }
});

test('C. markdowns are about £14k in Q4 2025 and £66k in Q1 2026, nearly all of it the Christmas range', async () => {
  const [q4] = await full.query({ measures: ['markdown_value'], time: Q4 });
  const [q1] = await full.query({ measures: ['markdown_value'], time: Q1 });
  near(num(q4, 'markdown_value'), 14 * K, 'markdowns in Q4 2025');
  near(num(q1, 'markdown_value'), 66 * K, 'markdowns in Q1 2026');
  near(num(q1, 'markdown_value') - num(q4, 'markdown_value'), 52 * K, 'the rise in markdowns');
  for (const s of [full, small]) {
    const byRange = await movers(s, 'markdown_value', 'range', Q1, Q4);
    assert.equal(byRange[0].value, 'Christmas 2025');
    assert.ok(byRange[0].change > total(byRange) * 0.9, 'nearly all of the rise is one range');
  }
  // Clearance prices ran from Monday 29 December to Sunday 1 February.
  const [span] = await full.sql(`
    select min(f.period_end) as first_day, max(f.week_ending) as last_week
    from core.fact_sales f join core.dim_product d on d.product_key = f.product_key
    where d.range = 'Christmas 2025' and f.price_type = 'Clearance'`);
  assert.deepEqual(span, { first_day: '2025-12-31', last_week: '2026-02-01' });
  // And Seasonal has the lowest margin % this year.
  for (const s of [full, small]) {
    const margins = await s.query({ measures: ['margin_rate'], dimensions: ['department'], time: { from: '2026-01-01', to: '2026-06-08' } });
    assert.equal(margins[margins.length - 1].department, 'Seasonal');
  }
});

// ------------------------------------------------------------------------------------------------ the three questions

// What each answer has to say first, what else it has to name, and the note it has to rest on.
const QUESTIONS: { question: string; leads: RegExp; names: string[]; note: RegExp }[] = [
  {
    question: 'Why did lost sales go up last month?',
    leads: /^Lost sales \(estimate\) rose £[\d.]+K \(\d+\.\d%\), from £[\d.]+K in Apr 2026 to £[\d.]+K in May 2026\. By supplier, Maris Vale Nutrition accounts for £[\d.]+K of it\./,
    names: ['Maris Vale Nutrition'],
    note: /Supplier change/,
  },
  {
    question: 'Why were we down on last year in May?',
    leads: /^Up or down on last year \(£\) fell £[\d.]+K, from £[\d.]+K in Apr 2026 to -£[\d.]+K in May 2026\. Hexby accounts for £5\d\.\dK of it\./,
    names: ['Hexby'],
    note: /roadworks/,
  },
  {
    question: 'Why did markdowns go up last quarter?',
    leads: /^Markdowns rose £[\d.]+K, from £[\d.]+K in Q4 2025 to £[\d.]+K in Q1 2026\. By department, Seasonal accounts for all of it\./,
    names: ['Seasonal', 'by range, Christmas 2025, up'],
    note: /Christmas 2025 buy/,
  },
];

for (const { question, leads, names, note } of QUESTIONS) {
  test(`"${question}" names the right thing first, at both sizes, and rests on the right note`, async () => {
    for (const s of [full, small]) {
      const turn = await s.platform.ask(question);
      assert.equal(turn.answer.kind, 'drivers');
      assert.match(turn.answer.text, leads);
      for (const name of names) assert.ok(turn.answer.text.includes(name), `${name} is not in: ${turn.answer.text}`);
      assert.ok(turn.answer.sources.some((hit) => note.test(hit.title)), turn.answer.sources.map((h) => h.title).join(' | '));
      assert.ok(turn.steps.some((step) => step.tool === 'find_drivers'));
    }
  });
}

test('at the full size the answers carry the design\'s figures', async () => {
  const text = async (question: string): Promise<string> => (await full.platform.ask(question)).answer.text;
  const pounds = (found: RegExpExecArray | null, at: number): number => Number(found?.[at]) * K;
  const lost = /rose £([\d.]+)K .*Maris Vale Nutrition accounts for £([\d.]+)K/.exec(await text('Why did lost sales go up last month?'));
  near(pounds(lost, 1), 47 * K, 'the rise in lost sales, as said');
  near(pounds(lost, 2), 43 * K, "Maris Vale's part, as said");
  const down = /fell £([\d.]+)K, from £([\d.]+)K in Apr 2026 to -£([\d.]+)K in May 2026\. Hexby accounts for £([\d.]+)K/.exec(await text('Why were we down on last year in May?'));
  near(pounds(down, 1), 63 * K, 'the swing, as said');
  near(pounds(down, 2), 55 * K, 'up on last year in April, as said');
  near(pounds(down, 3), 8 * K, 'down on last year in May, as said');
  near(pounds(down, 4), 50 * K, "Hexby's part, as said");
  const marked = /rose £([\d.]+)K, from £([\d.]+)K in Q4 2025 to £([\d.]+)K in Q1 2026/.exec(await text('Why did markdowns go up last quarter?'));
  near(pounds(marked, 1), 52 * K, 'the rise in markdowns, as said');
  near(pounds(marked, 2), 14 * K, 'markdowns in Q4, as said');
  near(pounds(marked, 3), 66 * K, 'markdowns in Q1, as said');
});
