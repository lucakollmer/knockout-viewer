import { describe, expect, it } from 'vitest';
import { enumerateCanonicalGroupsForModulus, groupRow } from '../src/groupMath';
import { changeAt } from '../src/knockout/history';
import { plotState } from '../src/knockout/plot';
import { LiveRun } from '../src/knockout/run';
import { schedules, type Schedule } from '../src/knockout/schedule';

const long = [131,4,74,12,85];
function run([r,n,a,b,c]: number[], picks?: Record<number,string>, schedule: Schedule = 'first') {
  return new LiveRun({ input: { r,n,a,b,c,m:1,k:1 }, algorithm: 'Stage6L', schedule, picks });
}
function result(live: LiveRun) {
  const s = plotState(live.seek(Infinity),live.config.input);
  expect(s.frame.terminal).toBe(true);
  expect(s.cuts).toBe(s.ledger.length);
  expect(s.cuts).toBe(s.step);
  expect(s.frame.frozen!.probes.every(p => !p.open)).toBe(true);
  return [...s.ledger,...s.observed].map(p => [p.ageSource,p.pair.join('/'),p.age,...p.point].join(':')).sort();
}

describe('Frozen Step Two', () => {
  it('preserves the TRAPS stop and pays an interval of three in one step', () => {
    const r = run(long);
    const stop = r.seek('traps');
    expect(stop.step).toBe(11);
    expect(stop.frame.choices).toEqual(['E9-C2','C5-D1']);
    const after = r.seek(12);
    expect(after.frame.fresh).toMatchObject([{ pair: ['C2','E9'], age: '3' }]);
    const end = r.seek(Infinity);
    expect(end.step).toBe(21);
    expect(end.frame.frozen!.cut).toMatchObject({ inside: ['C5','D7','D8'], age: 1n });
    expect(end.frame.frozen!.cards.find(c => c.id === 'C4')).toMatchObject({
      t: 22n, b: 3n, win: { f: 11n, g: 3n, cross: 7n, width: 3n }, targets: [{ word: 1, value: 9n }],
    });
    expect(end.frame.strengths.map(([name]) => name)).toEqual(['E9','C3','C4','D9','D10']);
    const col = end.history.columns.find(c => c.id === 'C5')!;
    expect(changeAt(col,20)[1]).toBe('live');
    expect(changeAt(col,21)[1]).toBeNull();
    expect(r.seek(11).frame).toEqual(stop.frame);
    expect(run(long,{12:'C5-D1'}).seek(12).frame.frozen!.cut!.inside).toEqual(['CD']);
    expect(result(run(long,{12:'C5-D1'}))).toEqual(result(run(long)));
  });

  it('keeps the two directions as separate choices and stops with four survivors either way', () => {
    const v = [18,5,1,3,10];
    const r = run(v);
    expect(r.seek('traps').frame.choices).toEqual(['C1-D1','D1-C1']);
    for (const key of ['C1-D1','D1-C1']) {
      const end = run(v,{3:key}).seek(Infinity);
      expect(end.frame.frozen!.cut!.inside).toEqual(key === 'C1-D1' ? ['C2','CD'] : ['E1','EC']);
      expect(end.frame.strengths).toHaveLength(4);
      expect(end.step).toBe(3);
      expect(end.frame.fresh).toMatchObject([{ pair: ['C1','D1'], age: '3', ageSource: 'mark' }]);
    }
  });

  it('reports only original endpoints and keeps them separate from the cut ledger', () => {
    const r = run([24,2,8,1,7]);
    expect(r.seek(3).frame.frozen!.extra).toHaveLength(0);
    const end = plotState(r.seek('traps'), r.config.input);
    expect(end.step).toBe(4);
    expect(end.frame.terminal).toBe(true);
    expect(end.frame.fresh).toHaveLength(1);
    expect(end.ledger.filter(p => p.contact!.kind === 'boundary').map(p => p.pair[0])).toEqual(['C1','C3']);
    expect(end.observed).toMatchObject([{ pair: ['C2'], age: '1', ageSource: 'edge', step: 4 }]);
    expect(end.frame.frozen!.cards.filter(c => c.edge).map(c => c.id)).toEqual(['C1','C2','C3']);
    expect(r.seek(0).frame.frozen!.extra).toHaveLength(0);
  });

  it('preserves a repeated boundary occurrence without adding another endpoint', () => {
    const r = run([6,2,1,1,3]);
    const end = plotState(r.seek(Infinity),r.config.input);
    expect(end.observed).toHaveLength(0);
    const hits = end.ledger.filter(p => p.contact!.kind === 'boundary');
    expect(hits.map(p => p.pair)).toEqual([['E1'],['E1']]);
    expect(hits[1].seenAt).toBe(hits[0].step);
  });

  it('sees a non-junior edge at a zero-unit stop and retains it after the separator goes', () => {
    const r = run([12,8,1,7,9]);
    const start = r.seek('traps');
    expect(start.step).toBe(0);
    expect(start.frame.frozen!.cards.find(c => c.id === 'E2')).toMatchObject({
      t: 2n, b: 2n, W: 4n, edge: { side: 'CD', H: 6n, index: 2n, age: 3n },
    });
    expect(start.ledger).toHaveLength(0);
    expect(r.seek(Infinity).frame.frozen!.extra).toMatchObject([{ pair: ['E2'], age: '3' }]);
  });

  it('includes the third ray once for a compound and agrees on different schedules', () => {
    const v = [14,3,2,3,5];
    expect(run(v).seek(8).frame.fresh).toMatchObject([
      { age: '1', pair: ['C3','D3','E1'], contact: { kind: 'compound' } },
    ]);
    for (const input of [v,long,[18,5,1,3,10],[24,2,8,1,7],[12,8,1,7,9],[42,7,1,17,18]]) {
      const expected = result(run(input));
      for (const schedule of schedules('Stage6L')) expect(result(run(input,{},schedule))).toEqual(expected);
    }
  });

  it('checks small canonical groups with mixed multiplicities and empty words', () => {
    let count = 0;
    for (let d = 3; d <= 8; d++) for (let r = 2; r <= 14; r++)
      for (const item of enumerateCanonicalGroupsForModulus(d,r)) {
        const input = groupRow(item);
        const play = (schedule: Schedule) => new LiveRun({ input, schedule, algorithm: 'Stage6L' });
        expect(result(play('last'))).toEqual(result(play('first')));
        count++;
      }
    expect(count).toBeGreaterThan(100);
  });
});
