import type { Chip, PersonShift } from './app';

/** Records a chip when a band moved, good or bad by which way is better. */
export type Mover = (key: string, who: string, was: number, now: number, upIsGood: boolean, up: string, down: string) => void;

/** A mover that adds its chips to `out`. */
export const moverInto =
  (out: Chip[]): Mover =>
  (key, who, was, now, upIsGood, up, down) => {
    if (was !== now) out.push({ key, text: `${who}: ${now > was ? up : down}`, tone: now > was === upIsGood ? 'good' : 'bad' });
  };

/** A change in a team's or group's headcount, in words. */
export function headcountWords(d: number): string {
  if (d === 1) return 'one more person';
  if (d > 1) return `${d} more people`;
  return d === -1 ? 'one person fewer' : `${-d} people fewer`;
}

/**
 * Chips for what a choice moved in a person below their bands: their stress, motivation and trust in the player,
 * gains as well as costs, so a kind choice is not seen only for what it cost. `banded` says which bands already moved.
 */
// @spec UI-WEEK-019, UI-WEEK-050, UI-WEEK-051, UI-WEEK-052
export function nudgeChips(prefix: string, who: { id: string; name: string }, banded: { stress: boolean; motivation: boolean }, moved: PersonShift, out: Chip[]) {
  const key = `${prefix}:${who.id}`;
  const stress = banded.stress ? 0 : moved(who.id, 'stress');
  if (stress > 0) out.push({ key: `${key}:heavier`, text: `${who.name}: a heavier week`, tone: 'bad' });
  if (stress < 0) out.push({ key: `${key}:lighter`, text: `${who.name}: a lighter week`, tone: 'good' });
  const motivation = banded.motivation ? 0 : moved(who.id, 'motivation');
  if (motivation !== 0) out.push({ key: `${key}:motivation-moved`, text: `${who.name}: a little ${motivation > 0 ? 'more' : 'less'} motivated`, tone: motivation > 0 ? 'good' : 'bad' });
  const trust = moved(who.id, 'trust');
  if (trust !== 0) out.push({ key: `${key}:trust`, text: `${who.name}: trusts you ${trust > 0 ? 'more' : 'less'}`, tone: trust > 0 ? 'good' : 'bad' });
}
