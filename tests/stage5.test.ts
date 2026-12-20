import { describe, expect, it } from 'vitest';
import { enumerateCanonicalGroupsForModulus, groupRow } from '../src/groupMath';
import { carriedBy, changeAt } from '../src/knockout/history';
import { displayPoint, plotState } from '../src/knockout/plot';
import { LiveRun } from '../src/knockout/run';
import { schedules, type Schedule } from '../src/knockout/schedule';
import { firstHit, records, Visibility } from '../src/knockout/visibility';

const orders = schedules('Stage5');
function live([r, n, m, k, a, b, c]: number[], schedule: Schedule = 'first') {
  return new LiveRun({ input: { r, n, m, k, a, b, c }, schedule, algorithm: 'Stage5' });
}
function output(run: LiveRun) {
  const end = run.seek(Infinity);
  expect(end.frame.terminal).toBe(true);
  expect(end.frame.remaining).toBe(0);
  const contacts = end.ledger.map(p => {
    const name = p.contact!.kind === 'boundary' ? 'edge' : p.pair.join('/');
    return name + '@' + displayPoint(p, run.config.input).join() + '#' + p.age;
  }).sort();
  return { cuts: end.cuts, contacts };
}

describe('Stage 5 live computation', () => {
  it('distinguishes a cut, its checks and genuinely new points at order five', () => {
    const run = live([5, 4, 1, 1, 1, 2, 4]);
    const at = (step: number) => plotState(run.seek(step), run.config.input).frame;
    expect(at(3)).toMatchObject({
      title: 'Cut C1', fresh: [],
      checks: [
        { pair: ['C1', 'D4'], kind: 'redundant', third: 'E1', possibilities: '2' },
        { pair: ['C1', 'D3'], kind: 'rejected', witness: { cost: '7/6' } },
      ],
    });
    const fourth = at(4);
    expect(fourth.title).toBe('Cut E1');
    expect(fourth.checks).toMatchObject([
      { pair: ['D4', 'E1'], nextEnd: ['D3', 'E1'], edge: 'DE / C2' },
      { pair: ['D3', 'E1'], nextEnd: ['D2', 'E1'], edge: 'DE / C2' },
    ]);
    expect(fourth.fresh.map(p => [p.point.join(), p.seenAt])).toEqual([['1,2,4', 2], ['2,4,3', undefined]]);
    expect(at(5).fresh.map(p => [p.point.join(), p.seenAt])).toEqual([['4,3,1', undefined], ['3,6,2', undefined]]);
    expect(at(6).fresh.map(p => p.seenAt)).toEqual([5, 5]);
    expect(at(4)).toEqual(fourth);
  });

  it('keeps the original powers in a retired column until each interval closes', () => {
    const run = live([5, 4, 1, 1, 1, 2, 4]);
    const halfway = run.seek(4);
    const { history, powerHistory } = run.seek(Infinity);
    const e = history.columns.findIndex(c => c.id === 'E1');
    const id = (i: number) => history.columns[i].id;
    const powers = run.diagram().find(l => l.id === 'E1')!.powers;
    const trace = (step: number) => carriedBy(powerHistory![step], e).map(({ variable, opposite, edge }) =>
      ['CDE'[variable] + powers[variable], opposite.map(id).join('-'), edge.map(id).join('/')]);
    expect(changeAt(history.columns[e], 3)[1]).toBe('1');
    expect(changeAt(history.columns[e], 4)).toEqual([4, null]);
    expect(trace(3)).toEqual([['C2', 'D2-D4', 'DE/E1'], ['D1', 'C2-C2', 'E1/C2']]);
    expect(trace(4)).toEqual([['C2', 'D2-D2', 'DE/C2'], ['D1', 'C2-C2', 'DE/C2']]);
    expect(trace(5)).toEqual([['D1', 'C2-C2', 'DE/C2']]);
    expect(trace(6)).toEqual([]);
    expect(halfway.powerHistory).toHaveLength(5);
    expect(run.seek(4)).toEqual(halfway);
    expect(new LiveRun({ ...run.config, algorithm: 'BPG1' }).seek(2).powerHistory).toBeUndefined();
  });

  it('tracks only live carrier edges and accounts for the complete interval bound', () => {
    for (const input of [[14, 3, 1, 1, 2, 3, 5], [6, 2, 1, 1, 1, 1, 3], [10, 1, 2, 3, 1, 2, 5]]) {
      for (const order of orders) {
        const run = live(input, order);
        for (let step = 0; ; step++) {
          const { frame, powerHistory, history } = run.seek(step);
          const { open, checks } = powerHistory![step];
          expect(checks.map(c => c.pair)).toEqual((frame.checks ?? []).map(c => c.pair));
          expect(open.length).toBeLessThanOrEqual(3);
          let bound = 0;
          for (const { sides, edge, variable } of open) {
            const [left, right] = edge.map(i => history.columns[i].id);
            const cycle = frame.strengths.map(([id]) => id);
            expect(cycle).toContain(left);
            expect(cycle[(cycle.indexOf(left) + 1) % cycle.length]).toBe(right);
            for (const [lo, hi] of sides) {
              bound += hi - lo + 1;
              for (let i = lo; i <= hi; i++) {
                expect(run.fans.tokens[i].row[variable]).toBeTruthy();
              }
            }
            bound--;
          }
          expect(bound).toBe(frame.remaining);
          if (frame.terminal) break;
        }
      }
    }
  });

  it('recovers the order-five missing point under every viewer schedule', () => {
    const input = [5, 4, 1, 1, 1, 2, 4];
    const expected = output(live(input));
    expect(expected.cuts).toBe(8);
    expect(expected.contacts).toHaveLength(8);
    expect(expected.contacts).toContain('D3/E1@2,4,3#3');
    expect(new Set(expected.contacts.map(s => s.split('@')[1])).size).toBe(5);
    for (const order of orders) {
      const run = live(input, order);
      expect(run.seek(0).ledger).toEqual([]);
      expect(output(run)).toEqual(expected);
      const end = run.seek(Infinity);
      run.seek(1);
      expect(run.seek(Infinity)).toEqual(end);
    }
  });

  it('reproduces restricted moves, strengths and occurrences including two equal boundary points', () => {
    for (const [r, n, a, b, c] of [[6, 2, 1, 1, 3], [7, 1, 1, 2, 4], [39, 3, 1, 4, 32]]) {
      for (const order of ['first', 'last'] as const) {
        const run = live([r, n, 1, 1, a, b, c], order);
        const old = new LiveRun({ ...run.config, algorithm: 'Old' });
        const end = run.seek(Infinity), ref = old.seek(Infinity);
        expect(end.history).toEqual(ref.history);
        expect(end.ledger).toHaveLength(ref.cuts);
        if (r === 6) expect(end.ledger.filter(p => p.contact?.kind === 'boundary')
          .map(p => displayPoint(p, run.config.input))).toEqual([['2','2','0'], ['2','2','0']]);
        for (let i = 0; i < ref.cuts; i++) {
          const before = run.seek(i).frame;
          const now = run.seek(i + 1).frame, then = old.seek(i + 1).frame;
          expect(before.choices).toEqual(then.choices);
          expect(now.phase).toBe('unit');
          expect(now.strengths.every(([, v]) => /^\d+$/.test(v))).toBe(true);
          expect(now.changes).toEqual(then.changes);
          expect(now.fresh[0].pair.slice().sort()).toEqual(then.fresh[0].pair.slice().sort());
          expect(now.fresh[0].age).toBe(then.fresh[0].age);
        }
      }
    }
  });

  it('distinguishes a silent cut and an exhausted interval from the numerical stop', () => {
    const run = live([8, 2, 2, 2, 1, 4, 3]);
    expect(run.seek(1).frame.checks?.[0].kind).toBe('rejected');
    expect(run.seek(1).ledger).toHaveLength(0);
    expect(run.seek(3).frame).toMatchObject({ remaining: 0, terminal: false });
    expect(output(run)).toMatchObject({ cuts: 4 });
    expect(run.seek(4).ledger).toHaveLength(2);
  });

  it('reports the full-strength restoration separately from the unit debits', () => {
    const state = live([10, 1, 2, 3, 1, 2, 5]).seek(1);
    expect(state.frame).toMatchObject({ phase: 'unit', nextPhase: 'full',
      restored: [{ name: 'CD', before: '7', after: '2' }] });
    expect(new Map(state.frame.strengths).get('CD')).toBe('2');
    expect(state.frame.changes?.find(x => x.name === 'CD')?.after).toBe('7');
  });

  it('uses the repeated minimum and records the compound only after all sides arrive', () => {
    const input = [14, 3, 1, 1, 2, 3, 5];
    const run = live(input);
    // Step 2.5 tests E2 first in cyclic order. The opposite orientation
    // needs the second occurrence of the minimum, giving the same monomial.
    const [d, e] = [run.fans.fans[1][1], run.fans.fans[2][2]];
    expect(new Visibility(run.fans).cheaper(d, e)).toMatchObject({
      x: 2, y: 1, z: 0, i: 3n, j: 1n, h: 2n, cost: '5/6',
    });
    expect(run.seek(5).frame.checks?.[0]).toMatchObject({
      kind: 'rejected', pair: ['D1', 'E2'], witness: { x: 1, y: 2, z: 0, i: 1n, j: 3n, h: 2n, cost: '5/6' },
    });
    const target = output(run);
    expect(target.cuts).toBe(11);
    expect(target.contacts).toHaveLength(10);
    for (const order of orders) {
      const other = live(input, order);
      expect(output(other)).toEqual(target);
      const triples = other.seek(Infinity).ledger.filter(p => p.contact?.kind === 'compound');
      expect(triples).toHaveLength(1);
      const [triple] = triples;
      expect(triple.pair).toEqual(['C3', 'D3', 'E1']);
      expect(triple.contact!.sectors.map(x => x.possibilities).sort()).toEqual(['2','3','5']);
      if (order === 'first') expect(triple.step).toBe(7);
      if (order === 'last') expect(triple.step).toBe(10);
      expect(triple.age).toBe('1');
      expect(triple).not.toHaveProperty('point');
    }
  });

  it('keeps both order-104 contacts even though neither is a full corner', () => {
    const run = live([104, 2, 4, 1, 5, 8, 62]);
    const end = run.seek(Infinity);
    expect(end.cuts).toBe(9);
    expect(end.ledger).toHaveLength(8);
    const hits = end.ledger.filter(p => displayPoint(p, run.config.input).join() === '2,24,4');
    expect(hits.map(p => p.pair.join('/'))).toEqual(['C2/D2', 'D2/E2']);
    for (const p of hits) {
      const sectors = p.contact!.sectors;
      expect(sectors[0]).toMatchObject({ index: '2', possibilities: '1' });
      expect(sectors.find(s => s.pair.join('/') === 'C2/E2')).toMatchObject({ index: '12', possibilities: '6' });
    }
  });

  it('handles empty words, zero characters and repeated characters in small canonical groups', () => {
    let count = 0;
    for (let d = 3; d <= 6; d++) for (let r = 2; r <= 12; r++) {
      for (const group of enumerateCanonicalGroupsForModulus(d, r)) {
        const { n, m, k, a, b, c } = groupRow(group);
        const input = [r, n, m, k, a, b, c];
        expect(output(live(input, 'first'))).toEqual(output(live(input, 'last')));
        count++;
      }
    }
    expect(count).toBeGreaterThan(100);
  });
});

describe('Shared power blocks', () => {
  it('keeps every weak minimum, including repeated positive residues', () => {
    for (let b = 1n; b <= 36n; b++) for (let q = 0n; q < b; q++) {
      const actual = [], expected = [];
      for (const { t, s, step, drop, n } of records(b, q)) {
        for (let j = 0n; j < n; j++) actual.push([t + step*j, s - drop*j]);
      }
      let low = b;
      for (let i = 1n; i < b; i++) {
        const x = (i*q % b) || b;
        if (x <= low) { low = x; expected.push([i,x]); }
      }
      expect(actual).toEqual(expected);
    }
  });

  it('finds the first crossing of a signed floor expression by comparison with direct evaluation', () => {
    for (let e = -3; e <= 3; e++) for (let p = -4; p <= 4; p++) {
      for (let u = -6; u <= 6; u++) for (let v = -3; v <= 3; v++) {
        const xs = Array.from({ length: 19 }, (_, j) => j);
        const i = xs.find(x => -7 + e*x + p*Math.floor((u*x + v)/5) >= 0);
        expect(firstHit(19n, -7n, BigInt(e), BigInt(p), BigInt(u), BigInt(v), 5n))
          .toEqual(i === undefined ? null : BigInt(i));
      }
    }
  });
});
