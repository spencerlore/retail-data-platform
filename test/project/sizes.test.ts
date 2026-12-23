// How long it takes and how big it is. The times are printed, not asserted beyond a generous ceiling,
// because they belong to the machine; the row counts are the project's.

import assert from 'node:assert/strict';
import { test } from 'node:test';

import type { Scale } from '../../platform/types.ts';
import { start } from './start.ts';

/** Rows the design expects at the end of the calendar; here the first load is checked, so a little under. */
const DESIGN: Record<string, [number, number]> = {
  'core.fact_sales': [36000, 250000],
  'mart.fact_stock_position': [24000, 164000],
  'mart.fact_shop_day': [6400, 21000],
  'mart.fact_range_week': [450, 1150],
};

for (const scale of ['small', 'full'] as Scale[]) {
  test(`at ${scale}: how long the first load takes, and how many rows every table holds`, async (t) => {
    const s = await start({ scale });
    try {
      const tables = await s.platform.catalog();
      const lines = tables.filter((table) => table.layer !== 'ops').map((table) => `${table.name.padEnd(30)} ${String(table.rows).padStart(8)}`);
      const load = s.report.steps.filter((step) => step.kind === 'load').reduce((sum, step) => sum + step.ms, 0);
      const build = s.report.steps.filter((step) => step.kind === 'model').reduce((sum, step) => sum + step.ms, 0);
      t.diagnostic(`start() at ${scale}: ${Math.round(s.ms)} ms (loading ${Math.round(load)} ms, building ${Math.round(build)} ms)`);
      for (const line of lines) t.diagnostic(line);

      const rows = new Map(tables.map((table) => [table.name, table.rows]));
      const largest = Math.max(...tables.map((table) => table.rows));
      assert.ok(largest < 300_000, `the largest table has ${largest} rows`);
      for (const [name, sizes] of Object.entries(DESIGN)) {
        const design = sizes[scale === 'small' ? 0 : 1];
        const actual = rows.get(name) ?? 0;
        assert.ok(actual > design * 0.5 && actual < design * 1.25, `${name}: ${actual} rows against the design's ${design}`);
      }
      assert.equal(rows.get('core.dim_store'), scale === 'small' ? 9 : 25);
      assert.equal(rows.get('core.dim_product'), scale === 'small' ? 67 : 157);
      assert.equal(rows.get('core.dim_supplier'), scale === 'small' ? 9 : 12);
      assert.equal(rows.get('core.bridge_sku'), scale === 'small' ? 66 : 164);
      assert.ok(s.ms < 60_000, `start() took ${Math.round(s.ms)} ms`);
    } finally {
      await s.close();
    }
  });
}
