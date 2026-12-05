import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { BADGE_FILE, badge, badgeText, problems, readArrow, type Arrow } from '../../scripts/lid-badge';

const ROOT = join(import.meta.dirname, '../..');

describe('the arrow’s health', () => {
  const arrow = readArrow(ROOT);

  // @spec ARROW-002
  it('has no citation of a missing spec and no implemented spec without a test', () => {
    const p = problems(arrow);
    expect(p.dangling, 'IDs cited on an @spec line with no spec in docs/intent: add the spec or fix the citation').toEqual([]);
    expect(p.untested, 'specs marked [x] that no test cites: add a test citing each with @spec').toEqual([]);
  });

  // @spec ARROW-002, ARROW-003
  it('keeps the README badge in step with the arrow', () => {
    expect(readFileSync(join(ROOT, BADGE_FILE), 'utf8'), `${BADGE_FILE} is stale: run npm run lid:badge and commit it`).toBe(badgeText(arrow));
    expect(readFileSync(join(ROOT, 'README.md'), 'utf8')).toContain(`https://img.shields.io/endpoint?url=https://raw.githubusercontent.com/twelve-chairs/manager-simulator/main/${BADGE_FILE}`);
  });

  // @spec ARROW-001
  it('counts specs and the share tested, rounded down, red while a citation dangles', () => {
    const fake = (tested: string[], cited: string[] = tested): Arrow => ({
      specs: [{ id: 'A-001', marker: 'x' }, { id: 'A-002', marker: 'x' }, { id: 'A-003', marker: 'x' }, { id: 'A-004', marker: 'D' }],
      cited: new Map(cited.map((id) => [id, 'f.ts'])),
      tested: new Set(tested),
    });
    expect(badge(fake(['A-001', 'A-002', 'A-003']))).toEqual({ schemaVersion: 1, label: 'LID', message: '4 specs · 100% tested', color: 'brightgreen' });
    // two of three is 66.6…: rounded down
    expect(badge(fake(['A-001', 'A-002'])).message).toBe('4 specs · 66% tested');
    expect(badge(fake(['A-001', 'A-002'])).color).toBe('yellow');
    expect(badge(fake(['A-001', 'A-002', 'A-003'], ['A-001', 'A-002', 'A-003', 'B-009'])).color).toBe('red');
    expect(problems(fake(['A-001'], ['A-001', 'B-009']))).toEqual({ dangling: ['B-009'], untested: ['A-002', 'A-003'] });
  });
});
