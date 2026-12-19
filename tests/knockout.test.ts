import { describe, expect, it } from 'vitest';
import { enumerateCanonicalGroupsForModulus, groupRow } from '../src/groupMath';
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
    expect(new Set(end.ledger.map(p => p.point.join())).size).toBe(3);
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
    expect(new Set(end.ledger.map(p => p.point.join())).size).toBe(38);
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
        for (const { point, age } of end.ledger) {
          const [x, y, z] = point.map(BigInt);
          expect(x * BigInt(input.n) + y * BigInt(input.m) + z * BigInt(input.k)).toBe(BigInt(r) * BigInt(age));
        }
        count++;
      }
    }
    expect(count).toBeGreaterThan(100);
  });
});
