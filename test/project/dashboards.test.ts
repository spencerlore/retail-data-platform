// The dashboards are laid out by rule from the questions people asked. These check that the rules, fed with
// this project's questions and data, give each person something worth opening.

import assert from 'node:assert/strict';
import { test } from 'node:test';

import { checkQuery } from '../../platform/semantic.ts';
import type { Dashboard, Scale } from '../../platform/types.ts';
import { num, start } from './start.ts';

const PEOPLE = ['md', 'fd', 'buy', 'ops', 'store'];
const board = (boards: Dashboard[], person: string): Dashboard => {
  const found = boards.find((b) => b.audience === person);
  assert.ok(found, `a dashboard for ${person}`);
  return found;
};

for (const scale of ['small', 'full'] as Scale[]) {
  test(`at ${scale}: every person gets a dashboard that leads with headline figures and has at least three kinds of chart`, async () => {
    const s = await start({ scale });
    try {
      const boards = s.platform.dashboards();
      assert.deepEqual(boards.map((b) => b.audience ?? 'overview'), ['overview', ...PEOPLE]);
      const answered = s.project.knowledge.questions.filter((q) => q.status === 'answered');
      for (const person of PEOPLE) {
        const mine = board(boards, person);
        // One tile for each question the person asked, each saying which question put it there.
        const asked = answered.filter((q) => q.askedBy === person).map((q) => q.id).sort();
        assert.deepEqual(mine.tiles.map((t) => t.question).sort(), asked, person);
        const kinds = mine.tiles.map((t) => t.kind);
        assert.ok(new Set(kinds).size >= 3, `${person} has ${[...new Set(kinds)].join(', ')}`);
        // Headline numbers first: two to four of them, then everything else.
        const headline = kinds.findIndex((k) => k !== 'kpi');
        assert.ok(headline >= 2 && headline <= 4, `${person} leads with ${headline} single figures`);
        assert.ok(!kinds.slice(headline).includes('kpi'), `${person}: a single figure sits below a chart`);
        assert.ok(kinds.includes('line'), `${person} has a trend`);
      }
      // Every tile on every dashboard can be asked and comes back with rows.
      for (const dashboard of boards) {
        for (const tile of dashboard.tiles) {
          assert.deepEqual(checkQuery(s.project.semantic, tile.query), [], tile.id);
          const data = await s.platform.tile(tile);
          assert.ok(data.result.rows.length > 0, `${tile.id} has no rows`);
          assert.ok(data.result.rows.some((row) => tile.query.measures.some((m) => row[m] !== null)), `${tile.id} has no figures`);
          if (tile.kind === 'kpi') {
            assert.equal(typeof data.result.rows[0][tile.query.measures[0]], 'number', tile.id);
            assert.equal(data.series?.length, 12, `${tile.id} has a year of months behind it`);
          }
          assert.ok(tile.why.length > 20, tile.id);
        }
      }
    } finally {
      await s.close();
    }
  });
}

test('the small estate, which the page opens on, gets the charts the questions were shaped for', async () => {
  const s = await start({ scale: 'small' });
  try {
    const boards = s.platform.dashboards();
    const kinds = (person: string): string[] => board(boards, person).tiles.map((t) => t.kind);
    assert.deepEqual(kinds('md'), ['kpi', 'kpi', 'kpi', 'line', 'line', 'bar', 'stacked', 'stacked']);
    assert.deepEqual(kinds('fd'), ['kpi', 'kpi', 'kpi', 'line', 'bar', 'stacked', 'table']);
    assert.deepEqual(kinds('buy'), ['kpi', 'kpi', 'table', 'table', 'bar', 'line', 'table', 'stacked', 'bar']);
    assert.deepEqual(kinds('ops'), ['kpi', 'kpi', 'kpi', 'line', 'stacked', 'bar', 'line', 'heatmap', 'heatmap']);
    assert.deepEqual(kinds('store'), ['kpi', 'kpi', 'kpi', 'line', 'bar', 'line', 'heatmap', 'heatmap']);

    // Bryony's dashboard offers the shop as a filter: pick Hexby and the headline numbers become hers.
    const hers = board(boards, 'store');
    assert.ok(hers.filters.includes('store'));
    const takings = hers.tiles.find((t) => t.kind === 'kpi' && t.query.measures[0] === 'takings');
    assert.ok(takings);
    const all = await s.platform.tile(takings);
    const hexby = await s.platform.tile(takings, [{ dimension: 'store', op: 'in', values: ['Hexby'] }]);
    assert.ok(num(hexby.result.rows[0], 'takings') < num(all.result.rows[0], 'takings') / 4);
    const trend = hers.tiles.find((t) => t.kind === 'line' && t.query.measures[0] === 'lfl_growth');
    assert.ok(trend);
    const weeks = (await s.platform.tile(trend, [{ dimension: 'store', op: 'in', values: ['Hexby'] }])).result.rows;
    assert.ok(num(weeks[weeks.length - 2], 'lfl_growth') < -0.3, 'her last whole week shows the roadworks');

    // Garrick's availability line shows the four bad weeks.
    const availability = board(boards, 'ops').tiles.find((t) => t.kind === 'line' && t.query.measures[0] === 'availability');
    assert.ok(availability);
    const series = (await s.platform.tile(availability)).result.rows.filter((r) => r.availability !== null);
    assert.equal(series.filter((r) => num(r, 'availability') < 0.95).length, 4);
  } finally {
    await s.close();
  }
});
