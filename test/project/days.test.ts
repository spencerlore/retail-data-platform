// The days after the first load: every day loads and builds, the events the design schedules arrive and
// show in the numbers, and a delivery that goes wrong is caught.

import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';

import { addDays } from '../../platform/text.ts';
import type { RunReport, Scale } from '../../platform/types.ts';
import { near, nearPoints, num, only, start } from './start.ts';
import type { Started } from './start.ts';

const END = '2026-07-05';
/** The one check that is meant to fail, and the one day it fails on. */
const LATE_Z_READ = { day: '2026-06-09', check: 'z_read_for_every_open_shop' };

const rules = (report: RunReport): string[] => report.alerts.map((a) => a.rule).sort();

/** Runs every day to the end of the calendar, stopping on the way to look at what the design says happens. */
async function runCalendar(s: Started, stops: Record<string, (report: RunReport) => Promise<void>>): Promise<Map<string, RunReport>> {
  const reports = new Map<string, RunReport>([[s.platform.today, s.report]]);
  while (s.platform.today < END) {
    const report = await s.platform.advance();
    reports.set(report.day, report);
    for (const load of report.loads) {
      assert.equal(load.status, 'loaded', `${report.day} ${load.file}: ${load.reason}`);
      assert.equal(load.rowsRejected, 0, `${report.day} ${load.file}`);
    }
    for (const step of report.steps) assert.notEqual(step.status, report.day === LATE_Z_READ.day && step.kind === 'test' ? '' : 'failed', `${report.day} ${step.step}: ${step.detail}`);
    const failed = report.tests.filter((t) => !t.passed).map((t) => t.name);
    assert.deepEqual(failed, report.day === LATE_Z_READ.day ? [LATE_Z_READ.check] : [], `checks failing on ${report.day}`);
    await stops[report.day]?.(report);
  }
  assert.equal(s.platform.today, END);
  await assert.rejects(() => s.platform.advance(), /no more days/);
  return reports;
}

test('at full: 27 days load and build, and the design\'s clock keeps time', { timeout: 300_000 }, async () => {
  const s = await start({ scale: 'full' });
  try {
    // Monday 8 June, the opening run: four rules are already true, so the feed opens on the live stories.
    assert.deepEqual(rules(s.report), ['availability-low', 'down-on-last-year', 'late-lines-month', 'lost-sales-month']);
    const opening = new Map(s.report.alerts.map((a) => [a.rule, a]));
    assert.equal(opening.get('lost-sales-month')?.notify, 'ops');
    assert.match(opening.get('lost-sales-month')?.text ?? '', /Maris Vale Nutrition/);
    assert.match(opening.get('late-lines-month')?.text ?? '', /Maris Vale Nutrition/);
    assert.equal(opening.get('down-on-last-year')?.notify, 'md');
    assert.match(opening.get('down-on-last-year')?.text ?? '', /Hexby/);
    assert.match(opening.get('availability-low')?.text ?? '', /94\.\d%/);

    const week = (ending: string) => ({ from: addDays(ending, -6), to: ending });
    const reports = await runCalendar(s, {
      // Tuesday 9 June: shop 003's Z-read is missing. The check fails and Lucan is told.
      '2026-06-09': async (report) => {
        assert.deepEqual(rules(report), ['failed-checks']);
        assert.equal(report.alerts[0].notify, 'fd');
        assert.equal(report.alerts[0].severity, 'problem');
        assert.deepEqual(report.alerts[0].detail?.map((row) => row.store_key), ['003']);
      },
      // Wednesday 10 June: its rows arrive and the check passes.
      '2026-06-10': async (report) => {
        assert.deepEqual(rules(report), []);
        const [row] = await s.sql(`select count(*) as n from staging.stg_till_summary where store_key = '003' and trading_date = date '2026-06-08'`);
        assert.equal(row.n, 1);
      },
      // Thursday 11 June: the file shows Maris Vale's delivery reaching the Coast drop the day before.
      '2026-06-11': async () => {
        const [coast] = await s.sql(`
          select count(*) as n, count(*) filter (where received_date = date '2026-06-10') as arrived, avg(lead_time_days) as days
          from core.fact_po_line
          where supplier_key = 'S1024' and deliver_to = 'Coast drop' and due_date between date '2026-05-01' and date '2026-05-31'`);
        assert.equal(coast.n, 20);
        assert.equal(coast.arrived, 16);
        near(num(coast, 'days'), 26, 'days the Coast drop waited for its May orders');
        const [all] = await s.query({ measures: ['supplier_lead_time', 'otif'], time: { from: '2026-05-01', to: '2026-05-31' }, filters: only('supplier', 'Maris Vale Nutrition') });
        near(num(all, 'supplier_lead_time'), 19, "Maris Vale's lead time on May orders");
      },
      // Monday 15 June: availability is back to 97.2% and the rule goes quiet. The weekly notes go out.
      '2026-06-15': async (report) => {
        assert.deepEqual(rules(report), []);
        const [row] = await s.query({ measures: ['availability', 'lost_sales'], time: week('2026-06-14') });
        nearPoints(num(row, 'availability'), 97.2, 'availability in the week to 14 June');
        near(num(row, 'lost_sales'), 7000, 'lost sales in the week to 14 June', 0.15);
        assert.deepEqual(report.digests.map((d) => `${d.rule} to ${d.to}`), ['monday-trading to md', 'availability-note to ops', 'range-note to buy']);
      },
      // Monday 22 June: a Maris Vale order due 12 June is still outstanding. Availability is 93.8% and two rules fire.
      '2026-06-22': async (report) => {
        assert.deepEqual(rules(report), ['availability-low', 'lost-sales-week']);
        const [row] = await s.query({ measures: ['availability', 'lost_sales'], time: week('2026-06-21') });
        nearPoints(num(row, 'availability'), 93.8, 'availability in the week to 21 June');
        // The design says £17k. The lines that ran out are the cheaper half of the eight, and it comes to £14k.
        assert.ok(num(row, 'lost_sales') > 12500 && num(row, 'lost_sales') < 18700, `lost sales in the week to 21 June: ${row.lost_sales}`);
        const [open] = await s.sql(`select count(*) as n from core.fact_po_line where supplier_key = 'S1024' and due_date = date '2026-06-12' and received_date is null`);
        assert.equal(open.n, 12);
        assert.match(report.alerts.find((a) => a.rule === 'lost-sales-week')?.text ?? '', /Maris Vale Nutrition/);
      },
      // Monday 29 June: the ring road reopened a week early. Hexby's week is back to -3% and Odette's note says so.
      '2026-06-29': async (report) => {
        assert.deepEqual(rules(report), []);
        const [hexby] = await s.query({ measures: ['lfl_growth'], time: week('2026-06-28'), filters: only('store', 'Hexby') });
        nearPoints(num(hexby, 'lfl_growth'), -3, "Hexby's like-for-like in the week to 28 June", 0.5);
        const [before] = await s.query({ measures: ['lfl_growth'], time: week('2026-06-21'), filters: only('store', 'Hexby') });
        assert.ok(num(before, 'lfl_growth') < -0.3);
        const note = report.digests.find((d) => d.rule === 'monday-trading');
        assert.ok(note?.lines.some((line) => /biggest move in takings \(inc VAT\) was Hexby, up/.test(line)), note?.lines.join(' '));
        const [row] = await s.query({ measures: ['availability'], time: week('2026-06-28') });
        assert.ok(num(row, 'availability') > 0.965);
      },
      // Wednesday 1 July: the margin note goes to Lucan.
      '2026-07-01': async (report) => {
        assert.deepEqual(report.digests.map((d) => `${d.rule} to ${d.to}`), ['margin-note to fd']);
        assert.match(report.digests[0].lines[0], /^Margin % was \d\d\.\d% last month/);
        assert.ok(report.digests[0].lines.some((line) => /z_read_for_every_open_shop/.test(line)), 'the note lists the check that failed in June');
      },
    });

    // Nothing else was raised on any other day, and notes went out on Mondays and the first of the month only.
    const quiet = [...reports].filter(([day]) => !['2026-06-08', '2026-06-09', '2026-06-22'].includes(day));
    for (const [day, report] of quiet) assert.deepEqual(rules(report), [], `alerts on ${day}`);
    const noteDays = [...reports].filter(([, r]) => r.digests.length > 0).map(([day]) => day);
    assert.deepEqual(noteDays, ['2026-06-15', '2026-06-22', '2026-06-29', '2026-07-01']);
    // The price rise keyed after today took effect on Monday 22 June.
    const [rise] = await s.sql(`select count(*) as n from core.product_price where valid_from = date '2026-06-22'`);
    assert.equal(rise.n, 4);
    // Stock: Sundays for ever, and the nights since the last one.
    const nights = await s.sql(`select distinct position_date from mart.fact_stock_position where position_date > date '2026-06-07' order by 1`);
    assert.deepEqual(nights.map((n) => n.position_date), ['2026-06-14', '2026-06-21', '2026-06-28', '2026-06-29', '2026-06-30', '2026-07-01', '2026-07-02', '2026-07-03', '2026-07-04']);
  } finally {
    await s.close();
  }
});

test('at small: the same days, the same alerts', { timeout: 300_000 }, async () => {
  const s = await start({ scale: 'small' });
  try {
    assert.deepEqual(rules(s.report), ['availability-low', 'down-on-last-year', 'late-lines-month', 'lost-sales-month']);
    const reports = await runCalendar(s, {});
    const raised = [...reports].filter(([, r]) => r.alerts.length > 0).map(([day, r]) => `${day}: ${rules(r).join(', ')}`);
    assert.deepEqual(raised, [
      '2026-06-08: availability-low, down-on-last-year, late-lines-month, lost-sales-month',
      '2026-06-09: failed-checks',
      '2026-06-22: availability-low, lost-sales-week',
    ]);
    const hexbyNote = reports.get('2026-06-29')?.digests.find((d) => d.rule === 'monday-trading');
    assert.ok(hexbyNote?.lines.some((line) => /was Hexby, up/.test(line)));
  } finally {
    await s.close();
  }
});

for (const scale of ['small'] as Scale[]) {
  test(`a delivery that goes wrong is caught (${scale})`, { timeout: 120_000 }, async () => {
    const s = await start({ scale });
    try {
      const takings = async (): Promise<number> => num((await s.sql('select sum(takings) as n from staging.stg_till_summary'))[0], 'n');
      const online = async (): Promise<number> => num((await s.query({ measures: ['net_sales'], filters: only('channel', 'Online') }))[0], 'net_sales');
      const stock = async (): Promise<number> => num((await s.query({ measures: ['stock_value'] }))[0], 'stock_value');

      // 9 June. The Z-read arrives twice: the copy is skipped and nothing is counted twice.
      const onlineBefore = await online();
      let report = await s.platform.advance([{ kind: 'duplicate', source: 'pos', table: 'till_summary' }, { kind: 'rename_column', source: 'web', table: 'order_lines', column: 'line_amount', to: 'line_total' }]);
      const copies = report.loads.filter((l) => l.table === 'till_summary');
      assert.deepEqual(copies.map((l) => l.status), ['loaded', 'skipped']);
      const [byHand] = await s.sql('select sum(takings - non_merchandise) as n from (select distinct store_no, trading_date, takings, non_merchandise from raw.pos__till_summary) as z');
      assert.equal(await takings(), num(byHand, 'n'));
      // The same day the website renames a column: the file is kept out, online sales stand as they were, and Lucan is told which column.
      const web = report.loads.find((l) => l.table === 'order_lines');
      assert.equal(web?.status, 'quarantined');
      assert.equal(await online(), onlineBefore);
      const told = report.alerts.find((a) => a.rule === 'file-problems' && a.severity === 'problem');
      assert.equal(told?.notify, 'fd');
      assert.match(told?.text ?? '', /no line_amount column/);
      assert.match(told?.text ?? '', /line_total/);

      // 10 June. A tenth of the takings cells hold text: those rows are rejected and counted, and the Z-read check fails for those shops.
      report = await s.platform.advance([{ kind: 'bad_values', source: 'pos', table: 'till_summary', column: 'takings', share: 0.1 }]);
      const spoiled = report.loads.find((l) => l.table === 'till_summary');
      assert.equal(spoiled?.status, 'loaded');
      assert.ok((spoiled?.rowsRejected ?? 0) >= 1);
      assert.ok(report.tests.some((t) => t.name === 'z_read_for_every_open_shop' && !t.passed));
      const counted = report.alerts.find((a) => a.rule === 'file-problems' && a.severity === 'warning');
      assert.match(counted?.text ?? '', /broke the contract/);

      // 11 to 13 June. No stock file: stock stays at the last position, and after two days Garrick is told.
      const stockBefore = await stock();
      const fresh: string[] = [];
      for (let i = 0; i < 3; i++) {
        report = await s.platform.advance([{ kind: 'missing', source: 'stock', table: 'positions' }]);
        assert.equal(await stock(), stockBefore);
        fresh.push(...report.alerts.filter((a) => a.rule === 'late-files').map((a) => `${report.day} for ${a.notify}: ${a.title}`));
      }
      assert.deepEqual(fresh, ['2026-06-13 for ops: Source file late: stock.positions']);
      const [latest] = await s.sql('select max(position_date) as day from mart.fact_stock_position');
      assert.equal(latest.day, '2026-06-09');
    } finally {
      await s.close();
    }
  });
}
