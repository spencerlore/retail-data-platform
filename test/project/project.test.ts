// The project's files load and agree with each other, the first export loads clean, every model builds and
// every check on the models passes, at both sizes.

import assert from 'node:assert/strict';
import { test } from 'node:test';

import { checkQuery, reachable } from '../../platform/semantic.ts';
import type { Scale } from '../../platform/types.ts';
import { loadedProject, projectFiles, start } from './start.ts';

test('the project loads, and holds what the design asks for', () => {
  const project = loadedProject();
  assert.equal(project.info.company.name, 'Tibb & Marrow');
  assert.deepEqual(project.info.calendar, { start: '2024-01-01', today: '2026-06-08', end: '2026-07-05' });
  assert.equal(project.info.seed, 4107);
  assert.equal(project.info.currency, 'GBP');
  assert.deepEqual(project.knowledge.people.map((p) => p.id), ['md', 'fd', 'buy', 'ops', 'store']);
  assert.equal(project.contracts.length, 9);
  assert.equal(project.models.length, 21);
  assert.equal(project.semantic.facts.length, 5);
  assert.equal(project.semantic.measures.length, 25);
  assert.equal(project.semantic.dimensions.length, 12);
  assert.equal(project.alerts.length, 8);
  assert.equal(project.digests.length, 4);
  assert.ok(project.evals.length >= 50, `${project.evals.length} eval cases`);
});

test('the knowledge is a whole engagement record, and says at the top that it is made up', () => {
  const project = loadedProject();
  const { docs, glossary, questions, people } = project.knowledge;
  const brief = docs.find((d) => d.id === 'brief');
  assert.ok(brief);
  assert.match(brief.body.split('\n').slice(0, 4).join(' '), /made up/);
  for (const id of ['sources', 'decisions', 'notes/supplier-change', ...people.map((p) => `interviews/${p.id}`)]) {
    assert.ok(docs.some((d) => d.id === id), `no knowledge/${id}.md`);
  }
  // The roadworks note that the Hexby story rests on.
  const store = docs.find((d) => d.id === 'interviews/store');
  assert.ok(store?.sections.some((s) => s.heading === 'Hexby: roadworks from 4 May'));

  // Every measure that claims a glossary term has one, and every term names somebody and a note.
  const terms = new Set(glossary.map((t) => t.id));
  for (const measure of project.semantic.measures) {
    if (measure.glossary !== undefined) assert.ok(terms.has(measure.glossary), `${measure.name} points at the term ${measure.glossary}`);
  }
  for (const term of glossary) {
    assert.ok(term.owner !== undefined && term.source !== undefined, `${term.id} has an owner and a source`);
  }
  for (const id of ['sales', 'like-for-like', 'markdown', 'out-of-stock', 'availability', 'gross-margin', 'product', 'sell-through', 'otif']) {
    assert.ok(terms.has(id), `the hard case ${id} is in the glossary`);
  }
  for (const id of ['promotion', 'shrinkage', 'rebate', 'intake-margin', 'footfall', 'staff-hours']) {
    const term = glossary.find((t) => t.id === id);
    assert.ok(term !== undefined && term.measure === undefined, `${id} is written down as not collected`);
  }

  // Each person asked questions, and four are open with what is missing.
  for (const person of people) assert.ok(questions.filter((q) => q.askedBy === person.id && q.status === 'answered').length >= 5, person.id);
  const open = questions.filter((q) => q.status === 'open');
  assert.equal(open.length, 4);
  for (const q of open) assert.ok((q.note ?? '').length > 40, `${q.id} says what is missing`);
});

test('no synonym sits on two measures, and every question can be asked of the model', () => {
  const project = loadedProject();
  const seen = new Map<string, string>();
  for (const measure of project.semantic.measures) {
    for (const synonym of measure.synonyms ?? []) {
      const key = synonym.toLowerCase();
      assert.ok(!seen.has(key), `"${synonym}" is on ${seen.get(key)} and ${measure.name}`);
      seen.set(key, measure.name);
    }
    assert.ok(measure.description.length > 20 && measure.label.length > 2, measure.name);
  }
  for (const question of project.knowledge.questions) {
    const query = { measures: question.measures, dimensions: question.dimensions, time: question.grain ? { grain: question.grain } : undefined };
    assert.deepEqual(checkQuery(project.semantic, query), [], question.id);
  }
  // Every dimension an alert or a note splits by can be reached from the measure it leads with.
  for (const rule of project.alerts) {
    if (rule.kind === 'change') for (const d of rule.by ?? []) assert.ok(reachable(project.semantic, rule.measure).includes(d), `${rule.id} by ${d}`);
  }
  for (const rule of project.digests) {
    for (const d of rule.by ?? []) assert.ok(reachable(project.semantic, rule.measures[0]).includes(d), `${rule.id} by ${d}`);
  }
});

test('personal data is marked, and nothing past staging carries it', () => {
  const project = loadedProject();
  const marked = project.contracts.flatMap((c) => c.columns.filter((col) => col.pii === true).map((col) => `${c.source}.${c.table}.${col.name}`));
  assert.deepEqual(marked, ['web.order_lines.customer_ref']);
  for (const model of project.models) assert.ok(!/customer_ref/.test(model.sql), `${model.name} reads customer_ref`);
});

test('every model says in plain words what it did, and no SQL leans on the clock', () => {
  const files = projectFiles();
  for (const model of loadedProject().models) {
    assert.ok(model.description.length >= 40 && /\.$/.test(model.description), `${model.name}: ${model.description}`);
    assert.ok(model.grain !== undefined, `${model.name} has a grain`);
  }
  for (const [path, text] of Object.entries(files)) {
    if (!path.endsWith('.sql')) continue;
    assert.ok(!/current_date|current_timestamp|now\(\)|today\(\)|random\(\)|read_json|read_parquet/i.test(text), path);
  }
});

for (const scale of ['small', 'full'] as Scale[]) {
  test(`at ${scale}: the first export loads with nothing kept out, every model builds and every check passes`, async () => {
    const started = await start({ scale });
    try {
      const { report, project } = started;
      assert.equal(report.loads.length, 9);
      for (const load of report.loads) {
        assert.equal(load.status, 'loaded', `${load.file}: ${load.reason}`);
        assert.equal(load.rowsRejected, 0, load.file);
        assert.equal(load.reason, '', load.file);
        assert.ok(load.rowsLoaded > 0, load.file);
      }
      const models = report.steps.filter((s) => s.kind === 'model');
      assert.equal(models.length, project.models.length);
      for (const step of models) {
        assert.equal(step.status, 'ok', `${step.step}: ${step.detail}`);
        assert.ok((step.rows ?? 0) > 0, `${step.step} is empty`);
      }
      assert.equal(report.tests.length, project.tests.length);
      assert.deepEqual(report.tests.filter((t) => !t.passed).map((t) => `${t.name} on ${t.model}: ${t.failures}`), []);
    } finally {
      await started.close();
    }
  });
}
