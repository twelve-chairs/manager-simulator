import { expect, test, type Page } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    if (!sessionStorage.getItem('e2e-cleared')) {
      localStorage.clear();
      sessionStorage.setItem('e2e-cleared', '1');
    }
  });
});

/** Begins a run and starts week 0, so the scene shows the first moment. */
async function firstMoment(page: Page) {
  await page.goto('/');
  await page.locator('[data-action=begin]').click();
  await page.locator('[data-action=start-week]').click();
  await expect(page.locator('[data-scene]')).toHaveAttribute('data-scene', 'moment');
}

const box = async (page: Page, selector: string) => (await page.locator(selector).first().boundingBox())!;
const pageScrolls = (page: Page) => page.evaluate(() => document.documentElement.scrollHeight > window.innerHeight + 1);

// @spec UI-LAYOUT-001, UI-LAYOUT-003
test('on a wide screen the week fits the window in three columns: people, scene, the rest', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await firstMoment(page);
  const people = await box(page, '[data-column=people]');
  const scene = await box(page, '[data-column=scene]');
  const side = await box(page, '[data-column=side]');
  expect(people.x + people.width).toBeLessThanOrEqual(scene.x + 1);
  expect(scene.x + scene.width).toBeLessThanOrEqual(side.x + 1);
  expect(Math.abs(people.y - scene.y)).toBeLessThan(2);
  expect(Math.abs(side.y - scene.y)).toBeLessThan(2);
  expect(await pageScrolls(page)).toBe(false);
  // On a short window the team is taller than its column: the column scrolls, the page does not.
  await page.setViewportSize({ width: 1440, height: 620 });
  expect(await page.locator('[data-column=people]').evaluate((c) => c.scrollHeight > c.clientHeight)).toBe(true);
  expect(await pageScrolls(page)).toBe(false);
});

// @spec UI-LAYOUT-007, UI-LAYOUT-010, UI-LAYOUT-011, UI-LAYOUT-012, UI-HELP-001
test('Your habits and How to play open from the header over the columns, one at a time, and Escape closes them', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await firstMoment(page);
  const before = await box(page, '[data-column=people]');
  const header = await box(page, 'header.status');
  for (const name of ['habits', 'help']) {
    await page.locator(`[data-panel=${name}] > summary`).click();
    const body = page.locator(`[data-panel=${name}] [data-part=menu-body]`);
    await expect(body).toBeVisible();
    const b = (await body.boundingBox())!;
    expect(b.y).toBeGreaterThanOrEqual(header.y + header.height - 1);
    expect(b.y + b.height).toBeLessThanOrEqual(900);
    expect(await box(page, '[data-column=people]')).toEqual(before);
    expect(await pageScrolls(page)).toBe(false);
  }
  // Opening How to play closed the habits.
  await expect(page.locator('[data-panel=habits] [data-part=menu-body]')).toBeHidden();
  // A habit change keeps the habits open.
  await page.locator('[data-panel=habits] > summary').click();
  await page.locator('[data-habit=ceremonies]').focus();
  await page.locator('[data-habit=ceremonies]').selectOption('light');
  await expect(page.locator('[data-panel=habits] [data-part=menu-body]')).toBeVisible();
  await expect(page.locator('[data-habit=ceremonies]')).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(page.locator('[data-panel=habits] [data-part=menu-body]')).toBeHidden();
  await expect(page.locator('[data-panel=habits] > summary')).toBeFocused();
});

// @spec UI-LAYOUT-005
test('at 1280 by 800 the header, the moment, every engineer and every project are in view at once', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await firstMoment(page);
  const inView = async (selector: string) => {
    const all = page.locator(selector);
    const n = await all.count();
    expect(n, selector).toBeGreaterThan(0);
    for (let i = 0; i < n; i++) {
      const b = (await all.nth(i).boundingBox())!;
      expect(b.y, `${selector} #${i} top`).toBeGreaterThanOrEqual(0);
      expect(b.y + b.height, `${selector} #${i} bottom`).toBeLessThanOrEqual(800);
      expect(b.x + b.width, `${selector} #${i} right`).toBeLessThanOrEqual(1280);
    }
  };
  await inView('header.status');
  await inView('[data-scene] [data-part=heading]');
  await inView('[data-scene] [data-choice]');
  await inView('[data-panel=team] [data-person]');
  await inView('[data-panel=projects] [data-project]');
  // Nothing was scrolled to bring them there.
  expect(await page.evaluate(() => [window.scrollY, ...[...document.querySelectorAll('[data-column]')].map((c) => c.scrollTop)].every((y) => y === 0))).toBe(true);
});

// @spec UI-LAYOUT-002, UI-LAYOUT-003
test('on a medium screen the scene sits beside the people and the rest, and the page does not scroll', async ({ page }) => {
  await page.setViewportSize({ width: 900, height: 800 });
  await firstMoment(page);
  const scene = await box(page, '[data-column=scene]');
  const people = await box(page, '[data-column=people]');
  const side = await box(page, '[data-column=side]');
  expect(scene.x + scene.width).toBeLessThanOrEqual(people.x + 1);
  expect(Math.abs(people.x - side.x)).toBeLessThan(2);
  expect(side.y).toBeGreaterThanOrEqual(people.y + people.height - 1);
  expect(await pageScrolls(page)).toBe(false);
});

// @spec UI-LAYOUT-004
test('on a phone the page scrolls one column: header, scene, people, then the rest', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await firstMoment(page);
  const header = await box(page, 'header.status');
  const scene = await box(page, '[data-column=scene]');
  const people = await box(page, '[data-column=people]');
  const side = await box(page, '[data-column=side]');
  expect(header.y + header.height).toBeLessThanOrEqual(scene.y + 1);
  expect(scene.y + scene.height).toBeLessThanOrEqual(people.y + 1);
  expect(people.y + people.height).toBeLessThanOrEqual(side.y + 1);
  expect(await pageScrolls(page)).toBe(true);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});

// @spec UI-FACE-001
test('faces draw under the Content-Security-Policy', async ({ page }) => {
  const problems: string[] = [];
  page.on('console', (m) => {
    if (m.type() === 'error') problems.push(m.text());
  });
  await page.setViewportSize({ width: 1440, height: 900 });
  await firstMoment(page);
  const face = page.locator('[data-panel=team] svg[data-face]').first();
  const b = (await face.boundingBox())!;
  expect(b.width).toBeGreaterThan(30);
  expect(problems).toEqual([]);
});
