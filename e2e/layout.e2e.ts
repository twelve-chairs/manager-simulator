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

// @spec UI-LAYOUT-013, UI-LAYOUT-003
test('on a wide screen the line manager’s week fits the window: projects beside the scene, the team in a strip below', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await firstMoment(page);
  const lead = await box(page, '[data-column=lead]');
  const scene = await box(page, '[data-column=scene]');
  const strip = await box(page, '[data-column=strip]');
  expect(lead.x + lead.width).toBeLessThanOrEqual(scene.x + 1);
  expect(Math.abs(lead.y - scene.y)).toBeLessThan(2);
  expect(strip.y).toBeGreaterThanOrEqual(Math.max(lead.y + lead.height, scene.y + scene.height) - 1);
  expect(strip.x).toBeLessThanOrEqual(lead.x + 1);
  expect(strip.x + strip.width).toBeGreaterThanOrEqual(scene.x + scene.width - 1);
  await expect(page.locator('[data-panel=projects]')).toBeVisible();
  expect(await pageScrolls(page)).toBe(false);
  // A short window still keeps the page put.
  await page.setViewportSize({ width: 1440, height: 620 });
  expect(await pageScrolls(page)).toBe(false);
});

// @spec UI-LINE-017
test('an engineer’s chip opens their card over the screen, above the strip', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await firstMoment(page);
  const before = await box(page, '[data-column=scene]');
  const chip = page.locator('[data-chip]').nth(2);
  await chip.locator(':scope > summary').click();
  const card = chip.locator('[data-part=menu-body]');
  await expect(card).toBeVisible();
  const c = (await card.boundingBox())!;
  const strip = await box(page, '[data-column=strip]');
  expect(c.y + c.height).toBeLessThanOrEqual(strip.y + 1);
  expect(c.y).toBeGreaterThanOrEqual(0);
  expect(c.x + c.width).toBeLessThanOrEqual(1440);
  expect(await box(page, '[data-column=scene]')).toEqual(before);
  await page.keyboard.press('Escape');
  await expect(card).toBeHidden();
  await expect(chip.locator(':scope > summary')).toBeFocused();
});

// @spec UI-LAYOUT-005
test('at 1280 by 800 the header, the moment, every project and every engineer are in view at once', async ({ page }) => {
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
  await inView('[data-panel=team] [data-chip] > summary');
  await inView('[data-panel=projects] [data-project]');
  expect(await page.locator('[data-panel=team] [data-chip]').count()).toBe(5);
  // Nothing was scrolled to bring them there.
  expect(await page.evaluate(() => [window.scrollY, ...[...document.querySelectorAll('[data-column]')].map((c) => c.scrollTop)].every((y) => y === 0))).toBe(true);
});

// @spec UI-LAYOUT-013, UI-LAYOUT-003
test('on a medium screen the line manager’s week keeps projects beside the scene, and the page does not scroll', async ({ page }) => {
  await page.setViewportSize({ width: 900, height: 800 });
  await firstMoment(page);
  const lead = await box(page, '[data-column=lead]');
  const scene = await box(page, '[data-column=scene]');
  const strip = await box(page, '[data-column=strip]');
  expect(lead.x + lead.width).toBeLessThanOrEqual(scene.x + 1);
  expect(strip.y).toBeGreaterThanOrEqual(Math.max(lead.y + lead.height, scene.y + scene.height) - 1);
  expect(await pageScrolls(page)).toBe(false);
});

// @spec UI-LAYOUT-014
test('on a phone the page scrolls one column: header, scene, projects, then the team', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await firstMoment(page);
  const header = await box(page, 'header.status');
  const scene = await box(page, '[data-column=scene]');
  const lead = await box(page, '[data-column=lead]');
  const strip = await box(page, '[data-column=strip]');
  expect(header.y + header.height).toBeLessThanOrEqual(scene.y + 1);
  expect(scene.y + scene.height).toBeLessThanOrEqual(lead.y + 1);
  expect(lead.y + lead.height).toBeLessThanOrEqual(strip.y + 1);
  expect(await pageScrolls(page)).toBe(true);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});

// @spec UI-LAYOUT-007, UI-LAYOUT-010, UI-LAYOUT-011, UI-LAYOUT-012, UI-HELP-001
test('Your habits and How to play open from the header over the columns, one at a time, and Escape closes them', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await firstMoment(page);
  const before = await box(page, '[data-column=lead]');
  const header = await box(page, 'header.status');
  for (const name of ['habits', 'help']) {
    await page.locator(`[data-panel=${name}] > summary`).click();
    const body = page.locator(`[data-panel=${name}] [data-part=menu-body]`);
    await expect(body).toBeVisible();
    const b = (await body.boundingBox())!;
    expect(b.y).toBeGreaterThanOrEqual(header.y + header.height - 1);
    expect(b.y + b.height).toBeLessThanOrEqual(900);
    expect(await box(page, '[data-column=lead]')).toEqual(before);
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

// @spec UI-LAYOUT-018
test('an open header panel, person’s card, reaction or recap dims and blurs the screen around it, keeps it sharp, and lets presses through', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await firstMoment(page);
  const scrim = () => page.evaluate(() => {
    const s = getComputedStyle(document.body, '::after');
    return { opacity: s.opacity, visibility: s.visibility, blur: s.backdropFilter, events: s.pointerEvents, z: Number(s.zIndex) };
  });
  const z = (sel: string) => page.evaluate((x) => Number(getComputedStyle(document.querySelector(x)!).zIndex), sel);
  // the start screen's dimming fades out as the week opens
  await expect.poll(async () => (await scrim()).visibility).toBe('hidden');
  for (const name of ['promotion', 'goals', 'habits', 'help']) {
    const panel = page.locator(`header.status [data-panel=${name}]`);
    if ((await panel.count()) === 0) continue;
    await panel.locator('> summary').click();
    await expect(panel.locator('[data-part=menu-body]')).toBeVisible();
    // it fades in, so wait for it to settle
    await expect.poll(async () => (await scrim()).opacity).toBe('1');
    const s = await scrim();
    expect(s).toMatchObject({ visibility: 'visible', events: 'none' });
    expect(s.blur).toContain('blur');
    // the header, with its panel, sits above the dimming; the people's strip below it
    expect(await z('header.status')).toBeGreaterThan(s.z);
    expect(await z('.strip')).toBeLessThan(s.z);
    const edge = await panel.locator('[data-part=menu-body]').evaluate((b) => getComputedStyle(b).borderTopColor);
    const accent = await page.evaluate(() => { const d = document.createElement('div'); d.style.color = 'var(--accent)'; document.body.append(d); const c = getComputedStyle(d).color; d.remove(); return c; });
    expect(edge).toBe(accent);
    await page.keyboard.press('Escape');
  }
  await expect.poll(async () => (await scrim()).visibility).toBe('hidden');
  // a person's card: everything but the strip dims, the strip and the card stay sharp
  const card = page.locator('.strip details.chip-card').first();
  await card.locator('> summary').click();
  await expect(card.locator('[data-part=menu-body]')).toBeVisible();
  await expect.poll(async () => (await scrim()).opacity).toBe('1');
  const s = await scrim();
  expect(s).toMatchObject({ visibility: 'visible', events: 'none' });
  expect(await z('.strip')).toBeGreaterThan(s.z);
  expect(await z('header.status')).toBeLessThan(s.z);
  const accent = await page.evaluate(() => { const d = document.createElement('div'); d.style.color = 'var(--accent)'; document.body.append(d); const c = getComputedStyle(d).color; d.remove(); return c; });
  expect(await card.locator('[data-part=menu-body]').evaluate((b) => getComputedStyle(b).borderTopColor)).toBe(accent);
  await page.keyboard.press('Escape');
  await expect.poll(async () => (await scrim()).visibility).toBe('hidden');
  // a reaction: the header and the work dim, the scene's column and the strip stay sharp
  await page.locator('[data-scene=moment] [data-choice]').first().click();
  await expect(page.locator('[data-scene]')).toHaveAttribute('data-scene', 'reaction');
  await expect.poll(async () => (await scrim()).opacity).toBe('1');
  const r = await scrim();
  expect(await z('[data-column=scene]')).toBeGreaterThan(r.z);
  expect(await z('.strip')).toBeGreaterThan(r.z);
  expect(await z('header.status')).toBeLessThan(r.z);
  expect(await page.locator('[data-scene=reaction]').evaluate((b) => getComputedStyle(b).borderTopColor)).toBe(accent);
  await page.locator('[data-action=continue]').click();
  await expect(page.locator('[data-scene]')).not.toHaveAttribute('data-scene', 'reaction');
  await expect.poll(async () => (await scrim()).visibility).toBe('hidden');
  // the recap: the same as a reaction
  await page.locator('[data-action=end-week]').click();
  await expect(page.locator('[data-scene]')).toHaveAttribute('data-scene', 'recap');
  await expect.poll(async () => (await scrim()).opacity).toBe('1');
  expect(await z('[data-column=scene]')).toBeGreaterThan((await scrim()).z);
  expect(await z('header.status')).toBeLessThan((await scrim()).z);
  expect(await page.locator('[data-scene=recap]').evaluate((b) => getComputedStyle(b).borderTopColor)).toBe(accent);
  // a header panel or confirmation opened over the recap sits above the scene's column, and can be used
  await page.locator('header.status [data-panel=goals] > summary').click();
  expect(await z('header.status')).toBeGreaterThan(await z('[data-column=scene]'));
  await page.keyboard.press('Escape');
  await page.locator('[data-action=discard]').click();
  expect(await z('header.status')).toBeGreaterThan(await z('[data-column=scene]'));
  await page.getByRole('button', { name: 'Cancel' }).click({ timeout: 5_000 });
  await expect(page.locator('header [data-panel=save] .confirm')).toHaveCount(0);
});

// @spec UI-LAYOUT-018
test('the review screen sits on a card over the dimmed, blurred page, its save tools sharp beneath it', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await firstMoment(page);
  // play to the first review, letting each moment wait
  for (let i = 0; i < 200 && (await page.locator('[data-screen=review]').count()) === 0; i++) {
    const next = page.locator('[data-action=end-week], [data-action=close-recap], [data-action=start-week], [data-action=continue], [data-action=finish-week]').first();
    await next.click();
  }
  await expect(page.locator('[data-screen=review]')).toBeVisible();
  const s = await page.evaluate(() => { const x = getComputedStyle(document.body, '::after'); return { opacity: x.opacity, z: Number(x.zIndex), blur: x.backdropFilter }; });
  expect(s.blur).toContain('blur');
  await expect.poll(() => page.evaluate(() => getComputedStyle(document.body, '::after').opacity)).toBe('1');
  const review = await page.locator('[data-screen=review]').evaluate((r) => { const c = getComputedStyle(r); return { z: Number(c.zIndex), bg: c.backgroundColor, edge: c.borderTopColor }; });
  expect(review.z).toBeGreaterThan(s.z);
  expect(review.bg).not.toBe('rgba(0, 0, 0, 0)');
  const accent = await page.evaluate(() => { const d = document.createElement('div'); d.style.color = 'var(--accent)'; document.body.append(d); const c = getComputedStyle(d).color; d.remove(); return c; });
  expect(review.edge).toBe(accent);
  expect(await page.locator('#app > .save').evaluate((x) => Number(getComputedStyle(x).zIndex))).toBeGreaterThan(s.z);
});

// @spec UI-LAYOUT-019
test('on a phone the review fits the width, its rating scale included', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await firstMoment(page);
  for (let i = 0; i < 200 && (await page.locator('[data-screen=review]').count()) === 0; i++) {
    await page.locator('[data-action=end-week], [data-action=close-recap], [data-action=start-week], [data-action=continue], [data-action=finish-week]').first().click();
  }
  await expect(page.locator('[data-screen=review] [data-part=rating-scale]')).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});

// @spec UI-LAYOUT-019
test('on a phone the end of a career that reached VP fits the width: four steps and a long row of reviews', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await firstMoment(page);
  // The ended screen as a run to the top draws it, and a review's rating scale, under the game's own stylesheet.
  await page.evaluate(() => {
    const el = (tag: string, attrs: Record<string, string>, ...kids: (Node | string)[]) => {
      const e = document.createElement(tag);
      for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
      e.append(...kids);
      return e;
    };
    const rungs = [['Line manager', '40 weeks'], ['Senior manager', '18 months'], ['Director', '12 quarters'], ['VP', '6 quarters']];
    const ladder = el('ol', { class: 'career-ladder' }, ...rungs.map(([n, t], i) => el('li', { 'data-step': String(i) }, el('strong', {}, n!), el('span', {}, t!))));
    const marks = el('span', { class: 'rating-marks' }, ...Array.from({ length: 14 }, () => el('span', { 'data-tone': 'high' })));
    const career = el('div', { class: 'career' }, el('ul', {}, el('li', {}, 'Reviews: exceeds, exceeds, outstanding, meets, exceeds, exceeds, outstanding ', marks)));
    const scale = el('div', { class: 'rating-scale' }, ...['below', 'partial', 'meets', 'exceeds', 'outstanding'].map((w) => el('span', {}, w)));
    document.querySelector('#app')!.append(el('section', { 'data-screen': 'ended', class: 'ended' }, el('div', { class: 'ended-grid' }, el('div', { class: 'ended-main' }, ladder, scale), career)));
  });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});

// @spec UI-LAYOUT-017
test('a press outside an open pop-over closes it, and a press on another pop-over’s button opens that one', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await firstMoment(page);
  const habits = page.locator('[data-panel=habits] [data-part=menu-body]');
  await page.locator('[data-panel=habits] > summary').click();
  await expect(habits).toBeVisible();
  // a press inside keeps it open
  await habits.click({ position: { x: 8, y: 8 } });
  await expect(habits).toBeVisible();
  // a press outside, in an empty corner of the page, closes it
  await page.mouse.click(8, 892);
  await expect(habits).toBeHidden();
  // a press on another pop-over's button: the one open closes, that one opens
  await page.locator('[data-panel=habits] > summary').click();
  await page.locator('[data-panel=help] > summary').click();
  await expect(habits).toBeHidden();
  await expect(page.locator('[data-panel=help] [data-part=menu-body]')).toBeVisible();
  // a person's card closes the same way
  await page.locator('details.chip-card > summary').first().click();
  await expect(page.locator('details.chip-card[open]')).toHaveCount(1);
  await page.mouse.click(8, 892);
  await expect(page.locator('details.chip-card[open]')).toHaveCount(0);
  await expect(page.locator('[data-panel=help] [data-part=menu-body]')).toBeHidden();
});

// @spec UI-SAVE-009, UI-SAVE-011
test('the save tools sit in the header as icons, and a discard asks under the header without moving the columns', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await firstMoment(page);
  const header = await box(page, 'header.status');
  const tools = await box(page, 'header [data-panel=save]');
  expect(tools.y + tools.height).toBeLessThanOrEqual(header.y + header.height);
  await expect(page.getByRole('button', { name: 'Export save' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Discard and start over' })).toBeVisible();
  const before = await box(page, '[data-column=lead]');
  await page.locator('[data-action=discard]').click();
  const confirm = (await box(page, 'header [data-panel=save] .confirm'));
  expect(confirm.y).toBeGreaterThanOrEqual(header.y + header.height - 1);
  expect(confirm.x + confirm.width).toBeLessThanOrEqual(1440);
  expect(await box(page, '[data-column=lead]')).toEqual(before);
  expect(await pageScrolls(page)).toBe(false);
  // the screen under the header dims and blurs while it asks, the header above it
  const scrim = () => page.evaluate(() => { const s = getComputedStyle(document.body, '::after'); return { opacity: s.opacity, z: Number(s.zIndex), blur: s.backdropFilter }; });
  await expect.poll(async () => (await scrim()).opacity).toBe('1');
  expect((await scrim()).blur).toContain('blur');
  expect(await page.evaluate(() => Number(getComputedStyle(document.querySelector('header.status')!).zIndex))).toBeGreaterThan((await scrim()).z);
  await page.getByRole('button', { name: 'Cancel' }).click();
  await expect(page.locator('header [data-panel=save] .confirm')).toHaveCount(0);
  await expect.poll(async () => (await scrim()).opacity).toBe('0');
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

// @spec UI-FACE-010, UI-FACE-011, UI-FACE-012
test('faces blink unless the system asks for reduced motion', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await firstMoment(page);
  const eye = page.locator('[data-panel=team] svg[data-face] .eye').first();
  expect(await eye.evaluate((e) => getComputedStyle(e).animationName)).not.toBe('none');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  expect(await eye.evaluate((e) => getComputedStyle(e).animationName)).toBe('none');
  // A restless ring would turn; under reduced motion no face part animates at all.
  expect(await page.evaluate(() => [...document.querySelectorAll('svg[data-face], svg[data-face] *')].every((e) => getComputedStyle(e).animationName === 'none'))).toBe(true);
});

// @spec UI-FACE-014
test('an opened card shows the person’s face twice the size of their chip’s', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await firstMoment(page);
  const chip = page.locator('[data-chip]').first();
  const small = (await chip.locator(':scope > summary svg[data-face]').boundingBox())!;
  await chip.locator(':scope > summary').click();
  const large = (await chip.locator('[data-part=menu-body] svg[data-face]').boundingBox())!;
  expect(Math.round(small.width)).toBe(36);
  expect(Math.round(large.width)).toBe(72);
  expect(Math.round(large.height)).toBe(72);
});

// @spec UI-LAYOUT-018
test('the start screen sits on a card over the dimmed, blurred page', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('./');
  await expect(page.locator('[data-screen=start]')).toBeVisible();
  await expect.poll(() => page.evaluate(() => getComputedStyle(document.body, '::after').opacity)).toBe('1');
  const look = await page.locator('[data-screen=start]').evaluate((el) => {
    const scrim = getComputedStyle(document.body, '::after');
    const c = getComputedStyle(el);
    const d = document.createElement('div');
    d.style.color = 'var(--accent)';
    document.body.append(d);
    const accent = getComputedStyle(d).color;
    d.remove();
    return { blur: scrim.backdropFilter, scrimZ: Number(scrim.zIndex), z: Number(c.zIndex), bg: c.backgroundColor, edge: c.borderTopColor, accent };
  });
  expect(look.blur).toContain('blur');
  expect(look.z).toBeGreaterThan(look.scrimZ);
  expect(look.bg).not.toBe('rgba(0, 0, 0, 0)');
  expect(look.edge).toBe(look.accent);
});

// @spec UI-SHELL-018
test('the start screen fits a 1280 by 800 window, small print included', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('./');
  await expect(page.locator('[data-screen=start]')).toBeVisible();
  const fit = await page.evaluate(() => ({ scroll: document.documentElement.scrollHeight, view: window.innerHeight }));
  expect(fit.scroll).toBeLessThanOrEqual(fit.view);
  for (const sel of ['[data-part=hero]', 'h1', '[data-part=pitch]', '[data-action=begin]', '[data-action=load]', '[data-part=ladder]', '[data-part=tiles]', '[data-part=copyright]']) {
    await expect(page.locator(`[data-screen=start] ${sel}`).first()).toBeInViewport({ ratio: 1 });
  }
});

// @spec UI-LAYOUT-016
test('on a wide screen the work column takes close to half the width', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await firstMoment(page);
  const [lead, scene] = await Promise.all([page.locator('[data-column=lead]').boundingBox(), page.locator('[data-column=scene]').boundingBox()]);
  expect(lead!.width).toBeGreaterThanOrEqual(352);
  expect(lead!.width / (lead!.width + scene!.width)).toBeGreaterThan(0.4);
  // help is a press away, not open under the heading
  await expect(page.locator('[data-panel=projects] [data-part=help]')).toBeHidden();
  await page.locator('[data-panel=projects] [data-part=help-toggle] > summary').click();
  await expect(page.locator('[data-panel=projects] [data-part=help]')).toBeVisible();
});
