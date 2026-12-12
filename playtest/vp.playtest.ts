import { expect, test } from '@playwright/test';
import { attachSummary, betterChecker, firstSeedThatReaches, soundPickProblems, watch } from './harness';
import { momentKind } from './metrics';

const TRUST = ['wary', 'guarded', 'neutral', 'trusting', 'loyal'];

// At phone width, so every level's screens are checked for sideways scrolling as they are played.
// @spec PLAY-RUN-001, PLAY-RUN-010, PLAY-RUN-011, UI-VP-013
test('a sound player promoted to VP hands over by the rule and plays sound practice through the quarters', async ({ page }, testInfo) => {
  test.setTimeout(600_000);
  await page.setViewportSize({ width: 390, height: 844 });
  const problems = watch(page);
  // Which seeds a scripted sound run takes to the VP moves with tuning and content, so the search is wide.
  const seeds = [101, 102, 103, 104, 105, 106, 107, 108, 11, 12, 13, 14, ...Array.from({ length: 48 }, (_, i) => 109 + i)];
  const { seed, summary } = await firstSeedThatReaches(page, seeds, { strategy: 'sound' }, (s) => s.seen.vpHandover !== null);
  await attachSummary(testInfo, `vp-${seed}`, summary);
  expect(summary.violations, 'every screen passes its checks').toEqual([]);
  expect(problems).toEqual([]);

  // The handover: the most trusting senior manager who wants growth, if one is trusting or better; otherwise an outside hire.
  const { choice, options } = summary.seen.vpHandover!;
  const growers = options.filter((o) => o.want === 'growth' && TRUST.indexOf(o.trust) >= 3);
  const best = Math.max(-1, ...growers.map((o) => TRUST.indexOf(o.trust)));
  if (growers.length) expect(growers.filter((o) => TRUST.indexOf(o.trust) === best).map((o) => o.id)).toContain(choice);
  else expect(choice).toBe('hire');

  // Every situation answered by its better choice; every one of the level's own moments, calibration included, as the
  // balance harness's sound practice for the level answers it, run on the page from what the page shows.
  expect(summary.seen.vpChoices.length).toBeGreaterThan(0);
  // @spec PLAY-RUN-012: a rule's better choice is the one the harness's evaluator picks from what the page read
  const better = betterChecker(summary);
  let own = 0;
  for (const { title, offered, chosen } of summary.seen.vpChoices) {
    if (momentKind(title, 'vp') !== null) {
      own++;
      continue;
    }
    const situationBetter = better(title);
    expect(chosen, `${title}: offered ${offered.join(', ')}`).toBe(situationBetter && offered.includes(situationBetter) ? situationBetter : offered[0]);
  }
  expect(soundPickProblems(summary, 'vp', own)).toEqual([]);
  expect(summary.ending).toMatch(/VP|burned out|managed out|promoted past the top/);
});
