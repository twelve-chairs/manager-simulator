import { expect, test } from '@playwright/test';
import type { z } from 'zod';
import { AI_TUNING, type AiClient } from './ai/core';
import { playAi } from './ai/run';
import { play, startSeeded, watch } from './harness';

/**
 * The AI playtester's driver with a fake client in place of the model, so it costs nothing and runs with the playtests:
 * a scripted sound player carries a run to the director's handover, then the fake plays on, taking the first valid action on
 * every screen. It checks that the driver reads every kind of decision screen and acts on it in the real page.
 */
function fakeClient(): AiClient & { asked: string[] } {
  const asked: string[] = [];
  // Changes the first habit offered, once, as a player trying the habits does.
  let habitChanged = false;
  return {
    asked,
    async ask<T>(_system: string, user: string, schema: z.ZodType<T>): Promise<T | null> {
      asked.push(user);
      if (user.includes('The facilitator asks you')) return schema.parse({ answers: [{ heading: 'Promotion changes the job', answer: 'A fake answer.' }] });
      const choice = /Choices[^\n]*:\n- `([^`]+)`/.exec(user)?.[1] ?? '';
      const bet = /Bets on offer:\n- `([^`]+)`[\s\S]*Who could lead one:\n- `([^`]+)`/.exec(user);
      const move = /Calibration moves[^\n]*\n- `([^`]+)`/.exec(user);
      // Over the curve, the last way to settle: letting the room trim.
      const settle = /choices ((?:`[^`]+`, )*)`([^`]+)` settle it/.exec(user)?.[2] ?? '';
      const none = { fund: [], calibrate: [] };
      let action: Record<string, unknown> = { ...none, kind: 'choose', choice };
      if (bet) action = { ...none, kind: 'fund', choice: '', fund: [{ bet: bet[1], group: bet[2] }] };
      else if (move) action = { ...none, kind: 'calibrate', choice: settle, calibrate: [{ move: move[1], count: 1 }] };
      const habit = habitChanged ? null : /Habits:\n- `(H\d+)`[^\n]*settings: `[^`]+` \([^)]*\), `([^`]+)`/.exec(user);
      if (habit) habitChanged = true;
      return schema.parse({ thinkAloud: 'A fake thought.', feeling: 'clear', action, habits: habit ? [{ habit: habit[1], value: habit[2] }] : [], notebook: 'Fake notes.' });
    },
  };
}

// @spec PLAY-AI-002, PLAY-AI-003, PLAY-AI-004, PLAY-AI-005, PLAY-AI-018
test('the AI playtester’s driver reads and acts on every kind of decision screen, with a fake client', async ({ page }) => {
  test.setTimeout(10 * 60_000);
  const problems = watch(page);
  let carried = false;
  // Any seed whose scripted sound run reaches the director will do; which ones do moves with tuning and content.
  for (let seed = 101; seed <= 140; seed++) {
    await startSeeded(page, seed);
    const s = await play(page, { strategy: 'sound', seed, maxWeeks: 200, until: 'directorHandover' });
    if (s.seen.directorHandover) {
      carried = true;
      break;
    }
  }
  expect(carried, 'a scripted run reached the director').toBe(true);
  const client = fakeClient();
  const run = await playAi(page, client, { persona: 'new-manager', until: 'end', maxDecisions: 60 });
  // nothing stopped the run: a habit set in the header's closed menu once held it for hours
  expect(run.error).toBeUndefined();
  const kinds = new Set(run.steps.map((s) => s.action.kind));
  expect([...kinds].sort((a, b) => a.localeCompare(b))).toEqual(['choose', 'fund']);
  expect(run.steps.filter((s) => s.note), 'every fake reply was valid').toEqual([]);
  // the screen text reaches the playtester, and nothing of the game's state does
  expect(client.asked.some((m) => m.includes('Your senior managers'))).toBe(true);
  // a picture hidden from assistive technology is not read: its captions alone, without it, read as garbled text
  expect(client.asked.some((m) => m.includes('Who leads them?'))).toBe(false);
  expect(client.asked.some((m) => /promoted/i.test(m))).toBe(true);
  // How to play is open in a level's first turns, as a newcomer sees it
  expect(client.asked.some((m) => m.includes('How to play'))).toBe(true);
  // A reaction is read before the next decision: the scene's text, not the panels around it.
  expect(client.asked.some((m) => /reactions, recaps and reviews, in order\):\n[\s\S]*After your choice:\n\S/.test(m))).toBe(true);
  // The model is shown neutral handles, never the game's ids, which read as an answer key.
  expect(client.asked.filter((m) => /`(self|pushBack|backUp|takeOver|rollBack|give:[^`]*|agree|decide|letRun|coach|stepIn|rotation|seniors|me|fortnightly|weekly)`/.test(m))).toEqual([]);
  // and the transcript keeps what was read with the decision it came before, so a report's claims can be checked
  expect(run.steps.some((s) => s.read?.includes('After your choice:'))).toBe(true);
  expect(client.asked.some((m) => /"seed"|rngState|leniency/.test(m))).toBe(false);
  expect(run.interviews.length).toBeGreaterThan(0);
  // the interview after the promotion follows the director's first quarters, and is told of the promotion
  expect(run.interviews[0]?.when).toMatch(/after the first promotion and \d+ turns/);
  expect(client.asked.find((m) => m.includes('The facilitator asks you'))).toMatch(/You were promoted[\s\S]*director/i);
  expect(problems).toEqual([]);
});

// @spec PLAY-AI-010
test('the AI playtester keeps what it played when a request fails, and holds no interview', async ({ page }) => {
  await startSeeded(page, 101);
  const working = fakeClient();
  let calls = 0;
  const failing: AiClient = {
    async ask(system, user, schema, effort, model) {
      calls += 1;
      if (calls > 3) throw new Error('400 Your credit balance is too low\nmore detail');
      return working.ask(system, user, schema, effort, model);
    },
  };
  const run = await playAi(page, failing, { persona: 'new-manager', until: 'end', maxDecisions: 60 });
  expect(run.steps).toHaveLength(3);
  expect(run.interviews).toEqual([]);
  expect(run.error).toBe('400 Your credit balance is too low');
  expect(run.reached).toMatch(/stopped by an error: 400 Your credit balance is too low\)$/);
  expect(calls).toBe(4);
});

// @spec PLAY-AI-021, PLAY-AI-022
test('the AI playtester stops a run refused throughout, or one whose batch was, and holds no interview', async ({ page }) => {
  await startSeeded(page, 101);
  let calls = 0;
  const refusing: AiClient = {
    async ask() {
      calls += 1;
      refusing.lastFailure = 'refused';
      refusing.lastError = 'reasoning_extraction: blocked';
      return null;
    },
  };
  const run = await playAi(page, refusing, { persona: 'new-manager', until: 'end', maxDecisions: 60 });
  expect(calls).toBe(AI_TUNING.refusalsToStop);
  expect(run.interviews).toEqual([]);
  expect(run.refused).toBe(`The model refused ${AI_TUNING.refusalsToStop} requests in a row (reasoning_extraction: blocked)`);
  expect(run.reached).toMatch(/stopped by an error: The model refused 5 requests in a row \(reasoning_extraction: blocked\)\)$/);
  // another run of the batch was refused: this one stops before its next decision, asking nothing
  await startSeeded(page, 102);
  const working = fakeClient();
  const stopped = await playAi(page, working, { persona: 'new-manager', until: 'end', maxDecisions: 60, batchRefused: () => 'The model refused 5 requests in a row (x)' });
  expect(working.asked).toEqual([]);
  expect(stopped.error).toBe('Another run of this batch was refused throughout: The model refused 5 requests in a row (x)');
  expect(stopped.refused).toBeUndefined();
});

// @spec PLAY-AI-002, PLAY-AI-003
test('the AI playtester moves heads in a senior manager calibration, with a fake client', async ({ page }) => {
  test.setTimeout(10 * 60_000);
  const problems = watch(page);
  let carried = false;
  for (let seed = 101; seed <= 140; seed++) {
    await startSeeded(page, seed);
    const s = await play(page, { strategy: 'sound', seed, maxWeeks: 120, until: 'seniorHandover' });
    if (s.seen.handover) {
      carried = true;
      break;
    }
  }
  expect(carried, 'a scripted run reached the senior manager').toBe(true);
  const client = fakeClient();
  // Six months reach the first review's calibration.
  const run = await playAi(page, client, { persona: 'new-manager', until: 'director', maxDecisions: 40 });
  expect(run.steps.some((s) => s.action.kind === 'calibrate'), 'a calibration was settled with a move').toBe(true);
  expect(run.steps.filter((s) => s.note), 'every fake reply was valid').toEqual([]);
  expect(problems).toEqual([]);
});

// @spec PLAY-AI-014
test('the AI playtester interviewed at the end only stops where it was asked, and is interviewed once, there', async ({ page }) => {
  test.setTimeout(10 * 60_000);
  let carried = false;
  for (let seed = 101; seed <= 140; seed++) {
    await startSeeded(page, seed);
    const s = await play(page, { strategy: 'sound', seed, maxWeeks: 200, until: 'directorHandover' });
    if (s.seen.directorHandover) {
      carried = true;
      break;
    }
  }
  expect(carried, 'a scripted run reached the director').toBe(true);
  const client = fakeClient();
  const run = await playAi(page, client, { persona: 'new-manager', until: 'director', maxDecisions: 60, interview: 'end' });
  expect(run.reached).toMatch(/^promoted to director$/i);
  expect(run.interviews.map((i) => i.when)).toEqual(['at the end of the run']);
  expect(client.asked.filter((m) => m.includes('The facilitator asks you'))).toHaveLength(1);
  expect(client.asked.find((m) => m.includes('The facilitator asks you'))).toMatch(/You were promoted[\s\S]*director/i);
});
