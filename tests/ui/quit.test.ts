import { describe, expect, it } from 'vitest';
import { headsLostLine, heldBy, lossesAheadLine, quitLine, slipLine, watchAhead } from '../../src/ui/text';
import { attritionDriver, percentDone } from '../../src/sim';

describe('who left', () => {
  // @spec UI-QUIT-001
  it('says what led to a quit, clause by clause, and the last thing between you', () => {
    const q = { personId: 'e1', name: 'Lena Varga', lowMotivationWeeks: 6, highStressWeeks: 3, lowTrust: true, lastMemory: 'Agreed to give managing another year' };
    expect(quitLine(q)).toBe('Lena Varga quit, after 6 weeks of low motivation and 3 of high stress, trusting you little. The last thing between you: Agreed to give managing another year.');
    expect(quitLine({ ...q, highStressWeeks: 0, lowTrust: false, lastMemory: undefined })).toBe('Lena Varga quit, after 6 weeks of low motivation.');
    expect(quitLine({ ...q, lowMotivationWeeks: 0, highStressWeeks: 1, lowTrust: false })).toBe('Lena Varga quit, after 1 week of high stress. The last thing between you: Agreed to give managing another year.');
    expect(quitLine({ ...q, lowMotivationWeeks: 0, highStressWeeks: 0 })).toBe('Lena Varga quit, trusting you little. The last thing between you: Agreed to give managing another year.');
    expect(quitLine({ ...q, lowMotivationWeeks: 0, highStressWeeks: 0, lowTrust: false, lastMemory: undefined })).toBe('Lena Varga quit, for reasons of their own.');
  });

  // @spec UI-QUIT-006
  it('says how many engineers a unit lost, how many you would have kept, and what drove it', () => {
    expect(headsLostLine({ name: 'Checkout', count: 3, regretted: 2, cause: 'motivation' })).toBe("Checkout lost 3 engineers, 2 of them ones you'd have kept. Mostly it was motivation, not workload.");
    // with the names of those the player may know
    expect(headsLostLine({ name: 'Checkout', count: 3, regretted: 0, cause: 'stress', named: ['Ada Brennan'] })).toBe('Checkout lost 3 engineers, Ada Brennan among them. Mostly it was the strain.');
    expect(headsLostLine({ name: 'Checkout', count: 1, regretted: 1, cause: 'stress', named: ['Ada Brennan'] })).toBe("Checkout lost 1 engineer: Ada Brennan, one you'd have kept. Mostly it was the strain.");
    expect(headsLostLine({ name: 'Search', count: 1, regretted: 0, cause: 'stress' })).toBe('Search lost 1 engineer. Mostly it was the strain.');
    expect(headsLostLine({ name: 'Platform', count: 1, regretted: 1, cause: 'stress' })).toBe("Platform lost 1 engineer, one you'd have kept. Mostly it was the strain.");
    // and what moved that driver, when the level names it
    expect(headsLostLine({ name: 'Checkout', count: 2, regretted: 1, cause: 'motivation', because: ['what you agreed with peers', 'the all-hands'] })).toBe("Checkout lost 2 engineers, 1 of them one you'd have kept. Mostly it was motivation, not workload. Most of it came from what you agreed with peers and the all-hands.");
    expect(headsLostLine({ name: 'Search', count: 1, regretted: 0, cause: 'stress', because: [] })).toBe('Search lost 1 engineer. Mostly it was the strain.');
  });

  // @spec UI-QUIT-008
  it('names the unit to watch: the one expected to lose the most, what drives it and the lever for that', () => {
    const levers = { motivation: 'M lever.', stress: 'S lever.' };
    expect(watchAhead([], levers)).toBeUndefined();
    const ahead = [
      { id: 'a', name: 'Search', count: 2, cause: 'stress' as const },
      { id: 'b', name: 'Ledger', count: 4, cause: 'motivation' as const },
      { id: 'c', name: 'Mobile', count: 4, cause: 'stress' as const },
    ];
    expect(watchAhead(ahead, levers)).toEqual({ id: 'b', text: 'Ledger is the one to watch: about 4 may go next quarter, mostly from low motivation. M lever.' });
    expect(watchAhead([ahead[0]!], levers)!.text).toBe('Search is the one to watch: about 2 may go next quarter, mostly from strain. S lever.');
    expect(watchAhead([{ id: 'd', name: 'Edge', count: 1 }], levers)!.text).toBe('Edge is the one to watch: about 1 may go next quarter. M lever.');
  });

  // @spec UI-QUIT-007
  it('says, of motivation nothing but its leader pushed down, that it sits where the leader holds it, and how to grow them once a recap', () => {
    const held = heldBy('director');
    const lever = ' Growing them, with the Set direction and step back habit once they are capable, or a stronger director, lifts it.';
    const by = 'how Ilya Castellano runs it';
    // a cause list that holds more than the leader stays a list
    expect(headsLostLine({ name: 'Search', count: 1, regretted: 0, cause: 'motivation', because: ['the cut'], held })).toBe('Search lost 1 engineer. Mostly it was motivation, not workload. Most of it came from the cut.');
    expect(headsLostLine({ name: 'Search', count: 1, regretted: 0, cause: 'motivation', because: ['the cut', by], leader: by, leaderName: 'Ilya Castellano', held })).toBe(`Search lost 1 engineer. Mostly it was motivation, not workload. Most of it came from the cut and ${by}.`);
    expect(headsLostLine({ name: 'Search', count: 1, regretted: 0, cause: 'stress', held })).toBe('Search lost 1 engineer. Mostly it was the strain.');
    // only the leader's running: in place of the cause, where they hold it, and the lever the first time
    expect(headsLostLine({ name: 'Search', count: 1, regretted: 0, cause: 'motivation', because: [by], leader: by, leaderName: 'Ilya Castellano', held })).toBe(`Search lost 1 engineer. Mostly it was motivation, not workload. Nothing else lately pushed it down: it sits where Ilya Castellano holds it.${lever}`);
    // no cause at all, and later in the same recap: where it sits, without the lever
    expect(lossesAheadLine({ name: 'Ledger', count: 2, cause: 'motivation', leaderName: 'Lena Varga', held })).toBe('Ledger: people are talking about leaving. At this rate, about 2 go next quarter. Mostly it’s motivation, not workload. Nothing lately pushed it down: it sits where Lena Varga holds it.');
    // a unit with no leader
    expect(headsLostLine({ name: 'Edge', count: 1, regretted: 0, cause: 'motivation', held: heldBy('director') })).toBe(`Edge lost 1 engineer. Mostly it was motivation, not workload. Nothing lately pushed it down: it sits where its director holds it.${lever}`);
    expect(lossesAheadLine({ name: 'Ledger', count: 2, cause: 'motivation', held: heldBy('senior manager') })).toMatch(/Growing them, by coaching them through trouble or pairing them with a capable peer, or a stronger senior manager, lifts it\.$/);
    expect(lossesAheadLine({ name: 'Ledger', count: 2, cause: 'motivation', held: heldBy('manager') })).toMatch(/Growing them, by coaching rather than stepping in, or a stronger manager, lifts it\.$/);
  });
});

describe('progress and what drives losses', () => {
  // @spec UI-WEEK-021
  it('gives progress as the whole percentage of scope done, rounded down, so only finished work reads 100', () => {
    expect(percentDone({ progress: 0, scope: 858 })).toBe(0);
    expect(percentDone({ progress: 857, scope: 858 })).toBe(99);
    expect(percentDone({ progress: 858, scope: 858 })).toBe(100);
    expect(percentDone({ progress: 900, scope: 858 })).toBe(100);
    expect(percentDone({ progress: 5, scope: 0 })).toBe(0);
  });

  // @spec DIR-RECAP-004
  it('names low motivation or high stress, by the weights attrition risk gives them', () => {
    expect(attritionDriver(30, 20)).toBe('motivation');
    expect(attritionDriver(90, 80)).toBe('stress');
    // a tie goes to motivation, as losses ahead name it
    expect(attritionDriver(60, 80)).toBe('motivation');
  });
});

describe('what slipped', () => {
  // @spec UI-DIR-026, UI-VP-021
  it('says a late project, its unit, and what slowed it most, or that no one thing did', () => {
    expect(slipLine({ name: 'Ledger', unit: 'Developer tools', overdue: false, because: ['people lent to a peer', 'setbacks', '2 people leaving'] })).toBe("Ledger (Developer tools) is behind. Slowed most by people lent to a peer, setbacks and 2 people leaving. Setbacks come with a project's own risk and tech debt; people to spare make the lost ground back sooner.");
    expect(slipLine({ name: 'Ledger', unit: 'Developer tools', overdue: true, because: ['setbacks'] })).toBe("Ledger (Developer tools) is overdue. Slowed most by setbacks. Setbacks come with a project's own risk and tech debt; people to spare make the lost ground back sooner.");
    expect(slipLine({ name: 'Ledger', unit: 'Developer tools', overdue: false, because: ['people lent to a peer'] })).toBe('Ledger (Developer tools) is behind. Slowed most by people lent to a peer.');
    expect(slipLine({ name: 'Ledger', unit: 'Developer tools', overdue: false, because: [] })).toBe("Ledger (Developer tools) is behind: no one thing slowed it; its people's pace is short of what its deadline asks.");
    expect(slipLine({ name: 'Ledger', unit: 'Developer tools', overdue: false, lateBy: 51, because: [] })).toBe("Ledger (Developer tools) is behind, on pace to land 51 weeks past its date: no one thing slowed it; its people's pace is short of what its deadline asks.");
    expect(slipLine({ name: 'Ledger', unit: 'Developer tools', overdue: true, lateBy: 30, because: ['setbacks'] })).toBe('Ledger (Developer tools) is overdue, on pace to land 30 weeks past its date. Slowed most by setbacks. Setbacks come with a project\'s own risk and tech debt; people to spare make the lost ground back sooner.');
  });
});
