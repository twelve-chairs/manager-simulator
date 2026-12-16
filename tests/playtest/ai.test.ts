import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { z } from 'zod';
import {
  AI_TUNING,
  NO_CREDENTIALS,
  addReading,
  askInterview,
  underScriptHeadings,
  RefusedThroughout,
  refusalReason,
  checkReply,
  decide,
  decisionMessage,
  hasCredentials,
  modelProvider,
  interviewDue,
  interviewMessage,
  reachedBy,
  withHeading,
  keepNotebook,
  renderReport,
  runOptions,
  parseSeeds,
  aiWorkers,
  renderBatchSummary,
  scriptQuestions,
  systemPrompt,
  type AiClient,
  type Reply,
  type Screen,
  type Promotion,
  type Step,
  panelsDue,
  panelsReading,
} from '../../playtest/ai/core';
import { batchRefusal, markBatchRefused } from '../../playtest/ai/batch';

const moment = (over: Partial<Screen> = {}): Screen => ({
  kind: 'moment',
  turn: 'Week 3',
  title: 'Quiet in the 1:1',
  text: 'Ada answers every question in the 1:1 with a word or two.',
  choices: [{ id: 'move-on', label: 'Keep the 1:1 on project status' }, { id: 'ask', label: 'Ask what would make the job worth staying for' }],
  habits: [{ id: 'oneOnOnes', label: '1:1s', options: [{ value: 'weekly', label: 'Every week' }, { value: 'fortnightly', label: 'Every other week' }], value: 'fortnightly' }],
  canWait: true,
  ...over,
});
const reply = (over: Partial<Reply> = {}, action: Partial<Reply['action']> = {}): Reply => ({
  thinkAloud: 'She seems withdrawn; I should ask.',
  feeling: 'clear',
  action: { kind: 'choose', choice: '2', fund: [], calibrate: [], ...action },
  habits: [],
  notebook: 'Quiet engineers may be flight risks.',
  ...over,
});
/** A client that answers from a list, recording what it was sent. */
function fake(answers: (Reply | null)[]): AiClient & { sent: string[]; models: string[] } {
  const sent: string[] = [];
  const models: string[] = [];
  return {
    sent,
    models,
    async ask<T>(_system: string, user: string, _schema: z.ZodType<T>, _effort: 'medium' | 'high', model: string) {
      sent.push(user);
      models.push(model);
      return (answers.shift() ?? null) as T | null;
    },
  };
}

describe('the AI playtester', () => {
  // @spec PLAY-AI-001
  it('finds each provider’s credentials where its SDK looks, and says what is missing and how to provide it', () => {
    expect(modelProvider(AI_TUNING.models.ergo)).toBe('bedrock');
    expect(modelProvider(AI_TUNING.models.sonnet)).toBe('anthropic');
    expect(hasCredentials('anthropic', {}, false)).toBe(false);
    expect(hasCredentials('anthropic', { ANTHROPIC_API_KEY: 'k' }, false)).toBe(true);
    expect(hasCredentials('anthropic', { ANTHROPIC_AUTH_TOKEN: 't' }, false)).toBe(true);
    expect(hasCredentials('anthropic', { ANTHROPIC_PROFILE: 'work' }, false)).toBe(true);
    expect(hasCredentials('anthropic', {}, true)).toBe(true);
    expect(hasCredentials('bedrock', {}, false)).toBe(false);
    expect(hasCredentials('bedrock', { ANTHROPIC_API_KEY: 'k' }, false)).toBe(false);
    expect(hasCredentials('bedrock', { AWS_ACCESS_KEY_ID: 'a' }, false)).toBe(true);
    expect(hasCredentials('bedrock', { AWS_BEARER_TOKEN_BEDROCK: 'b' }, false)).toBe(true);
    expect(hasCredentials('bedrock', { AWS_PROFILE: 'dev' }, false)).toBe(true);
    expect(hasCredentials('bedrock', {}, true)).toBe(true);
    expect(NO_CREDENTIALS.anthropic).toMatch(/ant auth login/);
    expect(NO_CREDENTIALS.bedrock).toMatch(/aws login|aws configure/);
    for (const m of Object.values(NO_CREDENTIALS)) expect(m).toMatch(/Nothing was sent/);
  });

  // @spec PLAY-AI-002
  it('sends only the screen’s text, its choices and habits by neutral handles, what was last read, and the notebook', () => {
    const m = decisionMessage(moment(), 'my notes', 'How week 2 went: Bo is less stressed.');
    expect(m).toContain('my notes');
    expect(m).toContain('How week 2 went');
    expect(addReading(addReading('', 'The review: meets.'), 'How week 13 went.')).toMatch(/^The review: meets\.\n[\s\S]*How week 13 went\.$/);
    expect(m).toContain('Ada answers every question');
    expect(m).toContain('- `1`: Keep the 1:1 on project status');
    expect(m).toContain('- `2`: Ask what would make the job worth staying for');
    expect(m).toContain('- `H1` (1:1s), now `2` (Every other week); settings: `1` (Every week), `2` (Every other week)');
    expect(m).toContain('You may also let this wait.');
    // never the game's ids
    for (const id of ['move-on', '`ask`', 'oneOnOnes', 'fortnightly', 'weekly`']) expect(m).not.toContain(id);
    const bets = decisionMessage(moment({ funding: { offers: [{ id: 'bo1', label: 'Atlas' }], groups: [{ id: 'g1', label: 'Payments' }] } }), '', '');
    expect(bets).toMatch(/Bets on offer:\n- `B1`: Atlas/);
    expect(bets).toMatch(/Who could lead one:\n- `G1`: Payments/);
    expect(bets).not.toMatch(/bo1|`g1`/);
    expect(bets).toContain('To fund bets, use the "fund" action');
    const cal = decisionMessage(moment({ calibration: { moves: [{ id: 't1:outstanding:exceeds', label: 'Platform: outstanding down to exceeds' }] } }), '', '');
    expect(cal).toMatch(/Calibration moves[\s\S]*`M1`: Platform: outstanding down to exceeds/);
    expect(cal).not.toContain('t1:outstanding');
    expect(bets).toContain('(empty: you have just started)');
    const promotion = decisionMessage(moment({ title: 'You have been promoted', text: 'You have been promoted\n\nWho leads Platform now?' }), '', '');
    expect(promotion.match(/You have been promoted/g)).toHaveLength(1);
    expect(withHeading({ title: 'You have been promoted', text: 'You have been promoted\n\nWho leads?' })).toBe('You have been promoted\n\nWho leads?');
    expect(systemPrompt('sceptic')).toMatch(/sceptical player/);
  });

  // @spec PLAY-AI-003
  it('accepts only what the screen offers, by its handles, and maps them back to the game’s ids', () => {
    expect(checkReply(moment(), reply())).toMatchObject({ ok: true, action: { kind: 'choose', choiceId: 'ask' } });
    // a handle not on the screen, or the game's id, is refused, naming the handles
    const shout = checkReply(moment(), reply({}, { choice: '3' }));
    expect(shout).toMatchObject({ ok: false, reason: expect.stringContaining('1, 2') });
    expect(shout.ok === false && shout.reason).not.toMatch(/move-on|ask/);
    expect(checkReply(moment(), reply({}, { choice: 'ask' })).ok).toBe(false);
    expect(checkReply(moment({ canWait: false }), reply({}, { kind: 'wait', choice: '' })).ok).toBe(false);
    const badSetting = checkReply(moment(), reply({ habits: [{ habit: 'H1', value: '3' }] }));
    expect(badSetting.ok === false && badSetting.reason).toMatch(/1, 2/);
    expect(badSetting.ok === false && badSetting.reason).not.toMatch(/weekly|fortnightly/);
    expect(checkReply(moment(), reply({ habits: [{ habit: 'oneOnOnes', value: '1' }] })).ok).toBe(false);
    expect(checkReply(moment(), reply({ habits: [{ habit: 'H1', value: '1' }] }))).toMatchObject({ ok: true, habits: [{ habit: 'oneOnOnes', value: 'weekly' }] });
    const calibration = moment({ calibration: { moves: [{ id: 't1:outstanding:exceeds', label: 'Platform: outstanding down to exceeds' }, { id: 't1:meets:exceeds', label: 'Platform: meets up to exceeds' }] } });
    expect(checkReply(calibration, reply({}, { kind: 'calibrate', choice: '', calibrate: [{ move: 'M1', count: 2 }] }))).toMatchObject({ ok: true, action: { kind: 'calibrate', calibrate: { 't1:outstanding:exceeds': 2 } } });
    expect(checkReply(calibration, reply({}, { kind: 'calibrate', choice: '', calibrate: [] }))).toMatchObject({ ok: true, action: { kind: 'calibrate', calibrate: {} } });
    expect(checkReply(calibration, reply({}, { kind: 'calibrate', choice: '', calibrate: [{ move: 'M9', count: 1 }] })).ok).toBe(false);
    expect(checkReply(calibration, reply({}, { kind: 'calibrate', choice: '', calibrate: [{ move: 'M2', count: 0 }] })).ok).toBe(false);
    expect(checkReply(moment(), reply({}, { kind: 'calibrate', choice: '', calibrate: [] })).ok, 'no calibration on this screen').toBe(false);
  });

  // @spec PLAY-AI-016
  it('lists the ways to settle a calibration over the curve among the choices, numbered on, and passes the one named on', () => {
    const settles = [{ id: 'argue', label: 'Settle, and argue for an exception: it spends your reputation' }, { id: 'trim', label: 'Settle, and let the room trim to the curve' }];
    const over = moment({ calibration: { moves: [{ id: 't1:outstanding:exceeds', label: 'Platform: outstanding down to exceeds' }], settles } });
    // the moment's two choices are 1 and 2, so the ways to settle are 3 and 4
    expect(decisionMessage(over, '', '')).toMatch(/- `2`: Ask what would make the job worth staying for\n- `3`: Settle, and argue for an exception: it spends your reputation\n- `4`: Settle, and let the room trim to the curve/);
    expect(checkReply(over, reply({}, { kind: 'calibrate', choice: '4', calibrate: [{ move: 'M1', count: 1 }] }))).toMatchObject({ ok: true, action: { kind: 'calibrate', calibrate: { 't1:outstanding:exceeds': 1 }, settle: 'trim' } });
    expect(checkReply(over, reply({}, { kind: 'calibrate', choice: '4', calibrate: [] }))).toMatchObject({ ok: true, action: { kind: 'calibrate', calibrate: {}, settle: 'trim' } });
    const missing = checkReply(over, reply({}, { kind: 'calibrate', choice: '', calibrate: [] }));
    expect(missing.ok).toBe(false);
    if (!missing.ok) expect(missing.reason).toContain('3 (Settle, and argue for an exception: it spends your reputation), 4 (Settle, and let the room trim to the curve)');
    // heads moved and no way named: settled as the moves leave it
    expect(checkReply(over, reply({}, { kind: 'calibrate', choice: '', calibrate: [{ move: 'M1', count: 1 }] }))).toMatchObject({ ok: true, action: { kind: 'calibrate', calibrate: { 't1:outstanding:exceeds': 1 } } });
    // named as a choice, a way to settle settles that way with no heads moved
    expect(checkReply(over, reply({}, { kind: 'choose', choice: '3', calibrate: [] }))).toMatchObject({ ok: true, action: { kind: 'calibrate', calibrate: {}, settle: 'argue' } });
    const bets = moment({ funding: { offers: [{ id: 'bo1', label: 'A' }, { id: 'bo2', label: 'B' }, { id: 'bo3', label: 'C' }], groups: [{ id: 'g1', label: 'P' }] } });
    expect(checkReply(bets, reply({}, { kind: 'fund', choice: '', fund: [{ bet: 'B1', group: 'G1' }] }))).toMatchObject({ ok: true, action: { kind: 'fund', fund: { bo1: 'g1' } } });
    expect(checkReply(bets, reply({}, { kind: 'fund', choice: '', fund: [{ bet: 'B1', group: 'G1' }, { bet: 'B2', group: 'G1' }, { bet: 'B3', group: 'G1' }] })).ok).toBe(false);
    expect(checkReply(bets, reply({}, { kind: 'fund', choice: '', fund: [{ bet: 'bo1', group: 'G1' }] })).ok).toBe(false);
    expect(checkReply(moment(), reply({}, { kind: 'fund', choice: '', fund: [] })).ok).toBe(false);
  });

  // @spec PLAY-AI-003, PLAY-AI-004, PLAY-AI-009
  it('sends an invalid reply back once with the reason, then lets the moment wait, and treats a refused reply as invalid', async () => {
    const good = fake([reply({}, { choice: '7' }), reply()]);
    const r = await decide(good, 'sys', moment(), 'old', '', AI_TUNING.models.sonnet);
    expect(good.models).toEqual([AI_TUNING.models.sonnet, AI_TUNING.models.sonnet]);
    // the action is recorded by the game's ids
    expect(r.action).toEqual({ kind: 'choose', choiceId: 'ask' });
    expect(r.notebook).toBe('Quiet engineers may be flight risks.');
    expect(good.sent[1]).toMatch(/could not be acted on: There is no choice "7"/);
    expect(good.sent[1]).not.toMatch(/move-on/);
    const bad = await decide(fake([null, reply({}, { choice: '7' })]), 'sys', moment(), 'old', '');
    expect(bad).toMatchObject({ reply: null, action: { kind: 'wait' }, notebook: 'old' });
    // the note says why each reply was refused
    expect(bad.note).toMatch(/^no valid reply after two tries: could not be read; then There is no choice "7"/);
    const unread = fake([null, null]);
    unread.lastFailure = 'cut off';
    expect((await decide(unread, 'sys', moment(), 'old', '')).note).toBe('no valid reply after two tries: could not be read (cut off); then could not be read (cut off)');
    const cannotWait = await decide(fake([null, null]), 'sys', moment({ canWait: false }), 'old', '');
    expect(cannotWait.action).toEqual({ kind: 'choose', choiceId: 'move-on' });
  });

  // @spec PLAY-AI-021
  it('stops the run once enough requests in a row are refused, saying how many and why', async () => {
    const refusing = (already: number): AiClient & { sent: string[] } => {
      const sent: string[] = [];
      const c: AiClient & { sent: string[] } = {
        sent,
        refusedInARow: already,
        async ask(_s: string, user: string) {
          sent.push(user);
          c.lastFailure = 'refused';
          c.lastError = 'reasoning_extraction: blocked';
          return null;
        },
      };
      return c;
    };
    // two refusals fall back as any invalid reply does
    const few = refusing(0);
    expect(await decide(few, 'sys', moment(), 'old', '')).toMatchObject({ reply: null, action: { kind: 'wait' } });
    expect(few.refusedInARow).toBe(2);
    // the fifth in a row stops the run, at once
    const many = refusing(AI_TUNING.refusalsToStop - 1);
    const stop = decide(many, 'sys', moment(), 'old', '');
    await expect(stop).rejects.toBeInstanceOf(RefusedThroughout);
    await expect(stop).rejects.toThrow(`The model refused ${AI_TUNING.refusalsToStop} requests in a row (reasoning_extraction: blocked)`);
    expect(many.sent).toHaveLength(1);
    // a reply that was not refused starts the count again
    const mixed = refusing(3);
    let n = 0;
    mixed.ask = async <T,>() => {
      n += 1;
      mixed.lastFailure = n === 1 ? 'not in the reply format' : 'refused';
      return null as T | null;
    };
    await decide(mixed, 'sys', moment(), 'old', '');
    expect(mixed.refusedInARow).toBe(1);
  });

  // @spec PLAY-AI-022
  it('marks a batch refused, beside its reports, and reads the mark back', () => {
    const dir = mkdtempSync(join(tmpdir(), 'ai-batch-'));
    expect(batchRefusal(dir, 'b1')).toBeUndefined();
    markBatchRefused(dir, 'b1', 'The model refused 5 requests in a row (reasoning_extraction: blocked)');
    expect(batchRefusal(dir, 'b1')).toBe('The model refused 5 requests in a row (reasoning_extraction: blocked)');
    expect(batchRefusal(dir, 'b2')).toBeUndefined();
  });

  // @spec PLAY-AI-004
  it('keeps the notebook to its longest length', () => {
    const long = Array.from({ length: AI_TUNING.notebookWords + 50 }, (_, i) => `w${i}`).join(' ');
    expect(keepNotebook(long).split(' ')).toHaveLength(AI_TUNING.notebookWords);
    expect(keepNotebook('  short notes  ')).toBe('short notes');
  });

  // @spec PLAY-AI-006
  it('asks the human script’s questions for the metrics reached, under its headings', () => {
    const questions = scriptQuestions(readFileSync(new URL('../../playtest/HUMAN.md', import.meta.url), 'utf8'));
    expect(questions.map((q) => q.heading)).toEqual(expect.arrayContaining(['A promotion in the first session', 'Promotion changes the job', 'Skill can be learned']));
    for (const q of questions) expect(q.questions.length).toBeGreaterThan(0);
    const unpromoted = interviewMessage(questions, [], 'notes', ['first thought']);
    expect(unpromoted).not.toContain('### Promotion changes the job');
    expect(unpromoted).not.toContain('You were promoted');
    expect(unpromoted).toContain('1. first thought');
    const promoted = interviewMessage(questions, [{ title: 'You are now a senior manager', text: 'Three teams report to you.' }], 'notes', []);
    expect(promoted).toContain('### Promotion changes the job');
    expect(promoted).toMatch(/You were promoted[\s\S]*You are now a senior manager\nThree teams report to you\./);
  });

  // @spec PLAY-AI-027
  it('files an answer under the script heading its own heading begins with', () => {
    const headings = ['A promotion in the first session', 'Bad outcomes can be traced'];
    const given = { answers: [
      { heading: 'A promotion in the first session — reviews, requirements, and whether I would keep playing', answer: 'a' },
      { heading: 'Bad outcomes can be traced: worst thing', answer: 'b' },
      { heading: 'Bad outcomes can be traced', answer: 'c' },
      { heading: 'Something else entirely', answer: 'd' },
    ] };
    expect(underScriptHeadings(given, headings).answers.map((x) => x.heading)).toEqual(['A promotion in the first session', 'Bad outcomes can be traced', 'Bad outcomes can be traced', 'Something else entirely']);
  });

  // @spec PLAY-AI-026
  it('gives the interview the last weekend recap read, when there was one', () => {
    const questions = [{ heading: 'Choices feel consequential', questions: ['Did the weekend recap tell you what you needed?'] }];
    expect(interviewMessage(questions, [], 'notes', [], 'The weekend\nHow week 9 went')).toContain('The last weekend recap you read:\nThe weekend\nHow week 9 went');
    expect(interviewMessage(questions, [], 'notes', [])).not.toContain('weekend recap you read');
  });

  // @spec PLAY-AI-011
  it('asks an unreadable interview once more with a larger allowance, and records it unreadable only if that fails too', async () => {
    const answers = { answers: [{ heading: 'Skill can be learned', answer: 'Coaching beats fixing.' }] };
    const allowances: (number | undefined)[] = [];
    const client = (replies: unknown[]): AiClient => ({
      async ask<T>(_s: string, _u: string, _z: z.ZodType<T>, _e: 'medium' | 'high', _m: string, maxTokens?: number) {
        allowances.push(maxTokens);
        return (replies.shift() ?? null) as T | null;
      },
    });
    expect(await askInterview(client([null, answers]), 'system', 'questions')).toEqual(answers);
    expect(allowances).toEqual([undefined, AI_TUNING.interviewRetryTokens]);
    allowances.length = 0;
    expect(await askInterview(client([answers]), 'system', 'questions')).toEqual(answers);
    // asked of the model the run names for its interview
    const seen = fake([answers as never]);
    await askInterview(seen, 'system', 'questions', [], AI_TUNING.models.sonnet);
    expect(seen.models).toEqual([AI_TUNING.models.sonnet]);
    expect(allowances).toHaveLength(1);
    expect((await askInterview(client([null, null]), 'system', 'questions')).answers[0]!.answer).toBe('The interview reply could not be read.');
    // with the reason the client gave for each reply
    const failing: AiClient = { async ask() { failing.lastFailure = 'cut off'; return null; } };
    expect((await askInterview(failing, 'system', 'questions')).answers[0]!.answer).toBe('The interview reply could not be read (cut off, then cut off).');
    // and what the parser said, when it threw
    const unparsed: AiClient = { async ask() { unparsed.lastFailure = 'not in the reply format'; unparsed.lastError = 'Unexpected end of JSON input'; return null; } };
    expect((await askInterview(unparsed, 'system', 'questions')).answers[0]!.answer).toBe('The interview reply could not be read (not in the reply format: Unexpected end of JSON input, then not in the reply format: Unexpected end of JSON input).');
  });

  // @spec PLAY-AI-019
  it('asks each heading on its own when the whole interview could not be read twice, keeping what each answers', async () => {
    const asked: string[] = [];
    const refusing = (answerFor: (user: string) => unknown): AiClient => {
      const c: AiClient = {
        async ask<T>(_s: string, user: string) {
          asked.push(user);
          const reply = user === 'whole' ? null : answerFor(user);
          c.lastFailure = reply ? undefined : 'refused';
          c.lastError = reply ? undefined : 'frontier_llm: a policy reason';
          return reply as T | null;
        },
      };
      return c;
    };
    const parts = [{ heading: 'Bad outcomes can be traced', message: 'part one' }, { heading: 'Skill can be learned', message: 'part two' }];
    const one = { answers: [{ heading: 'Bad outcomes can be traced', answer: 'Ledger, from lending.' }] };
    const got = await askInterview(refusing((u) => (u === 'part one' ? one : null)), 'system', 'whole', parts);
    expect(asked).toEqual(['whole', 'whole', 'part one', 'part two']);
    expect(got.answers).toEqual([
      { heading: 'Bad outcomes can be traced', answer: 'Ledger, from lending.' },
      { heading: 'Skill can be learned', answer: 'This part of the interview could not be read (refused: frontier_llm: a policy reason).' },
    ]);
    // a whole interview that failed another way is split too: a shorter reply is less likely to break the same way
    asked.length = 0;
    const cut: AiClient = { async ask(_s: string, user: string) { asked.push(user); cut.lastFailure = 'cut off'; return null; } };
    await askInterview(cut, 'system', 'whole', parts);
    expect(asked).toEqual(['whole', 'whole', 'part one', 'part two']);
  });

  // @spec PLAY-AI-020
  it('says why a refused reply was refused, from the refusal’s category and explanation', () => {
    expect(refusalReason({ category: 'frontier_llm', explanation: 'A policy reason.' })).toBe('frontier_llm: A policy reason.');
    expect(refusalReason({ category: null, explanation: 'A policy reason.' })).toBe('A policy reason.');
    expect(refusalReason({ category: 'cyber' })).toBe('cyber');
    expect(refusalReason(undefined)).toBeUndefined();
  });

  // @spec PLAY-AI-012
  it('names how far a run got from the promotion screen’s title, at any level', () => {
    expect(reachedBy("You've been promoted to senior manager")).toBe('promoted to senior manager');
    expect(reachedBy("You've been promoted to director")).toBe('promoted to director');
    expect(reachedBy("You've been promoted to VP")).toBe('promoted to VP');
    expect(reachedBy('Promotion')).toBe('promoted');
  });

  // @spec PLAY-AI-006
  it('holds the interview after a promotion until the new level’s first turns are played', () => {
    expect(interviewDue(undefined, 'Week 9')).toBe(false);
    const p: Promotion = { title: 'Senior', text: '', turns: [], interviewed: false };
    const turns = Array.from({ length: AI_TUNING.turnsAfterPromotion }, (_, i) => `Month ${i + 1}`);
    for (const t of turns) {
      expect(interviewDue(p, t)).toBe(false);
      expect(interviewDue(p, t), 'a second decision in the same turn').toBe(false);
    }
    expect(interviewDue(p, `Month ${AI_TUNING.turnsAfterPromotion + 1}`)).toBe(true);
    p.interviewed = true;
    expect(interviewDue(p, 'Month 9')).toBe(false);
  });

  // @spec PLAY-AI-007
  it('writes a report opening with the run, then the interview, then the notable moments', () => {
    const steps: Step[] = [
      { n: 1, turn: 'Week 1', title: 'Quiet in the 1:1', screen: '', reply: reply(), action: { kind: 'choose', choiceId: 'ask' }, better: 'ask' },
      { n: 2, turn: 'Week 2', title: 'Scope creep', screen: '', reply: reply({ feeling: 'confused', thinkAloud: 'What does trade mean here?' }), action: { kind: 'choose', choiceId: 'say-yes' }, better: 'trade' },
    ];
    const report = renderReport(
      { version: 'v0.1.99 (abc1234)', persona: 'new-manager', seed: 101, model: 'claude-opus-5-5', reached: 'promoted to senior manager', requests: 3, tokens: { input: 1000, output: 200, cacheRead: 800, cacheWrite: 100 } },
      [{ when: 'after the first promotion', interview: { answers: [{ heading: 'Promotion changes the job', answer: 'I stopped doing night pages.' }] } }],
      steps,
    );
    const at = (s: string) => report.indexOf(s);
    expect(at('v0.1.99 (abc1234)')).toBeGreaterThan(0);
    expect(report).toMatch(/language model, not a person/);
    expect(at('## Interview: after the first promotion')).toBeLessThan(at('## Notable moments'));
    expect(report).toContain('I stopped doing night pages.');
    expect(report).toMatch(/2\. Week 2, Scope creep\*\* \(confused; chose say-yes, not trade\): What does trade mean here\?/);
    expect(report).not.toMatch(/1\. Week 1, Quiet/);
  });

  // @spec PLAY-AI-008
  it('plays one persona to the first promotion by default, and takes options for the rest', () => {
    expect(runOptions({})).toEqual({ persona: 'new-manager', seeds: [101], until: 'promotion', maxDecisions: AI_TUNING.maxDecisions.promotion, decisionModel: AI_TUNING.models.ergo, interviewModel: AI_TUNING.models.ergo, interview: 'each' });
    expect(runOptions({ AI_PERSONA: 'sceptic', AI_SEED: '7', AI_UNTIL: 'director', AI_MAX_DECISIONS: '50', AI_MODEL: 'sonnet' })).toEqual({ persona: 'sceptic', seeds: [7], until: 'director', maxDecisions: 50, decisionModel: AI_TUNING.models.sonnet, interviewModel: AI_TUNING.models.sonnet, interview: 'each' });
    // the interview follows the decisions' model unless the run names its own
    expect(runOptions({ AI_MODEL: 'sonnet', AI_INTERVIEW_MODEL: 'opus' }).interviewModel).toBe(AI_TUNING.models.opus);
    expect(runOptions({ AI_INTERVIEW_MODEL: 'sonnet' })).toMatchObject({ decisionModel: AI_TUNING.models.ergo, interviewModel: AI_TUNING.models.sonnet });
    expect(runOptions({ AI_MODEL: 'opus' })).toMatchObject({ decisionModel: AI_TUNING.models.opus, interviewModel: AI_TUNING.models.opus });
    expect(AI_TUNING.models.ergo).toBe('global.amazon.ergo-1.0');
    for (const bad of [{ AI_PERSONA: 'robot' }, { AI_UNTIL: 'forever' }, { AI_SEED: '-1' }, { AI_MAX_DECISIONS: '0' }, { AI_MODEL: 'gpt' }, { AI_INTERVIEW_MODEL: 'gpt' }, { AI_INTERVIEW: 'never' }]) expect(() => runOptions(bad)).toThrow();
  });

  // @spec PLAY-AI-013, PLAY-AI-014
  it('plays several seeds, a few at once, interviewing each at the end unless asked otherwise', () => {
    expect(parseSeeds('137-140,150, 139')).toEqual([137, 138, 139, 140, 150]);
    for (const bad of ['', '137-', 'a', '140-137', '1.5', '1-500']) expect(() => parseSeeds(bad)).toThrow(/AI_SEEDS/);
    expect(runOptions({ AI_SEEDS: '137-139' })).toMatchObject({ seeds: [137, 138, 139], interview: 'end' });
    expect(runOptions({ AI_SEEDS: '137-139', AI_INTERVIEW: 'each' }).interview).toBe('each');
    expect(runOptions({ AI_SEED: '7', AI_INTERVIEW: 'end' }).interview).toBe('end');
    expect(() => runOptions({ AI_SEED: '7', AI_SEEDS: '8' })).toThrow(/not both/);
    expect(aiWorkers({})).toBe(AI_TUNING.workers);
    expect(aiWorkers({ AI_WORKERS: '5' })).toBe(5);
    for (const bad of ['0', '9', 'two']) expect(() => aiWorkers({ AI_WORKERS: bad })).toThrow(/AI_WORKERS/);
  });

  // @spec PLAY-AI-015
  it('summarizes a batch: a row per seed, the totals, then every seed\'s answer under each question', () => {
    const info = (seed: number, reached: string) => ({ version: 'v1', persona: 'new-manager' as const, seed, model: 'sonnet for decisions', reached, requests: 10, tokens: { input: 100, output: 20, cacheRead: 50, cacheWrite: 5 }, batch: 'b1' });
    const interview = (answer: string) => [{ when: 'at the end of the run', interview: { answers: [{ heading: 'What was the most tedious?', answer }] } }];
    const confused: Step = { n: 1, turn: 'Week 1', title: 'Scope creep', screen: '', reply: { thinkAloud: 'Huh?', feeling: 'confused', action: { kind: 'choose', choice: '1', fund: [], calibrate: [] }, habits: [], notebook: '' }, action: { kind: 'choose', choiceId: 'say-yes' } };
    const summary = renderBatchSummary('b1', [
      { report: 'r-138.md', info: info(138, 'promoted to VP'), steps: [], interviews: interview('Night pages | again.') },
      { report: 'r-137.md', info: info(137, 'line manager'), steps: [confused], interviews: interview('Design reviews.\n\nEvery week.') },
    ]);
    expect(summary).toMatch(/^# AI playtest batch b1/);
    expect(summary.indexOf('| 137 | line manager | 1 | line manager 0/1 | 10 | 155 / 20 | 1 | r-137.md |')).toBeLessThan(summary.indexOf('| 138 | promoted to VP | 0 |  | 10 | 155 / 20 | 0 | r-138.md |'));
    expect(summary).toContain('**Total:** 20 requests, 310 input and 40 output tokens.');
    expect(summary).toMatch(/### What was the most tedious\?\n\n- \*\*Seed 137\*\*: Design reviews\. Every week\.\n- \*\*Seed 138\*\*: Night pages \| again\./);
  });

  // @spec PLAY-AI-022
  it('says in the batch summary that the batch stopped on refusals, and why', () => {
    const info = { version: 'v1', persona: 'new-manager' as const, seed: 1, model: 'm', reached: 'line manager', requests: 5, tokens: { input: 1, output: 0, cacheRead: 0, cacheWrite: 0 }, batch: 'b1' };
    const runs = [{ report: 'r-1.md', info, steps: [], interviews: [] }];
    expect(renderBatchSummary('b1', runs)).not.toMatch(/Stopped on refusals/);
    expect(renderBatchSummary('b1', runs, 'The model refused 5 requests in a row (x)')).toContain('**Stopped on refusals:** The model refused 5 requests in a row (x). The batch\'s other runs stopped before their next decision, and runs not yet begun were not started.');
  });

  // @spec PLAY-AI-025
  it('reads the header panels at a level’s start and after each review, once each time', () => {
    expect(panelsReading('Your promotion\nOpens in 3 reviews.')).toBe("You open the header's panels (your promotion and your goals) and read:\nYour promotion\nOpens in 3 reviews.");
    expect(panelsReading('')).toBe('');
    const week = { screen: 'week', decision: { kind: 'moment' } };
    expect(panelsDue(false, week)).toBe(false);
    expect(panelsDue(true, week)).toBe(true);
    expect(panelsDue(false, { screen: 'review', decision: null })).toBe(true);
    expect(panelsDue(false, { screen: 'handover', decision: { kind: 'handover' } })).toBe(true);
  });

  // @spec PLAY-AI-023
  it('counts the decisions with no valid reply at each level, and names a level played mostly on fallbacks as not judged', () => {
    const info = (seed: number) => ({ version: 'v1', persona: 'new-manager' as const, seed, model: 'm', reached: 'promoted to senior manager', requests: 5, tokens: { input: 1, output: 0, cacheRead: 0, cacheWrite: 0 }, batch: 'b1' });
    const step = (n: number, turn: string, title: string, unanswered: boolean): Step => ({ n, turn, title, screen: '', reply: unanswered ? null : reply(), action: { kind: 'wait' }, ...(unanswered && { note: 'no valid reply after two tries' }) });
    const played = [step(1, 'Week 1', 'A', false), step(2, 'Week 2', 'B', true), step(3, 'Week 3', 'C', false), step(4, 'Promotion', "You've been promoted to senior manager", true), step(5, 'Month 1', 'D', true), step(6, 'Month 2', 'E', false)];
    const answered = [step(1, 'Week 1', 'A', false), step(2, 'Promotion', "You've been promoted to senior manager", false)];
    const summary = renderBatchSummary('b1', [
      { report: 'r-1.md', info: info(1), steps: played, interviews: [] },
      { report: 'r-2.md', info: info(2), steps: answered, interviews: [] },
    ]);
    expect(summary).toContain('| Seed | How far it got | Decisions | No valid reply | Requests |');
    expect(summary).toContain('| 1 | promoted to senior manager | 6 | line manager 1/3, senior manager 2/3 | 5 |');
    expect(summary).toContain('| 2 | promoted to senior manager | 2 | line manager 0/1, senior manager 0/1 | 5 |');
    expect(summary).toContain('**Not judged:** seed 1 at senior manager: the model gave no valid reply to 2 of 3 decisions there, so it was played on fallbacks. Read that seed\'s answers about senior manager as a player who never answered.');
    // @spec PLAY-AI-024
    expect(summary).toContain('## Decisions with no valid reply');
    expect(summary).toContain('- **Seed 1, 2. Week 2, B**: no valid reply after two tries');
    expect(summary).toContain('- **Seed 1, 5. Month 1, D**: no valid reply after two tries');
    expect(renderBatchSummary('b1', [{ report: 'r-2.md', info: info(2), steps: answered, interviews: [] }])).not.toContain('## Decisions with no valid reply');
    // a half is not more than half
    expect(summary).not.toMatch(/Not judged:\*\* seed 1 at line manager|Not judged:\*\* seed 2/);
  });
});
