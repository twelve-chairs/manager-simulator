import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { firstSeedThatReaches, type Until } from './harness';

/**
 * The screens a run reaches only after weeks of play, checked as the end-to-end suite checks the first ones: WCAG 2.2 AA
 * and axe's best practices, in light and dark mode. The scripted players bring the run to each screen.
 */

async function expectAccessible(page: Page, screen: string) {
  const result = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice']).analyze();
  const found = result.violations.map((v) => `${v.id} (${v.impact}): ${v.nodes.map((n) => `${n.target.join(' ')}: ${n.failureSummary ?? ''}`).join(', ')}`);
  expect(found, screen).toEqual([]);
  await expect(page.locator('main#app'), screen).toHaveCount(1);
  await expect(page.locator('h1'), screen).toHaveCount(1);
}

const SCREENS: { name: string; until: Until; strategy: 'sound' | 'decline'; selector: string }[] = [
  { name: 'the review', until: 'review', strategy: 'sound', selector: '[data-screen=review]' },
  { name: 'the handover', until: 'seniorHandover', strategy: 'sound', selector: '[data-screen=handover]' },
  { name: 'calibration', until: 'calibration', strategy: 'sound', selector: '[data-scene] [data-calibration]' },
  { name: 'the ended screen', until: 'end', strategy: 'decline', selector: '[data-screen=ended]' },
];

for (const colorScheme of ['light', 'dark'] as const) {
  for (const s of SCREENS) {
    // @spec UI-A11Y-001, UI-A11Y-002
    test(`${s.name} passes an accessibility check in ${colorScheme} mode`, async ({ page }) => {
      await page.emulateMedia({ colorScheme });
      // A run that is to end must have ended: a declining player is now and then promoted, and plays on past the weeks given.
      await firstSeedThatReaches(page, [11, 12, 13, 14, 15, 16], { strategy: s.strategy, until: s.until, maxWeeks: 200 }, (r) => s.until !== 'end' || r.ending !== null);
      await expect(page.locator(s.selector).first(), s.name).toBeVisible();
      await expectAccessible(page, `${s.name}, ${colorScheme}`);
      // and with its folds open, where the detail is
      for (const fold of await page.locator('[data-screen] details:not([open]):not(.menu):not(.chip-card)').all()) {
        if (await fold.isVisible()) await fold.locator(':scope > summary').click();
      }
      await expectAccessible(page, `${s.name} with its folds open, ${colorScheme}`);
    });
  }
}

// @spec UI-LAYOUT-018
test('calibration dims and blurs the header and the work, keeping the scene and the strip sharp', async ({ page }) => {
  await firstSeedThatReaches(page, [11, 12, 13, 14, 15, 16], { strategy: 'sound', until: 'calibration', maxWeeks: 200 }, () => true);
  await expect(page.locator('[data-scene] [data-calibration]').first()).toBeVisible();
  await expect.poll(() => page.evaluate(() => getComputedStyle(document.body, '::after').opacity)).toBe('1');
  const z = (sel: string) => page.evaluate((x) => Number(getComputedStyle(document.querySelector(x)!).zIndex), sel);
  const scrimZ = await page.evaluate(() => Number(getComputedStyle(document.body, '::after').zIndex));
  expect(await z('[data-column=scene]')).toBeGreaterThan(scrimZ);
  expect(await z('.strip')).toBeGreaterThan(scrimZ);
  expect(await z('header.status')).toBeLessThan(scrimZ);
  const [edge, accent] = await page.locator('[data-scene]').first().evaluate((el) => {
    const d = document.createElement('div');
    d.style.color = 'var(--accent)';
    document.body.append(d);
    const a = getComputedStyle(d).color;
    d.remove();
    return [getComputedStyle(el).borderTopColor, a];
  });
  expect(edge).toBe(accent);
});

for (const s of SCREENS.filter((x) => x.name !== 'calibration')) {
  test(`${s.name} sits on a card over the dimmed, blurred page, its save tools sharp`, async ({ page }) => {
    await firstSeedThatReaches(page, [11, 12, 13, 14, 15, 16], { strategy: s.strategy, until: s.until, maxWeeks: 200 }, (r) => s.until !== 'end' || r.ending !== null);
    await expect(page.locator(s.selector).first()).toBeVisible();
    await expect.poll(() => page.evaluate(() => getComputedStyle(document.body, '::after').opacity)).toBe('1');
    const look = await page.locator(s.selector).first().evaluate((el) => {
      const scrim = getComputedStyle(document.body, '::after');
      const c = getComputedStyle(el);
      const d = document.createElement('div');
      d.style.color = 'var(--accent)';
      document.body.append(d);
      const accent = getComputedStyle(d).color;
      d.remove();
      const save = document.querySelector('#app > .save');
      return { blur: scrim.backdropFilter, scrimZ: Number(scrim.zIndex), z: Number(c.zIndex), bg: c.backgroundColor, edge: c.borderTopColor, accent, saveZ: save ? Number(getComputedStyle(save).zIndex) : null };
    });
    expect(look.blur).toContain('blur');
    expect(look.z).toBeGreaterThan(look.scrimZ);
    expect(look.bg).not.toBe('rgba(0, 0, 0, 0)');
    expect(look.edge).toBe(look.accent);
    if (look.saveZ !== null) expect(look.saveZ).toBeGreaterThan(look.scrimZ);
  });
}
