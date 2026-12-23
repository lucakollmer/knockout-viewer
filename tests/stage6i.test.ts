import { describe, expect, it } from 'vitest';
import { enumerateCanonicalGroupsForModulus, groupRow } from '../src/groupMath';
import { changeAt } from '../src/knockout/history';
import { displayPoint } from '../src/knockout/plot';
import { LiveRun } from '../src/knockout/run';
import { schedules, type Schedule } from '../src/knockout/schedule';

function live([r, n, a, b, c]: number[], schedule: Schedule = 'first', picks?: Record<number, string>) {
  return new LiveRun({ input: { r, n, m: 1, k: 1, a, b, c }, algorithm: 'Stage6I', schedule, picks });
}

function result(run: LiveRun) {
  const end = run.seek(Infinity);
  expect(end.frame.terminal).toBe(true);
  expect(end.frame.remaining).toBe(0);
  expect(new Set(end.ledger.map(p => p.step)).size).toBe(end.ledger.length);
  expect(end.ledger.filter(p => p.contact!.kind !== 'boundary')).toHaveLength(end.frame.split!.total);
  return end.ledger.map(p => {
    // An occurrence at an endpoint may use either neighbouring fan to check its degree.
    const name = p.contact!.kind === 'boundary' ? p.pair[0] : p.pair.join('/');
    return [name, p.contact!.kind, p.age, ...displayPoint(p, run.config.input)].join(':');
  }).sort();
}

const long = [131, 4, 74, 12, 85];
describe('Stage 6I split marks', () => {
  it('records just one contact when two half marks pay together', () => {
    const first = live([2, 2, 1, 1, 1]).seek(1).frame;
    expect(first.split!.updates.filter(u => u.paid && u.half)).toHaveLength(2);
    expect(first.fresh).toMatchObject([{ pair: ['C1', 'E1'], age: '2' }]);
  });

  it('stops at the first exhausted unit menu and carries a waiting right half into the next cut', () => {
    const run = live(long);
    const stop = run.seek('traps');
    expect(stop.step).toBe(11);
    expect(stop.frame).toMatchObject({
      choices: ['C1', 'CD'], remaining: 10, split: { total: 21, cut: { tier: 'unit' } },
    });
    expect(stop.ledger.every(p => p.age === '1' && p.ageSource === 'unit')).toBe(true);
    const E9 = stop.history.columns.find(c => c.id === 'E9')!;
    expect(changeAt(E9, 11)[1]).toBe('2');
    expect(E9.splits!.at(-1)!.split.marks).toContainEqual(expect.objectContaining({ right: 8n, J: 5n }));
    const cut = run.seek(12).frame;
    expect(cut).toMatchObject({
      title: 'Cut C1', pivotStrength: '3', fresh: [{ pair: ['C2', 'E9'], age: '3', ageSource: 'mark' }],
      choices: ['C2', 'CD'], split: { unlocked: ['C2'] },
    });
    expect(cut.split!.updates[0]).toMatchObject({
      issuer: 'E9', side: 'right', K: 8n, J: 5n, near: 1n, far: 4n, next: 4n, paid: false,
    });
    expect(run.seek(13).frame).toMatchObject({
      pivotStrength: '5/3', fresh: [{ pair: ['C3', 'E9'], age: '1', ageSource: 'mark' }],
    });
    expect(run.seek(11)).toEqual(stop);
  });

  it('replays a manual branch, including after rewinding, and ignores unavailable pivots', () => {
    const fork = live(long, 'first', { 1: 'C2', 12: 'CD' });
    const chosen = fork.seek(12);
    expect(chosen.frame.title).toBe('Cut CD');
    expect(result(fork)).toEqual(result(live(long)));
    expect(fork.seek(12)).toEqual(chosen);
  });

  it('distinguishes equal strengths and releases the waiting pivot after the first meeting', () => {
    const run = live([42, 7, 1, 17, 18]);
    const stop = run.seek('traps');
    expect(stop.frame.choices).toEqual(['D3']);
    expect(stop.frame.split!.next[0]).toMatchObject({ pivot: 'D3', strength: '2' });
    expect(stop.frame.split!.waiting.find(t => t.pivot === 'E1')).toMatchObject({ strength: '2' });
    const a = run.seek(3).frame;
    expect(a.fresh.map(p => p.age)).toEqual(['2']);
    expect(a.split!.unlocked).toEqual(['E1']);
    const b = run.seek(4).frame;
    expect(b.fresh.map(p => p.age)).toEqual(['1']);
  });

  it('can pass a silent separator to pay on the complementary arc and finish cleanup', () => {
    const run = live([18, 5, 1, 3, 10]);
    expect(run.seek('traps').frame.choices).toEqual(['EC', 'CD']);
    expect(run.seek(3).frame).toMatchObject({ fresh: [], remaining: 1, choices: ['E1'], split: { cut: { tier: 'silent' } } });
    expect(run.seek(4).frame).toMatchObject({
      split: { cut: { tier: 'opposite' } }, remaining: 0, terminal: false,
      fresh: [{ pair: ['C1', 'D1'], age: '3' }],
    });
    expect(run.seek(5).frame).toMatchObject({ terminal: true, fresh: [] });
  });

  it('counts a three-front contact once and compares all schedules', () => {
    const triple = [14, 3, 2, 3, 5];
    expect(live(triple).seek(8).frame.fresh).toMatchObject([
      { pair: ['C3', 'D3', 'E1'], age: '1', contact: { kind: 'compound' } },
    ]);
    for (const v of [long, triple, [18, 5, 1, 3, 10], [42, 7, 1, 17, 18], [6, 2, 1, 2, 2]]) {
      const expected = result(live(v));
      for (const order of schedules('Stage6I')) expect(result(live(v, order))).toEqual(expected);
    }
  });

  it('handles small canonical presentations including empty words and boundary occurrences', () => {
    let count = 0;
    for (let d = 3; d <= 8; d++) for (let r = 2; r <= 14; r++) {
      for (const item of enumerateCanonicalGroupsForModulus(d, r)) {
        const { n, m, k, a, b, c } = groupRow(item);
        if (m !== 1 || k !== 1) continue;
        const v = [r, n, a, b, c];
        expect(result(live(v, 'first'))).toEqual(result(live(v, 'last')));
        count++;
      }
    }
    expect(count).toBeGreaterThan(100);
  });

  it('leaves presentations outside the research scope to earlier algorithms', () => {
    const input = { r: 104, n: 2, m: 4, k: 1, a: 5, b: 8, c: 62 };
    const run = new LiveRun({ input, algorithm: 'Stage6I', schedule: 'first' });
    expect(() => run.seek(0)).toThrow(/multiplicities/);
  });
});
