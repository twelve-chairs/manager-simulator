/// <reference types="node" />
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

/** The arrow as the repository holds it: specs by marker, and the IDs code and tests cite. */
export interface Arrow {
  specs: { id: string; marker: 'x' | ' ' | 'D' }[];
  /** IDs cited on an `@spec` line anywhere, with a file that cites each. */
  cited: Map<string, string>;
  /** IDs cited by a test, an end-to-end test or a playtest. */
  tested: Set<string>;
}

// Each segment before the last must be followed by a hyphen, so the final three digits can be read only one way and
// a near miss fails without backtracking through every split of the segments.
const SPEC_LINE = /^- \[([x D])\] \*\*([A-Z][A-Z0-9]*(?:-[A-Z0-9]+(?=-))*-\d{3})\*\*/gm;
// An @spec line lists IDs separated by commas and spaces; each is checked whole, so no search restarts inside a run of
// capitals.
const SPEC_ID = /^[A-Z][A-Z0-9]*(?:-[A-Z0-9]+(?=-))*-\d{3}$/;
const CITATION = /@spec ([A-Z0-9, -]+)/g;

function files(dir: string, keep: (name: string) => boolean): string[] {
  const out: string[] = [];
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    if (e.name === 'node_modules' || e.name.startsWith('.')) continue;
    const p = join(dir, e.name);
    if (e.isDirectory()) out.push(...files(p, keep));
    else if (keep(e.name)) out.push(p);
  }
  return out;
}

/** Reads the arrow under `root`. */
// @spec ARROW-001
export function readArrow(root: string): Arrow {
  const specs: Arrow['specs'] = [];
  for (const f of files(join(root, 'docs/intent'), (n) => n.endsWith('-specs.md'))) {
    for (const m of readFileSync(f, 'utf8').matchAll(SPEC_LINE)) specs.push({ id: m[2]!, marker: m[1] as 'x' | ' ' | 'D' });
  }
  const cited = new Map<string, string>();
  const tested = new Set<string>();
  for (const dir of ['src', 'tests', 'e2e', 'playtest']) {
    for (const f of files(join(root, dir), (n) => /\.(ts|tsx)$/.test(n))) {
      for (const m of readFileSync(f, 'utf8').matchAll(CITATION)) {
        for (const id of m[1]!.split(/[ ,]+/).filter((t) => SPEC_ID.test(t))) {
          if (!cited.has(id)) cited.set(id, relative(root, f));
          if (dir !== 'src') tested.add(id);
        }
      }
    }
  }
  return { specs, cited, tested };
}

/** Orders IDs by their code units, the same on every machine. */
const byCodeUnits = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);

/** What is wrong with the arrow: citations of IDs with no spec, and implemented specs no test cites. */
export function problems(a: Arrow): { dangling: string[]; untested: string[] } {
  const ids = new Set(a.specs.map((s) => s.id));
  return {
    dangling: [...a.cited.keys()].filter((id) => !ids.has(id)).sort(byCodeUnits),
    untested: a.specs.filter((s) => s.marker === 'x' && !a.tested.has(s.id)).map((s) => s.id).sort(byCodeUnits),
  };
}

/** The badge shields.io's endpoint reads. */
export function badge(a: Arrow): { schemaVersion: 1; label: string; message: string; color: string } {
  const implemented = a.specs.filter((s) => s.marker === 'x');
  const p = problems(a);
  const percent = implemented.length ? Math.floor(((implemented.length - p.untested.length) / implemented.length) * 100) : 0;
  const color = p.dangling.length ? 'red' : percent === 100 ? 'brightgreen' : 'yellow';
  return { schemaVersion: 1, label: 'LID', message: `${a.specs.length.toLocaleString('en-US')} specs · ${percent}% tested`, color };
}

export const BADGE_FILE = 'docs/lid-badge.json';
export const badgeText = (a: Arrow): string => `${JSON.stringify(badge(a), null, 2)}\n`;

// Run as a script: write the badge, and say what is wrong.
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const root = join(fileURLToPath(import.meta.url), '../..');
  const a = readArrow(root);
  writeFileSync(join(root, BADGE_FILE), badgeText(a));
  const p = problems(a);
  console.log(`${BADGE_FILE}: ${badge(a).message}`);
  if (p.dangling.length) console.log(`Cited with no spec: ${p.dangling.join(', ')}`);
  if (p.untested.length) console.log(`Implemented with no test: ${p.untested.join(', ')}`);
}
