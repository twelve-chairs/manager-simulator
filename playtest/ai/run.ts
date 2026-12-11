import { readFileSync } from 'node:fs';
import type { Page } from '@playwright/test';
import { betterByTitle } from '../harness';
import { AI_TUNING, RefusedThroughout, addReading, underScriptHeadings, askInterview, decide, interviewDue, interviewMessage, panelsDue, panelsReading, reachedBy, scriptQuestions, systemPrompt, type AiClient, type Interview, type Persona, type InterviewWhen, type Promotion, type Step } from './core';
import { act, moveOn, readPage } from './page';

export interface AiRun {
  reached: string;
  steps: Step[];
  interviews: { when: string; interview: Interview }[];
  /** The first line of the error that stopped the run, when one did. */
  error?: string;
  /** Why the run stopped on refusals, when it did (PLAY-AI-021). */
  refused?: string;
}

/**
 * Plays the page from wherever it is: a decision on every screen that asks for one, the other clicks made without a
 * request, and the interview after each promotion's first turns at the new level and at the end. Stops at the run's
 * end, after the interview following the promotion `until` asks for, or at the decision limit.
 */
// @spec PLAY-AI-002, PLAY-AI-004, PLAY-AI-005, PLAY-AI-006, PLAY-AI-008, PLAY-AI-010, PLAY-AI-014, PLAY-AI-021, PLAY-AI-022
export async function playAi(
  page: Page,
  client: AiClient,
  options: { persona: Persona; until: 'promotion' | 'director' | 'end'; maxDecisions: number; decisionModel?: string; interviewModel?: string; interview?: InterviewWhen; batchRefused?: () => string | undefined },
): Promise<AiRun> {
  const system = systemPrompt(options.persona);
  const questions = scriptQuestions(readFileSync(new URL('../HUMAN.md', import.meta.url), 'utf8'));
  const better = betterByTitle();
  let notebook = '';
  let lastRead = '';
  // @spec PLAY-AI-026
  // The last recap read, for the interview's question about the recap.
  let lastRecap = '';
  // @spec PLAY-AI-025
  // The header's panels are read at the level's first decision, and again after each review, as a player opens them.
  let panelsOwed = true;
  const promotions: Promotion[] = [];
  let reached = 'line manager';
  const steps: Step[] = [];
  const interviews: AiRun['interviews'] = [];
  const interview = async (when: string) => {
    const thoughts = steps.flatMap((s) => (s.reply ? [`${s.turn}, ${s.title}: ${s.reply.thinkAloud}`] : []));
    // Each heading on its own as well, for an interview refused whole (PLAY-AI-019).
    const parts = questions.map((q) => ({ heading: q.heading, message: interviewMessage([q], promotions, notebook, thoughts, lastRecap) }));
    // @spec PLAY-AI-027
    const asked = await askInterview(client, system, interviewMessage(questions, promotions, notebook, thoughts, lastRecap), parts, options.interviewModel ?? AI_TUNING.model);
    interviews.push({ when, interview: underScriptHeadings(asked, questions.map((q) => q.heading)) });
  };
  const ORDINAL = ['first', 'second', 'third'];
  /** A promotion's handover: remembered for the interviews, and how far the run got. */
  const promoted = (screen: { title: string; text: string }) => {
    promotions.push({ title: screen.title, text: screen.text, turns: [], interviewed: false });
    reached = reachedBy(screen.title);
  };
  /** Holds the interview once the latest promotion's first turns are played; true when that is where the run was asked to stop. */
  const interviewAfterPromotion = async (turn: string): Promise<boolean> => {
    const latest = promotions.at(-1);
    if (!latest || !interviewDue(latest, turn)) return false;
    latest.interviewed = true;
    // @spec PLAY-AI-014
    if (options.interview !== 'end') await interview(`after the ${ORDINAL[promotions.length - 1] ?? 'last'} promotion and ${AI_TUNING.turnsAfterPromotion} turns at the new level`);
    if (options.until === 'promotion') return promotions.length >= 1;
    return options.until === 'director' && /director/i.test(latest.title);
  };
  /** One decision: asks the model, records the step, and acts on the page. */
  const decideAndAct = async (screen: NonNullable<Awaited<ReturnType<typeof readPage>>['decision']>) => {
    const read = lastRead;
    // Another run of the batch was refused throughout: this one would be too, so it asks nothing more.
    const refusedElsewhere = options.batchRefused?.();
    if (refusedElsewhere) throw new Error(`Another run of this batch was refused throughout: ${refusedElsewhere}`);
    const d = await decide(client, system, screen, notebook, read, options.decisionModel ?? AI_TUNING.model);
    lastRead = '';
    notebook = d.notebook;
    steps.push({ n: steps.length + 1, turn: screen.turn, title: screen.title, screen: screen.text, ...(read && { read }), reply: d.reply, action: d.action, ...(typeof better[screen.title] === 'string' && { better: better[screen.title] as string }), ...(d.note && { note: d.note }) });
    await act(page, screen, d.action, d.habits);
  };

  /** One screen: moves on, or decides; returns why the run stops here, or '' to go on. */
  const playScreen = async (): Promise<'' | 'ended' | 'reached' | 'limit'> => {
    const state = await readPage(page);
    if (state.screen === 'ended') {
      reached += ` (the run ended: ${(await page.locator('[data-field=ending]').textContent()) ?? ''})`;
      return 'ended';
    }
    if (state.reading) lastRead = addReading(lastRead, state.reading);
    if (state.scene === 'recap' && state.reading) lastRecap = state.reading;
    panelsOwed = panelsDue(panelsOwed, state);
    const screen = state.decision;
    if (!screen) {
      if (!(await moveOn(page, state))) throw new Error(`stuck on screen "${state.screen}", scene "${state.scene}"`);
      return '';
    }
    if (screen.kind === 'handover') promoted(screen);
    else if (await interviewAfterPromotion(screen.turn)) return 'reached';
    if (steps.length >= options.maxDecisions) {
      reached += ` (stopped at the limit of ${options.maxDecisions} decisions)`;
      return 'limit';
    }
    if (panelsOwed && screen.kind !== 'handover' && state.headerPanels) {
      lastRead = addReading(lastRead, panelsReading(state.headerPanels));
      panelsOwed = false;
    }
    await decideAndAct(screen);
    return '';
  };

  let stopped = '';
  try {
    for (let guard = 0; guard < 20_000 && !stopped; guard++) stopped = await playScreen();
  } catch (e) {
    // What was played was paid for: return it for the report, with no interview, since that would be one more request.
    const error = (e instanceof Error ? e.message : String(e)).split('\n')[0]!;
    return { reached: `${reached} (stopped by an error: ${error})`, steps, interviews, error, ...(e instanceof RefusedThroughout && { refused: e.message }) };
  }
  if (stopped !== 'reached' || options.interview === 'end') await interview('at the end of the run');
  return { reached, steps, interviews };
}
