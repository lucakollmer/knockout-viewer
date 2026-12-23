import { appendStrengths, type PowerRow, type StrengthHistory } from './history';
import { abs } from './exact';
import { Fans, type Input } from './fans';
import { guard, type Frame, type Proposal } from './guard';
import { Old, SPK1, referenceAvailable } from './compare';
import type { Algorithm, Schedule } from './schedule';
import { frozen } from './frozen';
import { stage6i } from './stage6i';
import { stage5 } from './stage5';

export type Configuration = { input: Input; algorithm: Algorithm; schedule: Schedule; picks?: Record<number, string> };
export type Command = { type: 'start'; config: Configuration; step?: number } | { type: 'seek'; step: number | 'traps' };
export type Line = { id: string; vertex: number; direction: string[]; powers: string[] };
export type State = {
  step: number;
  cuts: number;
  frame: Frame;
  history: StrengthHistory;
  powerHistory?: PowerRow[];
  ledger: (Proposal & { step: number })[];
};
export type Reply = { type: 'error'; error: string }
  | { type: 'diagram'; lines: Line[]; reference: boolean }
  | { type: 'state'; state: State };

// At most one numerical state per selection. Reverse navigation rebuilds
// the cycle deterministically, without an array of historical snapshots.
export class LiveRun {
  readonly fans: Fans;
  readonly config: Configuration;
  readonly reference: boolean;
  private iterator: Generator<Frame>;
  private state: State | undefined;

  constructor(config: Configuration) {
    this.config = config;
    this.fans = new Fans(config.input);
    this.reference = referenceAvailable(this.fans);
    this.iterator = this.start();
  }

  private start() {
    const { algorithm, schedule } = this.config;
    if (algorithm === 'Stage6L') return frozen(this.fans, schedule, this.config.picks);
    if (algorithm === 'Stage6I') return stage6i(this.fans, schedule, this.config.picks);
    if (algorithm === 'Stage5') return stage5(this.fans, schedule);
    if (algorithm === 'SPK1') return SPK1(this.fans, schedule);
    if (algorithm === 'Old') return Old(this.fans, schedule);
    return guard(this.fans, schedule, algorithm === 'BPG1');
  }

  diagram(): Line[] {
    return this.fans.tokens.filter(t => t.vertex >= 0).map(t => ({
      id: t.id, vertex: t.vertex, direction: this.fans.direction(t).map(String),
      powers: t.row.map(x => String(abs(x))),
    }));
  }

  seek(target: number | 'traps'): State {
    if (this.state && target !== 'traps' && this.state.step > target) {
      this.iterator = this.start();
      this.state = undefined;
    }
    while (!this.state || (!this.state.frame.terminal && (target === 'traps'
      ? (this.state.frame.frozen ? this.state.frame.frozen.stop === undefined : this.state.frame.split?.next[0]?.tier === 'unit') : this.state.step < target))) {
      const result = this.iterator.next();
      if (result.done) throw new Error('Missing final state.');
      const frame = result.value;
      const step: number = (this.state?.step ?? -1) + 1;
      const ledger: State['ledger'] = this.state?.ledger ?? [];
      for (const record of frame.fresh) ledger.push({ ...record, step });
      const cuts: number = (this.state?.cuts ?? 0) + Number(frame.kind === 'cut' || frame.kind === 'cancel');
      const history = appendStrengths(this.state?.history, frame);
      const powerHistory: PowerRow[] | undefined = this.state?.powerHistory ?? (frame.openIntervals ? [] : undefined);
      if (powerHistory && frame.openIntervals) powerHistory.push({
        open: frame.openIntervals,
        checks: (frame.checks ?? []).map(({ pair, kind, waiting }) => ({ pair, kind, waiting })),
      });
      this.state = { step, cuts, frame, ledger, history, powerHistory };
    }
    // A worker message copies just the requested state. Do not retain frames
    // visited en route to the requested position.
    const { actions, columns } = this.state.history;
    return {
      ...this.state, ledger: this.state.ledger.slice(), powerHistory: this.state.powerHistory?.slice(),
      history: { actions: actions.slice(), columns: columns.map(c => ({ ...c, changes: c.changes.slice(), splits: c.splits?.slice() })) },
    };
  }
}
