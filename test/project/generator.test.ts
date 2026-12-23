// The generator: the same seed gives the same files byte for byte, it leans on nothing but the platform's
// text helpers, and the files look the way each source system would send them, mess included.

import assert from 'node:assert/strict';
import { test } from 'node:test';

import { addDays, parseCsv, weekday } from '../../platform/text.ts';
import type { LandingFile, Scale } from '../../platform/types.ts';
import { createSource, generatorText, loadedProject } from './start.ts';

const project = loadedProject();
const { today, end } = project.info.calendar;

function everyFile(scale: Scale, seed = project.info.seed): LandingFile[] {
  const source = createSource({ seed, scale, info: project.info });
  const files = [...source.initial()];
  for (let day = addDays(today, 1); day <= end; day = addDays(day, 1)) files.push(...source.filesFor(day));
  return files;
}
const rowsOf = (file: LandingFile | undefined): Record<string, string>[] => {
  assert.ok(file, 'the file is there');
  const { columns, rows } = parseCsv(file.text);
  return rows.map((row) => Object.fromEntries(columns.map((c, i) => [c, row[i]])));
};
const find = (files: LandingFile[], name: string, day?: string): LandingFile | undefined =>
  files.find((f) => `${f.source}.${f.table}` === name && (day === undefined || f.day === day));

const full = everyFile('full');
const small = everyFile('small');

test('two runs give identical files, at both sizes, and another seed gives different ones', () => {
  for (const [scale, first] of [['small', small], ['full', full]] as [Scale, LandingFile[]][]) {
    const second = everyFile(scale);
    assert.equal(second.length, first.length);
    for (let i = 0; i < first.length; i++) {
      assert.equal(second[i].path, first[i].path);
      assert.ok(second[i].text === first[i].text, `${scale}: ${first[i].path} differs between two runs`);
    }
  }
  const other = everyFile('small', project.info.seed + 1);
  assert.ok(other.some((f, i) => f.text !== small[i]?.text), 'a different seed changes the data');
});

test('the generator uses nothing but the seeded generator and plain arithmetic', () => {
  const text = generatorText();
  const imports = [...text.matchAll(/^import .* from '([^']+)';$/gm)].map((m) => m[1]);
  assert.deepEqual(imports, ['../platform/text.ts', '../platform/types.ts']);
  const code = text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
  for (const banned of [/Math\.random/, /\bDate\b/, /performance\./, /process\./, /require\(/, /node:/, /Math\.(sin|cos|exp|log|pow)\b/, /\*\*/]) {
    assert.ok(!banned.test(code), `the generator uses ${banned}`);
  }
});

test('a file is asked for by day, and only the days after today up to the end have one', () => {
  const source = createSource({ seed: project.info.seed, scale: 'small', info: project.info });
  assert.throws(() => source.filesFor(today));
  assert.throws(() => source.filesFor(addDays(end, 1)));
  const initial = source.initial();
  assert.deepEqual(initial.map((f) => `${f.source}.${f.table}`).sort(), project.contracts.map((c) => `${c.source}.${c.table}`).sort());
  for (const file of initial) {
    assert.equal(file.day, today);
    assert.match(file.path, /^landing\/[a-z]+\/[a-z_]+\/history-to-2026-06-08\.csv$/);
    const contract = project.contracts.find((c) => c.source === file.source && c.table === file.table);
    assert.deepEqual(parseCsv(file.text).columns, contract?.columns.map((c) => c.name), file.path);
  }
  for (let day = addDays(today, 1); day <= end; day = addDays(day, 1)) {
    const names = source.filesFor(day).map((f) => `${f.source}.${f.table}`);
    assert.ok(names.includes('pos.till_summary') && names.includes('stock.positions'), `${day}: ${names.join(', ')}`);
    // The weekly product report comes on Mondays and on no other day.
    assert.equal(names.includes('pos.product_sales'), weekday(day) === 0, day);
  }
});

test('the first export holds trading to Sunday 7 June, and stock for Sundays only', () => {
  const tills = rowsOf(find(full, 'pos.till_summary', today));
  assert.equal(tills[0].trading_date, '2024-01-01');
  assert.equal(tills[tills.length - 1].trading_date, '2026-06-07');
  const sales = rowsOf(find(full, 'pos.product_sales', today));
  assert.equal(sales.reduce((min, r) => (r.week_ending < min ? r.week_ending : min), '9999'), '2025-01-05');
  assert.equal(sales.reduce((max, r) => (r.week_ending > max ? r.week_ending : max), ''), '2026-06-07');
  const nights = new Set(rowsOf(find(full, 'stock.positions', today)).map((r) => r.position_date));
  assert.equal(nights.size, 75);
  for (const night of nights) assert.equal(weekday(night), 6, night);
  // After that a night arrives each day, carrying the day before.
  const next = rowsOf(find(full, 'stock.positions', '2026-06-09'));
  assert.ok(next.length > 1500 && next.every((r) => r.position_date === '2026-06-08'));
});

test('the sizes are the design\'s, and nothing is too big to load in a browser', () => {
  const count = (files: LandingFile[], name: string): number => files.filter((f) => `${f.source}.${f.table}` === name).reduce((sum, f) => sum + parseCsv(f.text).rows.length, 0);
  const expected: [string, number, number][] = [
    ['sheets.stores', 8, 24],
    ['stock.products', 66, 164],
    ['pos.product_sales', 24000, 188000],
    ['pos.till_summary', 6400, 21000],
    ['stock.positions', 29000, 197000],
    ['stock.po_lines', 5500, 14000],
    ['sheets.budget', 800, 2450],
  ];
  for (const [name, atSmall, atFull] of expected) {
    const s = count(small, name);
    const f = count(full, name);
    // Within a fifth of the design's estimate; the shop list and the product file exactly.
    const close = (actual: number, design: number): boolean => (design < 200 ? actual === design : Math.abs(actual - design) <= design * 0.2);
    assert.ok(close(s, atSmall), `${name} at small: ${s} against ${atSmall}`);
    assert.ok(close(f, atFull), `${name} at full: ${f} against ${atFull}`);
    assert.ok(f < 300000, `${name} has ${f} rows`);
  }
  assert.ok(count(full, 'web.order_lines') < 80000);
});

test('the estate is the design\'s: 24 shops listed, 23 trading, eight to a region, and the three that matter', () => {
  const stores = rowsOf(find(full, 'sheets.stores'));
  assert.equal(stores.length, 24);
  for (const region of ['North', 'Central', 'Coast']) assert.equal(stores.filter((s) => s.region === region).length, 8, region);
  assert.equal(stores.filter((s) => s.closed_date === '').length, 23);
  const byNo = new Map(stores.map((s) => [s.store_no, s]));
  assert.deepEqual([byNo.get('011')?.store_name, byNo.get('011')?.region, byNo.get('011')?.sq_ft, byNo.get('011')?.closed_date], ['Old Wendle', 'Central', '1900', '2025-09-27']);
  assert.deepEqual([byNo.get('031')?.store_name, byNo.get('031')?.region, byNo.get('031')?.sq_ft, byNo.get('031')?.opened_date], ['Sallow Quay', 'Coast', '7400', '2025-10-18']);
  assert.deepEqual([byNo.get('017')?.store_name, byNo.get('017')?.region, byNo.get('017')?.format, byNo.get('017')?.sq_ft], ['Hexby', 'Central', 'Retail park', '6200']);
  // The small estate: three in the North, three in Central with Old Wendle and Hexby, two on the Coast with Sallow Quay.
  const few = rowsOf(find(small, 'sheets.stores'));
  assert.deepEqual(['North', 'Central', 'Coast'].map((r) => few.filter((s) => s.region === r).length), [3, 3, 2]);
  for (const no of ['003', '011', '017', '031']) assert.ok(few.some((s) => s.store_no === no), no);
});

test('the mess is in the files: three ways to write a shop, a week sent twice, a late Z-read, book stock below zero', () => {
  // Three store codes.
  assert.ok(rowsOf(find(full, 'pos.till_summary', today)).some((r) => r.store_no === '007'));
  assert.ok(rowsOf(find(full, 'stock.positions', today)).some((r) => r.location_code === 'L7'));
  assert.ok(rowsOf(find(full, 'stock.positions', today)).some((r) => r.location_code === 'DC1'));
  assert.ok(rowsOf(find(full, 'sheets.budget')).some((r) => r.store_no === '7'));

  // Sallow Quay's week ending 15 March 2026 is in the first export twice.
  const key = (r: Record<string, string>): string => [r.store_no, r.week_ending, r.sku, r.price_type, r.line_type].join('|');
  const seen = new Map<string, number>();
  for (const row of rowsOf(find(full, 'pos.product_sales', today))) seen.set(key(row), (seen.get(key(row)) ?? 0) + 1);
  const twice = [...seen].filter(([, n]) => n > 1).map(([k]) => k);
  assert.ok(twice.length > 50, `${twice.length} rows sent twice`);
  assert.ok(twice.every((k) => k.startsWith('031|2026-03-15|')));

  // The Z-read file of 9 June lacks shop 003; its row comes on the 10th.
  const ninth = rowsOf(find(full, 'pos.till_summary', '2026-06-09'));
  const tenth = rowsOf(find(full, 'pos.till_summary', '2026-06-10'));
  assert.ok(ninth.length === 22 && ninth.every((r) => r.trading_date === '2026-06-08' && r.store_no !== '003'));
  assert.equal(tenth.filter((r) => r.store_no === '003').map((r) => r.trading_date).sort().join(), '2026-06-08,2026-06-09');
  // No Z-read for Christmas Day or Easter Sunday.
  const days = new Set(rowsOf(find(full, 'pos.till_summary', today)).map((r) => r.trading_date));
  for (const shut of ['2024-12-25', '2025-12-25', '2024-03-31', '2025-04-20', '2026-04-05']) assert.ok(!days.has(shut), shut);

  // Book stock goes below zero on about one position in seventy.
  const positions = rowsOf(find(full, 'stock.positions', today));
  const below = positions.filter((r) => Number(r.on_hand) < 0).length / positions.length;
  assert.ok(below > 0.008 && below < 0.022, `${(below * 100).toFixed(2)}% of positions are below zero`);
});

test('the product file renumbers fourteen lines, and the price file corrects itself', () => {
  const products = rowsOf(find(full, 'stock.products'));
  assert.equal(products.length, 164);
  const replaced = products.filter((p) => p.status === 'discontinued');
  assert.equal(replaced.length, 14);
  for (let i = 0; i < 8; i++) {
    const old = products.find((p) => p.sku === String(104010 + i));
    const now = products.find((p) => p.sku === String(618201 + i));
    assert.ok(old && now, `own-label dry dog food line ${i + 1}`);
    assert.equal(old.status, 'discontinued');
    assert.equal(old.supplier_code, 'S1010');
    assert.equal(now.supplier_code, 'S1024');
    assert.equal(now.barcode, old.barcode, 'the barcode stays the same');
    assert.equal(now.own_label, 'Y');
    assert.equal(now.department, 'Dog food');
  }
  // Five of the eight name the number they replace. Three can only be matched by barcode.
  const dog = products.filter((p) => p.sku.startsWith('6182'));
  assert.equal(dog.filter((p) => p.replaces_sku !== '').length, 5);
  assert.equal(dog.filter((p) => p.replaces_sku === '').length, 3);
  // Supplier names are spelt more than one way.
  assert.ok(new Set(products.filter((p) => p.supplier_code === 'S1010').map((p) => p.supplier_name)).size > 1);
  // Wild bird food is zero-rated and nothing else is.
  for (const p of products) assert.equal(p.vat_rate, p.department === 'Wild bird' ? '0.00' : '0.20', p.sku);
  // Seasonal: 46 lines, 18 of them Christmas 2025.
  assert.equal(products.filter((p) => p.seasonal_range !== '').length, 46);
  assert.equal(products.filter((p) => p.seasonal_range === 'Christmas 2025').length, 18);
  // No product is named after a department.
  for (const p of products) for (const d of ['Dog food', 'Cat food', 'Treats & chews', 'Small animal', 'Wild bird', 'Accessories', 'Seasonal']) assert.ok(!p.description.includes(d), p.description);

  const prices = rowsOf(find(full, 'stock.price_history', today));
  const perDate = new Map<string, number>();
  for (const row of prices) perDate.set(`${row.sku}|${row.effective_date}`, (perDate.get(`${row.sku}|${row.effective_date}`) ?? 0) + 1);
  assert.equal([...perDate.values()].filter((n) => n === 2).length, 2, 'two prices were keyed twice for one date');
  for (const row of prices) assert.equal(weekday(row.effective_date), 0, `${row.sku} ${row.effective_date} is a Monday`);
  assert.ok(prices.some((r) => r.reason === 'clearance' && r.effective_date === '2025-12-29'));
});

test('purchase orders: Maris Vale starts in March 2026, a few due dates are wrong, and a part delivery is overwritten', () => {
  const lines = rowsOf(find(full, 'stock.po_lines', today));
  const marisVale = lines.filter((l) => l.supplier_code === 'S1024');
  assert.ok(marisVale.length > 100);
  assert.ok(marisVale.every((l) => l.order_date >= '2026-03-02' && l.sku.startsWith('6182')));
  const bad = lines.filter((l) => l.due_date < l.order_date).length / lines.length;
  assert.ok(bad > 0.002 && bad < 0.01, `${(bad * 100).toFixed(2)}% of due dates are before the order date`);
  // A line that arrives short is sent again when the rest comes: same id, later date, full quantity.
  const later = new Map<string, Record<string, string>[]>();
  for (const file of full.filter((f) => f.source === 'stock' && f.table === 'po_lines')) {
    for (const row of rowsOf(file)) later.set(row.po_line_id, [...(later.get(row.po_line_id) ?? []), row]);
  }
  const topped = [...later.values()].filter((rows) => rows.some((r) => r.status === 'part') && rows[rows.length - 1].status === 'received');
  assert.ok(topped.length >= 1, 'a part delivery is topped up after today');
  for (const rows of topped) {
    const part = rows.find((r) => r.status === 'part');
    const last = rows[rows.length - 1];
    assert.ok(part && Number(part.qty_received) < Number(part.qty_ordered) && last.qty_received === last.qty_ordered && last.received_date > part.received_date);
  }
  assert.deepEqual([...new Set(lines.map((l) => l.deliver_to))].sort(), ['C', 'DC1', 'K', 'N']);
});
