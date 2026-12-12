import { expect, test } from '@playwright/test';
import { attachSummary, betterChecker, firstSeedThatReaches, soundPickProblems, watch } from './harness';
import { momentKind } from './metrics';

const TRUST = ['wary', 'guarded', 'neutral', 'trusting', 'loyal'];

// @spec PLAY-RUN-001, PLAY-RUN-005, PLAY-RUN-006, LOOP-WEEK-010
test('a sound player promoted to senior manager hands over by the rule and plays sound practice through the months', async ({ page }, testInfo) => {
  const problems = watch(page);
  const { seed, summary } = await firstSeedThatReaches(page, [103, 104, 11, 12, 105, 106], { strategy: 'sound' }, (s) => s.seen.handover !== null);
  await attachSummary(testInfo, `senior-${seed}`, summary);
  expect(summary.violations, 'every screen passes its checks').toEqual([]);
  expect(problems).toEqual([]);

  // The handover: the most trusting engineer who wants growth, if one is trusting or better; otherwise an outside hire.
  const { choice, options } = summary.seen.handover!;
  const growers = options.filter((o) => o.want === 'growth' && TRUST.indexOf(o.trust) >= 3);
  const best = Math.max(-1, ...growers.map((o) => TRUST.indexOf(o.trust)));
  if (growers.length) expect(growers.filter((o) => TRUST.indexOf(o.trust) === best).map((o) => o.id)).toContain(choice);
  else expect(choice).toBe('hire');

  // Every situation answered by its better choice; every one of the level's own moments, calibration included, as the
  // balance harness's sound practice for the level answers it, run on the page from what the page shows.
  expect(summary.seen.seniorChoices.length).toBeGreaterThan(0);
  // @spec PLAY-RUN-012: a rule's better choice is the one the harness's evaluator picks from what the page read
  const better = betterChecker(summary);
  let own = 0;
  for (const { title, offered, chosen } of summary.seen.seniorChoices) {
    if (momentKind(title, 'senior') !== null) {
      own++;
      continue;
    }
    const situationBetter = better(title);
    expect(chosen, `${title}: offered ${offered.join(', ')}`).toBe(situationBetter && offered.includes(situationBetter) ? situationBetter : offered[0]);
  }
  expect(soundPickProblems(summary, 'senior', own)).toEqual([]);
  // The run played until it ended: at the senior manager, or at a level it was promoted to from there.
  expect(summary.ending).toMatch(/senior manager|director|a VP|burned out|managed out|promoted past the top/);
});
