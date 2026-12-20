import { describe, expect, it } from 'vitest';
import { enumerateCanonicalGroupsForModulus, groupRow } from '../src/groupMath';
import { computeFamily, effectiveFamily } from '../src/asetsCore';
import { makeLegacyViewerData } from '../src/asetsLegacyAdapter';
import { changeAt, stepLabel } from '../src/knockout/history';
import { quotientDegree } from '../src/knockout/degree';
import { displayPoint } from '../src/knockout/plot';
import { LiveRun } from '../src/knockout/run';
import type { Algorithm, Schedule } from '../src/knockout/schedule';

function run([r, n, m, k, a, b, c]: number[], algorithm: Algorithm = 'BPG1', schedule: Schedule = 'first') {
  return new LiveRun({ input: { r, n, m, k, a, b, c }, algorithm, schedule });
}
const seven = [7, 1, 1, 1, 1, 2, 4];

describe('Live Knockout', () => {
  it('executes cuts on demand and rebuilds a previous state from the inputs', () => {
    const live = run(seven);
    const start = live.seek(0);
    const first = live.seek(1);
    expect(first.frame.focus).toEqual(['E2', 'EC', 'C1']);
    expect(first.frame.changes?.map(x => x.after)).toEqual(['1', '3']);
    const end = live.seek(Infinity);
    expect(end.cuts).toBe(6);
    expect(end.ledger).toHaveLength(9);
    expect(new Set(end.ledger.map(p => displayPoint(p, live.config.input).join())).size).toBe(3);
    expect(live.seek(0)).toEqual(start);
    expect(live.seek(1)).toEqual(first);
    expect(live.seek(Infinity)).toEqual(end);
  });

  it('uses the entire presentation, even for equal moduli', () => {
    const x = run([11, 1, 1, 1, 1, 2, 8]);
    const y = run([11, 1, 1, 1, 1, 3, 7]);
    expect(x.diagram()).not.toEqual(y.diagram());
    expect(x.seek(Infinity).ledger).not.toEqual(y.seek(Infinity).ledger);
  });

  it('protects the losing front across a long side and keeps both schedules independent', () => {
    const input = [345, 8, 9, 1, 234, 184, 267];
    const live = run(input, 'BPG1', 'last');
    const third = live.seek(3);
    expect(third.frame.focus[1]).toBe('D37');
    expect(third.frame.blocked?.join()).toContain('Keep E1');
    expect(run(input, 'SG1', 'last').seek(3).frame.focus[1]).toBe('E1');
    const end = live.seek(Infinity);
    expect(end.cuts).toBe(41);
    expect(new Set(end.ledger.map(p => displayPoint(p, live.config.input).join())).size).toBe(38);
  });

  it('exchanges fronts without increasing the cut counter', () => {
    const live = run([116, 11, 9, 1, 23, 78, 89], 'BPG1', 'last');
    for (const step of [18, 19]) {
      const s = live.seek(step);
      expect(s.frame.kind).toBe('exchange');
      expect(s.cuts).toBe(17);
    }
  });

  it('preserves the comparison algorithms and reproducible schedules', () => {
    expect(run(seven, 'Old').seek(Infinity).cuts).toBe(6);
    expect(run(seven, 'SPK1').seek(Infinity).cuts).toBe(9);
    const live = run(seven, 'BPG1', 'random:713');
    const end = live.seek(Infinity);
    live.seek(0);
    expect(live.seek(Infinity)).toEqual(end);
  });

  it('handles arbitrary small canonical groups, including zero and repeated residues', () => {
    let count = 0;
    for (let d = 3; d <= 6; d++) for (let r = 2; r <= 12; r++) {
      for (const tuple of enumerateCanonicalGroupsForModulus(d, r)) {
        const input = groupRow(tuple);
        const live = new LiveRun({ input, algorithm: 'BPG1', schedule: 'first' });
        const end = live.seek(Infinity);
        expect(end.frame.terminal).toBe(true);
        expect(end.step).toBeLessThanOrEqual(3 * live.fans.tokens.length);
        for (const proposal of end.ledger) {
          expect(proposal).not.toHaveProperty('point');
          const age = proposal.age;
          const [x, y, z] = displayPoint(proposal, input).map(BigInt);
          expect(x * BigInt(input.n) + y * BigInt(input.m) + z * BigInt(input.k)).toBe(BigInt(r) * BigInt(age));
        }
        count++;
      }
    }
    expect(count).toBeGreaterThan(100);
  });
});


describe('Knockout playback', () => {
  it('gets the primitive grade from exponent relations alone even for a nonsaturated pair', () => {
    const a = [-1n, 0n, 2n], b = [1n, -1n, 0n], grade = [0n, 1n, 1n];
    for (const [left, right] of [[a, b], [b, a], [a.map(x => x * 7n), b.map(x => x * -3n)]]) {
      const q = quotientDegree(left, right, grade);
      expect(q.age).toBe(3n);
      expect(q.evaluate(a)).toBe(0n);
      expect(q.evaluate(b)).toBe(0n);
      expect(q.evaluate(grade)).toBe(3n);
      for (const op of q.certificate.operations) expect(op.u * op.y - op.x * op.v).toBe(1n);
    }
    expect(() => quotientDegree(a, a, grade)).toThrow('Dependent');
  });

  it('emits certified ages without point coordinates in every calculation mode', () => {
    for (const algorithm of ['Stage5', 'BPG1', 'SG1', 'SPK1', 'Old'] as const) {
      const result = run(seven, algorithm).seek(Infinity);
      expect(result.ledger.length).toBeGreaterThan(0);
      for (const pair of result.ledger) {
        expect(pair).not.toHaveProperty('point');
        const [left, right, grade] = pair.degree.reduced;
        expect([left[2], right[2]]).toEqual([0n, 0n]);
        expect(String(grade[2] < 0n ? -grade[2] : grade[2])).toBe(pair.age);
      }
    }
  });

  it('numbers the initial pairs together and preserves multi-digit move numbers', () => {
    expect([0, 1, 2, 10].map(stepLabel)).toEqual(['Step 1', 'Step 2.1', 'Step 2.2', 'Step 2.10']);
  });

  it('reconstructs every strength, including gaps and re-entry, after jumping to End', () => {
    for (const algorithm of ['Stage5', 'BPG1', 'SG1', 'SPK1', 'Old'] as const) {
      const input = algorithm === 'BPG1' ? [116, 11, 9, 1, 23, 78, 89] : seven;
      const live = run(input, algorithm, 'last');
      const start = live.seek(0);
      const { history } = live.seek(Infinity);
      const ids = start.frame.strengths.map(([id]) => id);
      expect(history.columns.map(c => c.id)).toEqual(ids);
      expect(start.history.actions).toHaveLength(1);
      expect(live.seek(0)).toEqual(start);
      for (const [step, action] of history.actions.entries()) {
        const { frame, history: partial } = live.seek(step);
        expect(action).toBe(frame.title);
        expect(partial.actions).toHaveLength(step + 1);
        const current = new Map(frame.strengths);
        expect(history.columns.map(c => changeAt(c, step)[1])).toEqual(ids.map(id => current.get(id) ?? null));
      }
      if (algorithm === 'BPG1') expect(history.actions[18]).toMatch(/^Exchange /);
    }
  });

  it('distinguishes the compared powers from the pair uncovered by a cut', () => {
    const live = run([10, 3, 1, 1, 2, 1, 3]);
    const powers = new Map(live.diagram().map(line => [line.id, line.powers]));
    const move = live.seek(1).frame;
    expect(move.comparison?.pair).toEqual(['E1', 'C1']);
    expect(powers.get('E1')).toEqual(['1', '2', '0']);
    expect(powers.get('C1')).toEqual(['0', '3', '1']);
    expect(move.fresh[0].pair).toEqual(['C2', 'E1']);
    expect(powers.get('C2')).toEqual(['0', '2', '4']);
    expect(displayPoint(move.fresh[0], live.config.input)).toEqual(['8', '4', '2']);
  });

  it('separates pair discovery from actual contractions on the order-39 example', () => {
    const input = [39, 3, 1, 1, 1, 4, 32];
    for (const order of ['first', 'last'] as const) {
      const current = run(input, 'BPG1', order), reference = run(input, 'Old', order);
      const points = (live: LiveRun) => new Set(live.seek(Infinity).ledger.map(p =>
        displayPoint(p, live.config.input).join() + '@' + p.age));
      const bpg = current.seek(Infinity), old = reference.seek(Infinity);
      expect(bpg.cuts).toBe(10);
      expect(bpg.history).toEqual(old.history);
      expect(bpg.ledger).toHaveLength(11);
      expect(old.ledger).toHaveLength(10);
      expect(points(current)).toEqual(points(reference));
      expect(points(current).size).toBe(7);
    }
  });

  it('isolates the BPG1 schedule discrepancy on 1/5(1^4,2,4) using the independent A-set construction', () => {
    const input = [5, 4, 1, 1, 1, 2, 4];
    const first = run(input), last = run(input, 'BPG1', 'last');
    const initial = first.seek(0).ledger;
    expect(initial).toEqual(last.seek(0).ledger);
    expect(initial.map(p => displayPoint(p, first.config.input).join())).toEqual(['3,1,2', '4,3,1', '1,2,4']);
    const cut = last.seek(1).frame;
    expect(cut.focus).toEqual(['D4', 'DE', 'E1']);
    expect(cut.comparison).toEqual({ pair: ['D4', 'E1'], upper: null });
    expect(cut.fresh).toMatchObject([{ pair: ['D3', 'E1'], age: '3' }]);
    expect(cut.fresh[0]).not.toHaveProperty('point');
    expect(cut.fresh[0].degree.reduced[2][2]).toBe(3n);
    expect(displayPoint(cut.fresh[0], last.config.input)).toEqual(['2', '4', '3']);
    const powers = new Map(last.diagram().map(line => [line.id, line.powers]));
    expect(powers.get('D4')).toEqual(['4', '0', '1']);
    expect(powers.get('D3')).toEqual(['3', '0', '2']);
    expect(powers.get('E1')).toEqual(['2', '1', '0']);

    const group = groupRow([6, 5, 4, 1, 1, 1, 2, 4]);
    const { records } = computeFamily(5, [1, 2, 4]);
    const data = makeLegacyViewerData(group, records, effectiveFamily(5, [1, 2, 4]).certificate);
    const interior = data.result.points.filter(p => p.every(x => x > 0)).map(p => p.join()).sort();
    const points = (live: LiveRun) => [...new Set(live.seek(Infinity).ledger.map(p => displayPoint(p, live.config.input).join()))].sort();
    expect(interior).toHaveLength(5);
    expect(points(last)).toEqual(interior);
    expect(points(first)).toEqual(interior.filter(key => key !== '2,4,3'));
    for (const p of initial) {
      expect(interior).toContain(displayPoint(p, group).join());
      expect(first.seek(Infinity).ledger).toContainEqual(p);
      expect(last.seek(Infinity).ledger).toContainEqual(p);
    }
  });
});
