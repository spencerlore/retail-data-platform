// The project at the repo root, for its own tests: its files read from disk, and a platform started on them
// with the Node engine.

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { openNodeEngine } from '../../platform/engine-node.ts';
import { createPlatform } from '../../platform/platform.ts';
import { loadProject } from '../../platform/project.ts';
import type { Engine, Files, MetricQuery, Platform, Project, QueryFilter, Row, RunReport, Scale } from '../../platform/types.ts';
import { createSource } from '../../sources/generate.ts';
import { readProjectFiles } from '../../src/files.ts';

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');

/** Every .json, .md and .sql file of the project, keyed by its path from the repo root. */
export function projectFiles(): Files {
  return readProjectFiles(ROOT);
}

export function loadedProject(): Project {
  return loadProject(projectFiles());
}

/** The text of the generator itself, for checking what it leans on. */
export function generatorText(): string {
  return readFileSync(join(ROOT, 'sources', 'generate.ts'), 'utf8');
}

export { createSource };

export interface Started {
  engine: Engine;
  platform: Platform;
  project: Project;
  /** The first run: what loaded, what built, which checks passed, which alerts were raised. */
  report: RunReport;
  /** How long start() took, in milliseconds. */
  ms: number;
  /** A query through the semantic layer, as of the platform's day. */
  query(q: MetricQuery): Promise<Row[]>;
  /** SQL straight at the warehouse, for the hand-written side of a comparison. */
  sql(text: string): Promise<Row[]>;
  close(): Promise<void>;
}

/** Opens an engine and starts a platform on the project. The scale defaults to 'full'. The caller closes it. */
export async function start(options: { scale?: Scale } = {}): Promise<Started> {
  const project = loadedProject();
  const engine = await openNodeEngine();
  try {
    const platform = createPlatform(engine, project, createSource, { scale: options.scale ?? 'full', timer: () => performance.now() });
    const began = performance.now();
    const report = await platform.start();
    return {
      engine,
      platform,
      project,
      report,
      ms: performance.now() - began,
      query: async (q) => (await platform.query(q)).rows,
      sql: async (text) => (await engine.query(text)).rows,
      close: () => engine.close(),
    };
  } catch (error) {
    await engine.close();
    throw error;
  }
}

/** A number out of a row, or a failure that says which column was not one. */
export function num(row: Row | undefined, column: string): number {
  const value = row?.[column];
  if (typeof value !== 'number') throw new Error(`Expected a number in "${column}", got ${JSON.stringify(value)}.`);
  return value;
}

/** Fails unless the figure is within the given share of the design's (a tenth, unless said otherwise). */
export function near(actual: number, design: number, what: string, tolerance = 0.1): void {
  if (!(Math.abs(actual - design) <= Math.abs(design) * tolerance)) {
    throw new Error(`${what}: ${actual} is not within ${tolerance * 100}% of ${design}`);
  }
}

/** Fails unless a share, given as a fraction, is within so many points of the design's percentage. */
export function nearPoints(actual: number, designPercent: number, what: string, points = 0.6): void {
  if (!(Math.abs(actual * 100 - designPercent) <= points)) {
    throw new Error(`${what}: ${(actual * 100).toFixed(2)}% is not within ${points} points of ${designPercent}%`);
  }
}

export const only = (dimension: string, ...values: string[]): QueryFilter[] => [{ dimension, op: 'in', values }];

export const APRIL = { from: '2026-04-01', to: '2026-04-30' };
export const MAY = { from: '2026-05-01', to: '2026-05-31' };
