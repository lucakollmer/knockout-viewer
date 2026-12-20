import type { Fans } from './fans';
import type { Proposal } from './guard';
import { abs, exact, gcd } from './exact';
import { band } from './guard';
import { Visibility, type Witness } from './visibility';

export type Sector = { pair: string[]; index: string; possibilities: string };
export type Contact = { kind: 'pair' | 'boundary' | 'compound'; sectors: Sector[] };
export type Check = {
  pair: string[];
  side: 'high' | 'low' | 'unit';
  kind: 'gap' | 'pair' | 'compound' | 'redundant' | 'rejected';
  retired: number;
  edge?: string;
  nextEnd?: string[] | null;
  upper: string | null;
  witness?: Witness;
  possibilities?: string;
  waiting?: boolean;
  third?: string;
};
type Card = { left: number; right: number; a: number; b: number; c: number; d: number };
// All positions refer to the original token order, also used by the strength
// table. The carrying edge and the two original intervals are independent.
export type OpenInterval = {
  variable: number;
  edge: [number, number];
  sides: [[number, number], [number, number]];
};
const nonempty = (w: Card) => w.a <= w.b && w.d <= w.c;
const tip = (w: Card, high: boolean) => high ? [w.b, w.d] : [w.a, w.c];

// Each marker travels with one oriented edge. Its two closed intervals
// are in the ORIGINAL words, even when both endpoint tokens have gone.
export class Intervals {
  private f: Fans;
  private price: Visibility;
  private cards: Card[];
  private live: Set<number>;
  private area: (a: number, b: number) => bigint;

  constructor(f: Fans, area: (a: number, b: number) => bigint) {
    this.f = f;
    this.price = new Visibility(f);
    this.area = area;
    this.live = new Set(f.tokens.map((_, i) => i));
    const separators = ['CD', 'DE', 'EC'].map(name => f.tokens.findIndex(t => t.id === name));
    const ends = separators.map((x, i) => [x - f.fans[i].length + 2, x - 1]);
    this.cards = separators.map((left, i) => {
      const [a, b] = ends[i], [d, c] = ends[(i + 1) % 3];
      return { left, right: (left + 1) % f.tokens.length, a, b, d, c };
    });
  }

  remaining() {
    return this.cards.reduce((n, w) => n + (nonempty(w) ? w.b - w.a + w.c - w.d + 1 : 0), 0);
  }

  open(): OpenInterval[] {
    const result: OpenInterval[] = [];
    this.cards.forEach((w, i) => {
      if (nonempty(w)) result.push({
        variable: (i + 2) % 3, edge: [w.left, w.right], sides: [[w.a, w.b], [w.d, w.c]],
      });
    });
    return result;
  }

  private joined(a: number, b: number) {
    return this.cards.some(c => (c.left === a && c.right === b) || (c.left === b && c.right === a));
  }

  private orient(x: number, y: number) {
    const { tokens } = this.f;
    if ((tokens[x].vertex + 1) % 3 !== tokens[y].vertex) [x, y] = [y, x];
    return { i: tokens[x].vertex, x, y };
  }

  private pending(a: number, b: number) {
    const { i, x, y } = this.orient(a, b), w = this.cards[i];
    return w.a <= x && x <= w.b && w.d <= y && y <= w.c;
  }

  private remove(i: number, high: boolean) {
    const { tokens, r } = this.f, w = this.cards[i], z = (i + 2) % 3;
    const power = (j: number) => abs(tokens[j].row[z]);
    if (high) {
      const x = power(w.b), y = power(w.d);
      if (x >= y) w.b--;
      if (y >= x) w.d++;
    } else {
      const upper = (p: number, delta: number) => tokens[p + delta]?.vertex === tokens[p].vertex
        ? power(p + delta) : r + 1n;
      const x = upper(w.a, 1), y = upper(w.c, -1);
      if (x <= y) w.a++;
      if (y <= x) w.c--;
    }
  }

  private heads() {
    const options: { i: number; high: boolean }[] = [];
    this.cards.forEach((w, i) => {
      if (!nonempty(w)) return;
      for (const high of [true, false]) {
        const [x, y] = tip(w, high);
        if (!this.live.has(x) || !this.live.has(y) || this.joined(x, y)) options.push({ i, high });
        if (w.a === w.b && w.c === w.d) break;
      }
    });
    return options;
  }

  private compare(x: number, y: number, side: Check['side'], fresh: Proposal[]): Check {
    if (x > y) [x, y] = [y, x];
    const { tokens } = this.f, a = tokens[x], b = tokens[y];
    const labels = (ids: number[]) => ids.map(j => tokens[j].id).sort();
    const pair = labels([x, y]);
    const retired = Number(!this.live.has(x)) + Number(!this.live.has(y));
    const interval = band(this.f, a, b);
    const base = { pair, side, retired, upper: interval.upper?.toString() ?? null };
    if (!interval.covered) return { ...base, kind: 'gap' };
    const witness = this.price.cheaper(a, b);
    if (witness) return { ...base, kind: 'rejected', witness };
    const third = this.price.third(a, b);
    const meet = this.f.meeting(a, b);
    const pairs = third === undefined ? [[x, y]] : [[x, y], [x, third], [y, third]];
    const indices = pairs.map(([u, v]) => exact(this.area(u, v), meet.age));
    const common = indices.reduce(gcd);
    const sectors = pairs.map((ids, j) => ({
      pair: labels(ids), index: String(indices[j]), possibilities: String(indices[j] / common),
    }));
    const info = { ...base, possibilities: sectors[0].possibilities, third: third === undefined ? undefined : tokens[third].id };
    if (indices[0] === common) {
      fresh.push({ ...meet.proposal(pair), contact: { kind: 'pair', sectors } });
      return { ...info, kind: 'pair' };
    }
    if (third === undefined || indices.includes(common)) return { ...info, kind: 'redundant' };
    // A triple is one contact. Emit it only after its last side is settled.
    const waiting = pairs.some(([u, v]) => this.pending(u, v));
    if (!waiting) {
      fresh.push({ ...meet.proposal(labels([x, y, third])), contact: { kind: 'compound', sectors } });
    }
    return { ...info, kind: 'compound', waiting };
  }

  cut(l: number, p: number, r: number, raw: boolean, select: (n: number) => number) {
    const fresh: Proposal[] = [], checks: Check[] = [];
    const { tokens, fans } = this.f;
    const joined = this.joined(l, r);
    this.live.delete(p);
    for (const w of this.cards) {
      if (p === w.left || p === w.right) { w.left = l; w.right = r; }
      if (!raw && nonempty(w)) {
        if (w.a === p) w.a++;
        if (w.b === p) w.b--;
        if (w.c === p) w.c--;
        if (w.d === p) w.d++;
      }
    }
    if (raw) {
      for (let j = 0; j < 2; j++) {
        const options = this.heads();
        if (!options.length) break;
        const { i, high } = options[select(options.length)];
        const [x, y] = tip(this.cards[i], high);
        this.remove(i, high);
        const card = this.cards[i];
        checks.push({ ...this.compare(x, y, high ? 'high' : 'low', fresh),
          edge: tokens[card.left].id + ' / ' + tokens[card.right].id,
          nextEnd: nonempty(card) ? tip(card, high).map(j => tokens[j].id).sort() : null });
      }
      if (this.remaining() > 2 * (this.live.size - 3)) throw new Error('Unfinished power intervals.');
    } else if (tokens[l].vertex < 0 || tokens[r].vertex < 0) {
      const left = tokens[l].vertex < 0, a = tokens[left ? r : l];
      const word = fans[(a.vertex + (left ? 2 : 1)) % 3];
      const endpoint = left ? word[0] : word.at(-1)!;
      fresh.push({ ...this.f.meeting(a, endpoint).proposal(), contact: { kind: 'boundary', sectors: [] } });
    } else if (this.live.size === 2) {
      if (!joined) throw new Error('Missing closing edge.');
    } else {
      const { i, x, y } = this.orient(l, r);
      const high = x === l, [a, b] = tip(this.cards[i], high);
      if (a !== x || b !== y || this.area(l, r) !== 1n) throw new Error('Invalid unit edge.');
      this.remove(i, high);
      const check = this.compare(x, y, 'unit', fresh);
      if (check.kind !== 'pair') throw new Error('Unit edge must be a visible pair.');
      checks.push(check);
    }
    return { fresh, checks };
  }
}
