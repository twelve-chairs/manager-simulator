/**
 * The AI playtester's pure parts (docs/intent/playtest, The AI Playtester): what it is shown, what it may reply, the
 * prompts, the interview and the report. Nothing here touches the browser or the network, so it is tested with
 * made-up screens and a fake client.
 */
import { z } from 'zod';

/** A screen that asks the player for a decision, as text, with what can be chosen on it. */
export interface Screen {
  /** `moment`, `before-monday` (the scene before a level's first turn) or `handover`. */
  kind: 'moment' | 'before-monday' | 'handover';
  /** The level on screen, as the player reads it: week, month or quarter. */
  turn: string;
  title: string;
  /** Everything a player reads on the screen: the header, the panels and the scene. */
  text: string;
  choices: { id: string; label: string }[];
  /** The habits panel: each habit's id, its options' values and labels, and its current value. */
  habits: { id: string; label: string; options: { value: string; label: string }[]; value: string }[];
  /** Strategy bets: each offer and the groups that could carry it. */
  funding?: { offers: { id: string; label: string }[]; groups: { id: string; label: string }[] };
  /**
   * Calibration: each move of one head the scene offers, by its id (team:from:to), and, while the moves stand over the
   * curve, the ways to settle it, which answer the room as they settle (`argue`, `trim`).
   */
  calibration?: { moves: { id: string; label: string }[]; settles?: { id: string; label: string }[] };
  /** Whether the moment can be let wait. */
  canWait: boolean;
}

export const PERSONAS = {
  'new-manager': 'You were promoted to manage your first team six months ago. You care about doing right by people and are still learning what the job is.',
  'promoted-engineer': 'You were a strong engineer for ten years and have just become a manager for the first time. You are practical, a little impatient with process, and learning to work through other people.',
  sceptic: 'You are a sceptical player who likes to test a game\'s edges: you try the choices a sensible manager would avoid, to see whether the game notices and responds believably.',
} as const;
export type Persona = keyof typeof PERSONAS;

export const AI_TUNING = {
  /** The model a run plays on unless its options name another: Amazon Ergo 1.0 on Bedrock, by its global inference profile. */
  model: 'global.amazon.ergo-1.0',
  /** The models a run can be played and interviewed with (AI_MODEL, AI_INTERVIEW_MODEL). */
  models: { ergo: 'global.amazon.ergo-1.0', opus: 'claude-opus-5-5', sonnet: 'claude-sonnet-5-5' },
  /** Retries, with the SDK's backoff, of a request that fails on the network or a server error. */
  requestRetries: 6,
  /** An outage the retries did not outlast: how long to wait before asking again, and how many times for one request. */
  outageWaitSeconds: 60,
  outageWaits: 30,
  /** How long a click or selection in the page may take before it counts as a failed step. */
  actionTimeoutSeconds: 30,
  /** The notebook's longest length, in words; a longer reply is cut to it. */
  notebookWords: 300,
  /** Decisions before a run stops, by how far it goes. */
  maxDecisions: { promotion: 240, director: 720, end: 900 },
  /** Turns played at a new level before the interview that follows a promotion. */
  turnsAfterPromotion: 3,
  /** The share of a level's decisions with no valid reply above which the batch summary calls that level not judged. */
  unjudgedShare: 0.5,
  /** The reply allowance, in tokens, of a request, and of an interview asked again after a reply that could not be read. */
  replyTokens: 16000,
  interviewRetryTokens: 32000,
  /** Decision requests refused in a row that stop a run, and its batch with it. */
  refusalsToStop: 5,
  /** Runs played at once when a batch names several seeds (AI_WORKERS). */
  workers: 3,
} as const;

/** What the playtester replies to a decision. Every field is always present, so the schema is strict. */
export const ReplySchema = z.object({
  thinkAloud: z.string().describe('What you are thinking, in one to four sentences, as a player thinking aloud.'),
  feeling: z.enum(['clear', 'unsure', 'confused', 'surprised']).describe('How clear this screen and its choices were to you.'),
  action: z.object({
    // Later levels' actions are described as such, so a player who never meets them isn't left wondering where they are.
    kind: z.enum(['choose', 'wait', 'fund', 'calibrate']).describe('What you do: choose a choice, or wait; fund and calibrate only where the screen offers them.'),
    choice: z.string().describe('For choose: the handle of the choice, as in `2`. Otherwise an empty string.'),
    fund: z.array(z.object({ bet: z.string(), group: z.string() })).describe('For fund, only on a screen that shows bets to fund: each bet funded (`B1`) and the group to carry it (`G1`). Otherwise empty.'),
    calibrate: z.array(z.object({ move: z.string(), count: z.number().int() })).describe('For calibrate, only on a screen that shows moves: each move (`M1`) and how many heads to move that way, then settle. Empty settles as proposed. Otherwise empty.'),
  }),
  habits: z.array(z.object({ habit: z.string(), value: z.string() })).describe('Habit changes to make before acting, if any, by the habit\'s handle (`H1`) and the setting\'s (`2`). Usually empty.'),
  notebook: z.string().describe('Your notebook, rewritten: what you have learned about the game, what you suspect, what you would do differently. Under 300 words.'),
});
export type Reply = z.infer<typeof ReplySchema>;

/** The interview's reply: an answer under each heading asked. */
export const InterviewSchema = z.object({
  answers: z.array(z.object({ heading: z.string(), answer: z.string() })),
});
export type Interview = z.infer<typeof InterviewSchema>;

/** An action the harness can take on the page, once checked. */
export type Action =
  | { kind: 'choose'; choiceId: string }
  | { kind: 'wait' }
  | { kind: 'fund'; fund: Record<string, string> }
  | { kind: 'calibrate'; calibrate: Record<string, number>; settle?: string };

/**
 * The neutral handles a screen's items are shown by, in place of the game's ids, which name what a choice does in the
 * game's own terms and read as an answer key. Choices and a habit's settings are numbered; the other lists carry a
 * letter for their kind, so a reply that changes a habit and calibrates at once cannot mix them up.
 */
// @spec PLAY-AI-002, PLAY-AI-003
export function handlesOf(screen: Screen) {
  const numbered = <T>(items: T[], prefix = '', from = 0) => items.map((item, i) => ({ handle: `${prefix}${from + i + 1}`, item }));
  return {
    choices: numbered(screen.choices),
    habits: numbered(screen.habits, 'H').map(({ handle, item }) => ({ handle, item, settings: numbered(item.options) })),
    moves: numbered(screen.calibration?.moves ?? [], 'M'),
    // @spec PLAY-AI-016
    // Ways to settle are buttons on the screen like its choices, so they are numbered on from them.
    settles: numbered(screen.calibration?.settles ?? [], '', screen.choices.length),
    bets: numbered(screen.funding?.offers ?? [], 'B'),
    groups: numbered(screen.funding?.groups ?? [], 'G'),
  };
}

const listed = (xs: { handle: string }[]) => xs.map((x) => x.handle).join(', ') || 'none';

type Handles = ReturnType<typeof handlesOf>;
type HabitChange = { habit: string; value: string };
type Checked<X> = { ok: true; value: X } | { ok: false; reason: string };
type ReplyAction = Reply['action'];
const refuse = (reason: string): { ok: false; reason: string } => ({ ok: false, reason });

/** The habit changes a reply names, by the game's ids. */
function checkHabits(h: Handles, changes: Reply['habits']): Checked<HabitChange[]> {
  const habits: HabitChange[] = [];
  for (const change of changes) {
    const habit = h.habits.find((x) => x.handle === change.habit);
    if (!habit) return refuse(`There is no habit "${change.habit}" on this screen. The habits are: ${listed(h.habits)}.`);
    const setting = habit.settings.find((x) => x.handle === change.value);
    if (!setting) return refuse(`"${change.value}" is not a setting for ${habit.item.label}. Its settings are: ${listed(habit.settings)}.`);
    habits.push({ habit: habit.item.id, value: setting.item.value });
  }
  return { ok: true, value: habits };
}

function checkChoose(_screen: Screen, h: Handles, a: ReplyAction): Checked<Action> {
  // A way to settle named as a choice settles that way, as the screen's own button would with no heads moved.
  // @spec PLAY-AI-016
  const settle = h.settles.find((x) => x.handle === a.choice);
  if (settle) return { ok: true, value: { kind: 'calibrate', calibrate: {}, settle: settle.item.id } };
  const choice = h.choices.find((x) => x.handle === a.choice);
  if (!choice) return refuse(`There is no choice "${a.choice}". The choices are: ${listed([...h.choices, ...h.settles])}.`);
  return { ok: true, value: { kind: 'choose', choiceId: choice.item.id } };
}

function checkWait(screen: Screen): Checked<Action> {
  if (!screen.canWait) return refuse('This screen cannot be let wait: pick one of its choices.');
  return { ok: true, value: { kind: 'wait' } };
}

function checkFund(screen: Screen, h: Handles, a: ReplyAction): Checked<Action> {
  if (!screen.funding) return refuse('There are no bets to fund on this screen.');
  const fund: Record<string, string> = {};
  for (const f of a.fund) {
    const bet = h.bets.find((x) => x.handle === f.bet);
    if (!bet) return refuse(`"${f.bet}" is not a bet on offer. The bets are: ${listed(h.bets)}.`);
    const group = h.groups.find((x) => x.handle === f.group);
    if (!group) return refuse(`"${f.group}" is not one of your groups. The groups are: ${listed(h.groups)}.`);
    fund[bet.item.id] = group.item.id;
  }
  if (Object.keys(fund).length > 2) return refuse('At most two bets can be funded.');
  return { ok: true, value: { kind: 'fund', fund } };
}

function checkCalibrate(screen: Screen, h: Handles, a: ReplyAction): Checked<Action> {
  if (!screen.calibration) return refuse('There is no calibration on this screen.');
  const calibrate: Record<string, number> = {};
  for (const m of a.calibrate) {
    const move = h.moves.find((x) => x.handle === m.move);
    if (!move) return refuse(`"${m.move}" is not a move on offer. The moves are: ${listed(h.moves)}.`);
    if (m.count < 1) return refuse('Move at least one head, or leave the move out.');
    calibrate[move.item.id] = (calibrate[move.item.id] ?? 0) + m.count;
  }
  // @spec PLAY-AI-016
  if (h.settles.length === 0) return { ok: true, value: { kind: 'calibrate', calibrate } };
  const settle = h.settles.find((x) => x.handle === a.choice);
  // Moves that bring the teams within the curve need no way of settling over it: the page settles as they leave it.
  if (!settle && Object.keys(calibrate).length > 0) return { ok: true, value: { kind: 'calibrate', calibrate } };
  if (!settle) return refuse(`Say how to settle in "choice": ${h.settles.map((x) => `${x.handle} (${x.item.label})`).join(', ')}.`);
  return { ok: true, value: { kind: 'calibrate', calibrate, settle: settle.item.id } };
}

function checkAction(screen: Screen, h: Handles, a: ReplyAction): Checked<Action> {
  switch (a.kind) {
    case 'choose':
      return checkChoose(screen, h, a);
    case 'wait':
      return checkWait(screen);
    case 'fund':
      return checkFund(screen, h, a);
    case 'calibrate':
      return checkCalibrate(screen, h, a);
  }
}

/** Checks a reply against what the screen offers, returning the action and habit changes to make, or why not. */
// @spec PLAY-AI-003
export function checkReply(screen: Screen, reply: Reply): { ok: true; action: Action; habits: HabitChange[] } | { ok: false; reason: string } {
  const h = handlesOf(screen);
  // Replies name what they pick by the screen's handles; the action returned uses the game's ids.
  const habits = checkHabits(h, reply.habits);
  if (!habits.ok) return habits;
  const action = checkAction(screen, h, reply.action);
  if (!action.ok) return action;
  return { ok: true, action: action.value, habits: habits.value };
}

/** The notebook, kept to its longest length in words. */
// @spec PLAY-AI-004
export const keepNotebook = (notebook: string) => notebook.trim().split(/\s+/).slice(0, AI_TUNING.notebookWords).join(' ');

/** The fixed system prompt: the persona and how the game is played. The same for every request in a run, so it caches. */
export function systemPrompt(persona: Persona): string {
  return [
    'You are playtesting a management game for the first time. It is fiction, simplified for play: you manage engineers, then managers, then a whole organization, and each promotion is meant to feel like a new job.',
    `Who you are: ${PERSONAS[persona]}`,
    'You know only what the screen shows you and what you wrote in your notebook. Play as yourself: choose what you would really choose, and do not try to game the rules.',
    'Each time, think aloud briefly, say how clear the screen was, take one action the screen offers, and rewrite your notebook.',
    'Actions: "choose" one of the listed choices by its handle (`1`, `2`, …); "wait" to let the moment pass when the screen allows it; "fund" to fund at most two bets (`B1`, …), naming each bet\'s carrying group (`G1`, …); "calibrate" to move heads between ratings in a calibration (moves `M1`, …, each once per head), then settle it. You may also change habits before acting, naming the habit (`H1`, …) and the setting (`1`, `2`, …) shown. Handles are numbered on each screen and mean nothing beyond it.',
  ].join('\n\n');
}

/** Adds a recap or review to what the player has read since their last decision, keeping the order read. */
// @spec PLAY-AI-002
export function addReading(read: string, reading: string): string {
  return read ? `${read}\n\n---\n\n${reading}` : reading;
}

/** What the header's panels say, read as a player opens them: at a level's first decision and the first after each review. */
// @spec PLAY-AI-025
export function panelsReading(panels: string): string {
  return panels ? `You open the header's panels (your promotion and your goals) and read:\n${panels}` : '';
}

/** Whether the header's panels are read before this decision: due at a level's start and after a review, until read once. */
// @spec PLAY-AI-025
export function panelsDue(due: boolean, state: { screen: string; decision: { kind: string } | null }): boolean {
  if (state.screen === 'review' || state.decision?.kind === 'handover') return true;
  return due;
}

/** A screen's title and text with the heading once: a screen whose text opens with its own heading keeps just the text. */
export const withHeading = (s: { title: string; text: string }): string => (s.text.startsWith(s.title) ? s.text : `${s.title}\n${s.text}`);

/** A screen's choices, one line each: its handle in backticks, then its label. */
const listChoices = (choices: { handle: string; item: { label: string } }[]) => choices.map((c) => '- `' + c.handle + '`: ' + c.item.label).join('\n');

/** The user message for one decision: the notebook, what was last read, and the screen. */
// @spec PLAY-AI-002
export function decisionMessage(screen: Screen, notebook: string, lastRead: string): string {
  const h = handlesOf(screen);
  const lines = [
    `Your notebook:\n${notebook || '(empty: you have just started)'}`,
    ...(lastRead ? [`What you read since your last decision (reactions, recaps and reviews, in order):\n${lastRead}`] : []),
    `The screen now (${screen.turn}):\n${withHeading(screen)}`,
    `Choices (pick one by its handle in backticks):\n${listChoices([...h.choices, ...h.settles]) || '(none)'}`,
    screen.canWait ? 'You may also let this wait.' : 'This cannot be let wait.',
  ];
  if (h.habits.length) {
    const now = (x: (typeof h.habits)[number]) => x.settings.find((o) => o.item.value === x.item.value);
    const settings = (x: (typeof h.habits)[number]) => x.settings.map((o) => '`' + o.handle + '` (' + o.item.label + ')').join(', ');
    const habitLine = (x: (typeof h.habits)[number]) => `- \`${x.handle}\` (${x.item.label}), now \`${now(x)?.handle ?? '?'}\` (${now(x)?.item.label ?? x.item.value}); settings: ${settings(x)}`;
    lines.push(`Habits:\n${h.habits.map(habitLine).join('\n')}`);
  }
  const list = (xs: { handle: string; item: { label: string } }[]) => xs.map((x) => `- \`${x.handle}\`: ${x.item.label}`).join('\n');
  // The scene's own controls for bets are actions, not listed choices, so the message says how to use them.
  if (screen.calibration) lines.push(`Calibration moves (each moves one head; give a count to move several; moves apply in the order given, so a head moved into a row can be moved on from it):\n${list(h.moves)}`);
  if (h.settles.length) lines.push(`As the moves stand, the group is over the curve, so settling also answers the room: choices ${h.settles.map((x) => '`' + x.handle + '`').join(', ')} settle it. To move heads first, use "calibrate" and name one of them in "choice".`);
  if (screen.funding) lines.push(`Bets on offer:\n${list(h.bets)}\nWho could lead one:\n${list(h.groups)}\nTo fund bets, use the "fund" action with up to two bets, each with the group to carry it; the listed choice declines them all.`);
  return lines.join('\n\n');
}

/** The human script's questions, by heading: each `### heading` with its "Ask afterwards" bullets. */
export function scriptQuestions(human: string): { heading: string; questions: string[] }[] {
  const out: { heading: string; questions: string[] }[] = [];
  for (const section of human.split(/^### /m).slice(1)) {
    const heading = section.split('\n')[0]!.trim();
    const ask = section.split('**Ask afterwards**')[1]?.split(/\n\n|^#/m)[0] ?? '';
    const questions = ask.split('\n').map((l) => l.replace(/^- /, '').trim()).filter((l) => l && !/^If they weren.t promoted/.test(l));
    if (questions.length) out.push({ heading, questions });
  }
  return out;
}

/** A promotion the run reached: its screen, and the turns played at the new level since. */
export interface Promotion {
  title: string;
  text: string;
  turns: string[];
  interviewed: boolean;
}

/**
 * Records a turn at the level a run was promoted to, and says whether the interview that follows the promotion is
 * due: once the tuned number of turns has been played there, before the next turn's first decision.
 */
// @spec PLAY-AI-006
export function interviewDue(promotion: Promotion | undefined, turn: string): boolean {
  if (!promotion || promotion.interviewed || !turn || promotion.turns.includes(turn)) return false;
  if (promotion.turns.length >= AI_TUNING.turnsAfterPromotion) return true;
  promotion.turns.push(turn);
  return false;
}

/** The interview's message: the questions for the metrics reached, from the notebook, the think-aloud, the promotion screens and the last recap read. */
// @spec PLAY-AI-006, PLAY-AI-026
export function interviewMessage(questions: { heading: string; questions: string[] }[], promotions: Pick<Promotion, 'title' | 'text'>[], notebook: string, thinkAloud: string[], lastRecap = ''): string {
  const asked = questions.filter((q) => promotions.length > 0 || q.heading !== 'Promotion changes the job');
  return [
    'The facilitator asks you some questions about your session. Answer each heading in your own words, as the player you are, from your notebook and what you thought as you played. Be specific and honest, including about what bored or confused you.',
    ...(promotions.length > 0 ? [`You were promoted during the session. What the game showed you then:\n${promotions.map(withHeading).join('\n\n---\n\n')}`] : []),
    `Your notebook:\n${notebook}`,
    ...(lastRecap ? [`The last weekend recap you read:\n${lastRecap}`] : []),
    `What you thought as you played, in order:\n${thinkAloud.map((t, i) => String(i + 1) + '. ' + t).join('\n')}`,
    `Questions:\n${asked.map((q) => '### ' + q.heading + '\n' + q.questions.map((x) => '- ' + x).join('\n')).join('\n\n')}`,
  ].join('\n\n');
}

/** One decision as the transcript keeps it. */
export interface Step {
  n: number;
  turn: string;
  title: string;
  screen: string;
  /** The reactions, recaps and reviews read since the last decision, as the playtester was sent them. */
  read?: string;
  reply: Reply | null;
  action: Action;
  /** The better choice, where the game's better-choice table knows the screen. */
  better?: string;
  note?: string;
}

export interface RunInfo {
  version: string;
  persona: Persona;
  seed: number;
  model: string;
  reached: string;
  requests: number;
  tokens: { input: number; output: number; cacheRead: number; cacheWrite: number };
  /** The batch the run was played in, so the batch summary can gather it. */
  batch?: string;
}

/** The decisions a report calls notable: confused or surprised, against the better choice, or with a note. */
export function notableSteps(steps: Step[]): Step[] {
  return steps.filter((s) => (s.reply && s.reply.feeling !== 'clear') || (s.better && s.action.kind === 'choose' && s.action.choiceId !== s.better) || s.note);
}

/** The report: the run, the interviews, then the notable moments. */
// @spec PLAY-AI-007
export function renderReport(info: RunInfo, interviews: { when: string; interview: Interview }[], steps: Step[]): string {
  const t = info.tokens;
  const notable = notableSteps(steps);
  const lines = [
    `# AI playtest: ${info.persona}, seed ${info.seed}`,
    '',
    `- **Version:** ${info.version}`,
    `- **Model:** ${info.model}`,
    `- **How far it got:** ${info.reached}`,
    `- **Decisions:** ${steps.length}; requests: ${info.requests}`,
    `- **Tokens:** ${t.input} in, ${t.output} out, ${t.cacheRead} read from the cache, ${t.cacheWrite} written to it`,
    '',
    '> The player was a language model, not a person. It reads every word and never tires, and it knows a good deal about management, so it is likely to overrate how clear the game is and underrate how tedious. Set its answers beside human sessions, not in place of them.',
  ];
  for (const { when, interview } of interviews) {
    lines.push('', `## Interview: ${when}`);
    for (const a of interview.answers) lines.push('', `### ${a.heading}`, '', a.answer);
  }
  lines.push('', '## Notable moments', '');
  if (!notable.length) lines.push('None: every screen read as clear, and no better choice was passed over.');
  for (const s of notable) {
    const why = [
      ...(s.reply && s.reply.feeling !== 'clear' ? [s.reply.feeling] : []),
      ...(s.better && s.action.kind === 'choose' && s.action.choiceId !== s.better ? [`chose ${s.action.choiceId}, not ${s.better}`] : []),
      ...(s.note ? [s.note] : []),
    ];
    lines.push(`- **${s.n}. ${s.turn}, ${s.title}** (${why.join('; ')}): ${s.reply?.thinkAloud ?? '(no reply)'}`);
  }
  return lines.join('\n') + '\n';
}

/** Who serves a model: Anthropic's API for Claude, Amazon Bedrock for the rest. */
export type Provider = 'anthropic' | 'bedrock';
export function modelProvider(model: string): Provider {
  return model.startsWith('claude-') ? 'anthropic' : 'bedrock';
}

/**
 * Whether a provider's credentials are in the environment where its SDK looks: for Bedrock an access key, a bearer token
 * or a named profile, for Anthropic an API key, a token or a named profile; `fileExists` says whether the provider's own
 * file is there (`~/.aws/credentials` or `~/.aws/config`, or a signed-in Anthropic profile).
 */
// @spec PLAY-AI-001
export function hasCredentials(provider: Provider, env: Record<string, string | undefined>, fileExists: boolean): boolean {
  if (fileExists) return true;
  if (provider === 'bedrock') return Boolean(env.AWS_ACCESS_KEY_ID || env.AWS_BEARER_TOKEN_BEDROCK || env.AWS_PROFILE);
  return Boolean(env.ANTHROPIC_API_KEY || env.ANTHROPIC_AUTH_TOKEN || env.ANTHROPIC_PROFILE);
}

export const NO_CREDENTIALS: Record<Provider, string> = {
  bedrock:
    'The AI playtester plays Amazon Ergo on Amazon Bedrock and found no AWS credentials. Sign in with `aws login` or `aws configure`, or export AWS_PROFILE, then run `npm run playtest:ai` again. Nothing was sent.',
  anthropic:
    'The AI playtester plays Claude here and found no Anthropic credentials. Sign in with `ant auth login`, or export ANTHROPIC_API_KEY, then run `npm run playtest:ai` again. Nothing was sent.',
};

/** When a run is interviewed: after each promotion's first turns and at the end, or at the end only. */
export type InterviewWhen = 'each' | 'end';

export interface RunOptions {
  persona: Persona;
  /** The seeds to play, each as a run of its own. */
  seeds: number[];
  until: 'promotion' | 'director' | 'end';
  maxDecisions: number;
  decisionModel: string;
  /** The interview's model: the one AI_INTERVIEW_MODEL names, or else the decisions'. */
  interviewModel: string;
  interview: InterviewWhen;
}

/** The seeds a list such as `137-140,150` names, in order, each once. */
// @spec PLAY-AI-013
export function parseSeeds(list: string): number[] {
  const seeds: number[] = [];
  for (const part of list.split(',').map((x) => x.trim())) {
    const range = /^(\d+)-(\d+)$/.exec(part);
    const [from, to] = range ? [Number(range[1]), Number(range[2])] : [Number(part), Number(part)];
    if (!part || !Number.isSafeInteger(from) || !Number.isSafeInteger(to) || to < from || to - from > 200) throw new Error(`AI_SEEDS must list whole seeds and ranges, such as 137-140,150 (not "${part}")`);
    for (let n = from; n <= to; n++) if (!seeds.includes(n)) seeds.push(n);
  }
  return seeds;
}

/** The run's options, from the environment, checked. */
// @spec PLAY-AI-008, PLAY-AI-013, PLAY-AI-014
export function runOptions(env: Record<string, string | undefined>): RunOptions {
  const persona = (env.AI_PERSONA ?? 'new-manager') as Persona;
  if (!Object.hasOwn(PERSONAS, persona)) throw new Error(`AI_PERSONA must be one of ${Object.keys(PERSONAS).join(', ')}`);
  const until = (env.AI_UNTIL ?? 'promotion') as 'promotion' | 'director' | 'end';
  if (!['promotion', 'director', 'end'].includes(until)) throw new Error('AI_UNTIL must be promotion, director or end');
  if (env.AI_SEED && env.AI_SEEDS) throw new Error('Name the seeds with AI_SEED or AI_SEEDS, not both');
  const seed = env.AI_SEED ? Number(env.AI_SEED) : 101;
  if (!Number.isInteger(seed) || seed < 0) throw new Error('AI_SEED must be a whole number');
  const seeds = env.AI_SEEDS ? parseSeeds(env.AI_SEEDS) : [seed];
  const maxDecisions = env.AI_MAX_DECISIONS ? Number(env.AI_MAX_DECISIONS) : AI_TUNING.maxDecisions[until];
  if (!Number.isInteger(maxDecisions) || maxDecisions < 1) throw new Error('AI_MAX_DECISIONS must be a whole number of at least 1');
  const model = env.AI_MODEL ?? 'ergo';
  if (!Object.hasOwn(AI_TUNING.models, model)) throw new Error(`AI_MODEL must be one of ${Object.keys(AI_TUNING.models).join(', ')}`);
  // @spec PLAY-AI-009
  // The interview follows the decisions' model unless named: a model that refuses the interview would otherwise lose it.
  const interviewModel = env.AI_INTERVIEW_MODEL ?? model;
  if (!Object.hasOwn(AI_TUNING.models, interviewModel)) throw new Error(`AI_INTERVIEW_MODEL must be one of ${Object.keys(AI_TUNING.models).join(', ')}`);
  const interview = (env.AI_INTERVIEW ?? (seeds.length > 1 ? 'end' : 'each')) as InterviewWhen;
  if (interview !== 'each' && interview !== 'end') throw new Error('AI_INTERVIEW must be each or end');
  return { persona, seeds, until, maxDecisions, decisionModel: AI_TUNING.models[model as keyof typeof AI_TUNING.models], interviewModel: AI_TUNING.models[interviewModel as keyof typeof AI_TUNING.models], interview };
}

/** How many runs a batch plays at once (AI_WORKERS), checked. */
// @spec PLAY-AI-013
export function aiWorkers(env: Record<string, string | undefined>): number {
  const n = env.AI_WORKERS ? Number(env.AI_WORKERS) : AI_TUNING.workers;
  if (!Number.isInteger(n) || n < 1 || n > 8) throw new Error('AI_WORKERS must be a whole number from 1 to 8');
  return n;
}

/** What the playtester asks the model with: one request, a structured reply, or null when refused or unparseable. */
export interface AiClient {
  ask<T>(system: string, user: string, schema: z.ZodType<T>, effort: 'medium' | 'high', model: string, maxTokens?: number): Promise<T | null>;
  /** Why the last reply that came back null could not be read, when the client knows. */
  lastFailure?: 'refused' | 'cut off' | 'not in the reply format' | 'failed before any reply';
  /** The first line of the error the last reply could not be parsed with, when there was one. */
  lastError?: string;
  /** Decision requests refused in a row, kept by `decide`. */
  refusedInARow?: number;
}

/** The error that stops a run whose decision requests the API refused `refusalsToStop` times in a row. */
// @spec PLAY-AI-021
export class RefusedThroughout extends Error {
  constructor(count: number, reason: string | undefined) {
    super(`The model refused ${count} requests in a row${reason ? ` (${reason})` : ''}`);
    this.name = 'RefusedThroughout';
  }
}

/** Why the API refused a reply, from the refusal's details when it gave them: its category and its explanation. */
// @spec PLAY-AI-020
export function refusalReason(details: { category?: string | null; explanation?: string | null } | null | undefined): string | undefined {
  const said = [details?.category, details?.explanation].filter((x): x is string => !!x);
  return said.length ? said.join(': ') : undefined;
}

/** One heading of the interview, asked on its own. */
/** Files each answer under the script's heading it begins with, where the player wrote one of its own; others stay as given. */
// @spec PLAY-AI-027
export function underScriptHeadings(interview: Interview, headings: readonly string[]): Interview {
  const plain = (s: string) => s.toLowerCase().split(/\s+[—–-]\s+|:|\(|\[/)[0]!.trim();
  return {
    answers: interview.answers.map((a) => {
      if (headings.includes(a.heading)) return a;
      const found = headings.find((h) => plain(a.heading) === h.toLowerCase() || plain(a.heading).startsWith(h.toLowerCase()));
      return found ? { ...a, heading: found } : a;
    }),
  };
}

export interface InterviewPart {
  heading: string;
  message: string;
}

/**
 * The interview: asked once, and once more with a larger reply allowance when the first reply cannot be read; when neither
 * can be, each heading on its own, so a refusal or a broken reply costs one heading's answer rather than the whole interview.
 */
// @spec PLAY-AI-011, PLAY-AI-019
export async function askInterview(client: AiClient, system: string, message: string, parts: InterviewPart[] = [], model: string = AI_TUNING.model): Promise<Interview> {
  const first = await client.ask(system, message, InterviewSchema, 'high', model);
  if (first) return first;
  // @spec PLAY-AI-011
  const reason = () => client.lastFailure && (client.lastError ? `${client.lastFailure}: ${client.lastError}` : client.lastFailure);
  const why = [reason()];
  // A larger allowance, in case the reply was cut off at the end of a long run with many thoughts to draw on.
  const again = await client.ask(system, message, InterviewSchema, 'high', model, AI_TUNING.interviewRetryTokens);
  if (again) return again;
  why.push(reason());
  // @spec PLAY-AI-019
  if (parts.length > 1) {
    const answers: Interview['answers'] = [];
    for (const part of parts) {
      const reply = await client.ask(system, part.message, InterviewSchema, 'high', model);
      if (reply?.answers.length) answers.push(...reply.answers);
      else answers.push({ heading: part.heading, answer: `This part of the interview could not be read${reason() ? ` (${reason()})` : ''}.` });
    }
    return { answers };
  }
  const reasons = why.every(Boolean) ? ` (${why.join(', then ')})` : '';
  return { answers: [{ heading: '(no answer)', answer: `The interview reply could not be read${reasons}.` }] };
}

/** How far a run got, from the title of the promotion screen it passed. */
// @spec PLAY-AI-012
export function reachedBy(title: string): string {
  const level = /promoted to (.+?)\.?$/i.exec(title)?.[1];
  return level ? `promoted to ${level}` : 'promoted';
}

/**
 * One decision: asks, checks the reply against the screen, sends an invalid reply back once with the reason, and
 * lets the moment wait (or takes its first choice, where it cannot wait) if the second reply is invalid too.
 */
// @spec PLAY-AI-003, PLAY-AI-004, PLAY-AI-009, PLAY-AI-021
export async function decide(client: AiClient, system: string, screen: Screen, notebook: string, lastRead: string, model: string = AI_TUNING.model): Promise<{ reply: Reply | null; action: Action; habits: { habit: string; value: string }[]; notebook: string; note?: string }> {
  let message = decisionMessage(screen, notebook, lastRead);
  // Why each reply was refused, kept in the note so a decision with no valid reply can be read without a rerun.
  const refused: string[] = [];
  for (let attempt = 0; attempt < 2; attempt++) {
    const reply = await client.ask(system, message, ReplySchema, 'medium', model);
    // @spec PLAY-AI-021
    client.refusedInARow = !reply && client.lastFailure === 'refused' ? (client.refusedInARow ?? 0) + 1 : 0;
    if (client.refusedInARow >= AI_TUNING.refusalsToStop) throw new RefusedThroughout(client.refusedInARow, client.lastError);
    if (!reply) {
      refused.push(`could not be read${client.lastFailure ? ` (${client.lastError ? `${client.lastFailure}: ${client.lastError}` : client.lastFailure})` : ''}`);
      message = `${decisionMessage(screen, notebook, lastRead)}\n\nYour last reply could not be read. Reply again in the required form.`;
      continue;
    }
    const checked = checkReply(screen, reply);
    if (checked.ok) return { reply, action: checked.action, habits: checked.habits, notebook: keepNotebook(reply.notebook) };
    refused.push(checked.reason);
    message = `${decisionMessage(screen, notebook, lastRead)}\n\nYour last reply could not be acted on: ${checked.reason} Reply again.`;
  }
  const fallback: Action = screen.canWait ? { kind: 'wait' } : { kind: 'choose', choiceId: screen.choices[0]!.id };
  return { reply: null, action: fallback, habits: [], notebook, note: `no valid reply after two tries: ${refused.join('; then ')}` };
}

/** One run of a batch, as its transcript keeps it. */
export interface BatchRun {
  /** The report's file name. */
  report: string;
  info: RunInfo;
  steps: Step[];
  interviews: { when: string; interview: Interview }[];
}

/** For each level a run reached, in order, its decisions and how many of them had no valid reply; a promotion's decision counts at the level it promotes to. */
// @spec PLAY-AI-023
export function unansweredByLevel(steps: Step[]): { level: string; decisions: number; unanswered: number }[] {
  const out: { level: string; decisions: number; unanswered: number }[] = [];
  let level = 'line manager';
  for (const s of steps) {
    if (s.turn === 'Promotion') level = /promoted to (.+?)\.?$/i.exec(s.title)?.[1] ?? level;
    let at = out.at(-1);
    if (at?.level !== level) out.push((at = { level, decisions: 0, unanswered: 0 }));
    at.decisions++;
    if (s.reply === null) at.unanswered++;
  }
  return out;
}

/** The batch summary: a row per seed, the batch's totals, then each interview question with every seed's answer. */
// @spec PLAY-AI-015, PLAY-AI-022, PLAY-AI-023, PLAY-AI-024
export function renderBatchSummary(batch: string, runs: BatchRun[], refused?: string): string {
  const sorted = [...runs].sort((a, b) => a.info.seed - b.info.seed);
  const tokens = (r: BatchRun) => r.info.tokens.input + r.info.tokens.cacheRead + r.info.tokens.cacheWrite;
  const lines = [
    `# AI playtest batch ${batch}`,
    '',
    `${sorted.length} seeds, ${sorted[0]?.info.model ?? ''}.`,
    '',
    '| Seed | How far it got | Decisions | No valid reply | Requests | Tokens in / out | Notable | Report |',
    '|---|---|---|---|---|---|---|---|',
    ...sorted.map((r) => `| ${r.info.seed} | ${r.info.reached.replace(/\|/g, '/')} | ${r.steps.length} | ${unansweredByLevel(r.steps).map((l) => `${l.level} ${l.unanswered}/${l.decisions}`).join(', ')} | ${r.info.requests} | ${tokens(r)} / ${r.info.tokens.output} | ${notableSteps(r.steps).length} | ${r.report} |`),
    '',
    `**Total:** ${sorted.reduce((n, r) => n + r.info.requests, 0)} requests, ${sorted.reduce((n, r) => n + tokens(r), 0)} input and ${sorted.reduce((n, r) => n + r.info.tokens.output, 0)} output tokens.`,
    // A level played mostly on fallbacks tells about a player who never answered, not the game.
    ...sorted.flatMap((r) =>
      unansweredByLevel(r.steps)
        .filter((l) => l.unanswered > l.decisions * AI_TUNING.unjudgedShare)
        .map((l) => `\n**Not judged:** seed ${r.info.seed} at ${l.level}: the model gave no valid reply to ${l.unanswered} of ${l.decisions} decisions there, so it was played on fallbacks. Read that seed's answers about ${l.level} as a player who never answered.`),
    ),
    // @spec PLAY-AI-024
    // Why a decision had no valid reply, so a screen several players fail to answer can be read without a rerun.
    ...(() => {
      const failed = sorted.flatMap((r) => r.steps.filter((s) => s.reply === null && s.note).map((s) => `- **Seed ${r.info.seed}, ${s.n}. ${s.turn.replace(/\s+/g, ' ')}, ${s.title}**: ${s.note!.replace(/\s+/g, ' ')}`));
      return failed.length ? ['', '## Decisions with no valid reply', '', ...failed] : [];
    })(),
    ...(refused ? ['', `**Stopped on refusals:** ${refused}. The batch's other runs stopped before their next decision, and runs not yet begun were not started.`] : []),
    '',
    '> The players were language models, not people: set their answers beside human sessions, not in place of them.',
  ];
  // Every question in the order first asked, with each seed's answer beneath, so an answer that recurs reads as one.
  const questions = new Map<string, string[]>();
  for (const r of sorted) {
    for (const { when, interview } of r.interviews) {
      const at = when === 'at the end of the run' ? '' : ` (${when})`;
      for (const a of interview.answers) {
        const list = questions.get(a.heading) ?? [];
        list.push(`- **Seed ${r.info.seed}**${at}: ${a.answer.replace(/\n+/g, ' ')}`);
        questions.set(a.heading, list);
      }
    }
  }
  lines.push('', '## Answers by question');
  for (const [heading, answers] of questions) lines.push('', `### ${heading}`, '', ...answers);
  return lines.join('\n') + '\n';
}
