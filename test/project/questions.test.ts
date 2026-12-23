// The question box on this project's own questions: the eight the page offers, the ones the people asked,
// and the eval file.

import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';

import { runEvals } from '../../platform/agent.ts';
import { knowledgeIndex } from '../../platform/knowledge.ts';
import { keywordPlanner } from '../../platform/planner.ts';
import type { AgentTurn, Scale } from '../../platform/types.ts';
import { MAY, num, start } from './start.ts';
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

/** Asks a question on its own, the way a visitor's first question arrives. */
async function ask(s: Started, question: string): Promise<AgentTurn> {
  const { ask: askAgent } = await import('../../platform/agent.ts');
  return askAgent({ engine: s.engine, project: s.project, profile: s.platform.profile(), today: s.platform.today, planner: keywordPlanner, search: knowledgeIndex(s.project.knowledge) }, question);
}

test('"What were sales last week?" gives net sales for the week to Sunday', async () => {
  for (const s of [full, small]) {
    const turn = await ask(s, 'What were sales last week?');
    assert.equal(turn.answer.kind, 'result');
    assert.deepEqual(turn.answer.query, { measures: ['net_sales'], time: { from: '2026-06-01', to: '2026-06-07' } });
    const [byHand] = await s.sql(`select sum(net_sales) as n from core.fact_sales where week_ending = date '2026-06-07'`);
    assert.equal(turn.answer.result?.rows[0].net_sales, byHand.n);
    assert.match(turn.answer.text, /^Net sales \(ex VAT\) last week were £[\d.]+K\.$/);
  }
  const value = num((await ask(full, 'What were sales last week?')).answer.result?.rows[0], 'net_sales');
  assert.ok(value > 560_000 && value < 700_000, `a week of net sales is £${Math.round(value / 1000)}k`);
});

test('"Which suppliers were late last month?" puts Maris Vale Nutrition first with 44 lines and nobody else above 5', async () => {
  const turn = await ask(full, 'Which suppliers were late last month?');
  assert.equal(turn.answer.kind, 'result');
  assert.deepEqual(turn.answer.query, { measures: ['late_lines'], dimensions: ['supplier'], time: MAY });
  const rows = turn.answer.result?.rows ?? [];
  assert.equal(rows[0].supplier, 'Maris Vale Nutrition');
  assert.ok(num(rows[0], 'late_lines') >= 40 && num(rows[0], 'late_lines') <= 48);
  for (const row of rows.slice(1)) assert.ok(num(row, 'late_lines') <= 5, `${row.supplier}: ${row.late_lines}`);
  assert.match(turn.answer.text, /^Maris Vale Nutrition led on late order lines last month with 4\d/);
  assert.equal((await ask(small, 'Which suppliers were late last month?')).answer.result?.rows[0].supplier, 'Maris Vale Nutrition');
});

test('"Which lines are out of stock at Sallow Quay?" lists the dry dog food', async () => {
  for (const s of [full, small]) {
    const turn = await ask(s, 'Which lines are out of stock at Sallow Quay?');
    assert.equal(turn.answer.kind, 'result');
    assert.deepEqual(turn.answer.query, { measures: ['lines_out'], dimensions: ['product'], filters: [{ dimension: 'store', op: 'in', values: ['Sallow Quay'] }] });
    const out = (turn.answer.result?.rows ?? []).filter((row) => row.lines_out === 1).map((row) => String(row.product));
    const dogFood = out.filter((name) => /^Tibb's Own .*(Adult|Puppy|Senior|Small Breed)/.test(name));
    assert.equal(dogFood.length, s === full ? 8 : 3, out.join(', '));
    assert.ok(out.length <= dogFood.length + 4, 'little else is out there');
    assert.match(turn.answer.text, /out of stock now for (the )?Sallow Quay( shop)? as of 7 Jun 2026/);
  }
});

test('"Top 10 products by sales this year" gives ten, biggest first', async () => {
  const turn = await ask(full, 'Top 10 products by sales this year');
  assert.equal(turn.answer.kind, 'result');
  assert.deepEqual(turn.answer.query, { measures: ['net_sales'], dimensions: ['product'], time: { from: '2026-01-01', to: '2026-06-08' }, orderBy: [{ field: 'net_sales', dir: 'desc' }], limit: 10 });
  const values = (turn.answer.result?.rows ?? []).map((row) => num(row, 'net_sales'));
  assert.equal(values.length, 10);
  assert.deepEqual(values, [...values].sort((a, b) => b - a));
});

test('"What is like-for-like?" gives the meaning Lucan settled, and where it was settled', async () => {
  const turn = await ask(small, 'What is like-for-like?');
  assert.equal(turn.answer.kind, 'definition');
  assert.match(turn.answer.text, /^Like-for-like: Takings against the same weekday 364 days earlier/);
  assert.match(turn.answer.text, /Lucan Presswell \(finance Director\) owns the definition, and it was settled in "Decisions"/i);
  assert.equal(turn.answer.sources[0].ref, 'term:like-for-like');
});

test('the three why questions on the page are why answers (their figures are in the story tests)', async () => {
  for (const question of ['Why were we down on last year in May?', 'Why did lost sales go up last month?', 'Why did markdowns go up last quarter?']) {
    for (const s of [full, small]) assert.equal((await ask(s, question)).answer.kind, 'drivers', question);
  }
});

test('a question typed as it was asked in an interview gets the reading written down for it', async () => {
  const answered = small.project.knowledge.questions.filter((q) => q.status === 'answered');
  for (const question of answered) {
    const turn = await ask(small, question.question);
    assert.equal(turn.answer.kind, 'result', `${question.id}: ${turn.answer.text}`);
    assert.deepEqual([...(turn.answer.query?.measures ?? [])].sort(), [...question.measures].sort(), question.id);
    assert.deepEqual([...(turn.answer.query?.dimensions ?? [])].sort(), [...(question.dimensions ?? [])].sort(), question.id);
    assert.equal(turn.answer.query?.time?.grain, question.grain, question.id);
    assert.ok((turn.answer.result?.rows.length ?? 0) > 0, question.id);
  }
  // The four that the data cannot answer say what is missing.
  for (const question of small.project.knowledge.questions.filter((q) => q.status === 'open')) {
    const turn = await ask(small, question.question);
    assert.equal(turn.answer.kind, 'decline', question.id);
    assert.ok(turn.answer.text.includes(question.note ?? ''), question.id);
  }
});

test('what was not collected is answered with the reason, not with the nearest thing', async () => {
  const footfall = await ask(small, 'What was footfall last week?');
  assert.notEqual(footfall.answer.kind, 'result');
  assert.match(footfall.answer.text, /No shop has a door counter/);
  const promotions = await ask(small, 'Which promotions paid for themselves?');
  assert.equal(promotions.answer.kind, 'decline');
  assert.match(promotions.answer.text, /not which promotion it was/);
  const shrinkage = await ask(small, 'What is shrinkage?');
  assert.match(shrinkage.answer.text, /does not export adjustments/);
});

test('the suggestions the question box offers can all be asked', async () => {
  const offered = small.platform.suggestions();
  assert.ok(offered.length >= 8, offered.join(' | '));
  for (const question of offered) {
    const turn = await ask(small, question);
    assert.ok(turn.answer.kind !== 'decline' && turn.answer.kind !== 'clarify', `${question}: ${turn.answer.text}`);
  }
});

for (const scale of ['small', 'full'] as Scale[]) {
  test(`the eval file passes at ${scale}`, async () => {
    const s = scale === 'full' ? full : small;
    assert.ok(s.project.evals.length >= 50);
    const context = { engine: s.engine, project: s.project, profile: s.platform.profile(), today: s.platform.today, planner: keywordPlanner, search: knowledgeIndex(s.project.knowledge) };
    const results = await runEvals(context, s.project.evals);
    assert.deepEqual(results.filter((r) => !r.passed).map((r) => `${r.id}: ${r.reason}`), []);
    // The eight questions the page offers and the three stories are all in it.
    const asked = new Set(s.project.evals.map((e) => e.question));
    for (const question of [
      'What were sales last week?', 'Why were we down on last year in May?', 'Why did lost sales go up last month?', 'Which suppliers were late last month?',
      'Which lines are out of stock at Sallow Quay?', 'Why did markdowns go up last quarter?', 'Top 10 products by sales this year', 'What is like-for-like?',
    ]) assert.ok(asked.has(question), question);
    assert.ok(s.project.evals.filter((e) => e.trustedSql !== undefined).length >= 40);
  });
}
