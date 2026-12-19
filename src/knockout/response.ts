import { Q, ZERO, ONE } from './exact';
import type { Token } from './fans';

// The primary rows have only two incident edges, including the signed wrap.
// Boundary sources are never eliminated. Restricting to primary columns
// therefore needs only their pivot-row corrections, even during exchanges.
class Matrix {
  rows = new Map<number, Map<number, Q>>();
  get(i: number, j: number) { return this.rows.get(i)?.get(j) ?? ZERO; }
  set(i: number, j: number, v: Q) {
    const row = this.rows.get(i)!;
    if (v.n) row.set(j, v);
    else row.delete(j);
  }
  add(i: number, j: number, v: Q) { this.set(i, j, this.get(i, j).add(v)); }
  copy() {
    const result = new Matrix();
    for (const [k, row] of this.rows) result.rows.set(k, new Map(row));
    return result;
  }

  eliminate(p: number, incoming: Iterable<number>) {
    const d = this.get(p, p);
    if (!d.n) throw new Error('Singular pivot.');
    for (const i of incoming) {
      if (i === p || !this.get(i, p).n) continue;
      const scale = this.get(i, p).div(d);
      for (const [j, value] of this.rows.get(p)!) {
        if (j !== p) this.set(i, j, this.get(i, j).sub(scale.mul(value)));
      }
      this.rows.get(i)!.delete(p);
    }
    this.rows.delete(p);
  }
}

export class Response {
  private original = new Matrix();
  private matrix: Matrix;

  constructor(tokens: Token[]) {
    const count = tokens.length;
    tokens.forEach(({ strength, left, right }, i) => {
      this.original.rows.set(i, new Map());
      this.original.set(i, i, new Q(strength));
      this.original.set(i, (i + count - 1) % count, new Q(i ? -left : left));
      this.original.set(i, (i + 1) % count, new Q(i === count - 1 ? right : -right));
    });
    this.matrix = this.original.copy();
  }

  strength(i: number) { return this.matrix.get(i, i); }
  product(p: number, j: number) { return this.matrix.get(p, j).mul(this.matrix.get(j, p)); }

  cut(p: number, l: number, r: number, boundary: boolean) {
    if (boundary) {
      for (const j of [l, r]) {
        const product = this.product(p, j);
        if (product.cmp(ONE) <= 0n) continue;
        const correction = this.matrix.get(p, j).mul(ONE.div(product).sub(ONE));
        // At this cut both indices are live. Adding the same entry before
        // earlier eliminations leaves their pivots and couplings unchanged.
        this.original.add(p, j, correction);
        this.matrix.add(p, j, correction);
      }
    }
    this.matrix.eliminate(p, [l, r]);
  }

  // Reconstruct an exposed port only when the power test asks for it.
  // Eliminate the hidden submatrix with row pivoting instead of carrying
  // a dense inverse in every step. Commit only a positive, cyclic response.
  tryExchange(old: number, incoming: number, exterior: number) {
    const matrix = this.original.copy();
    const hidden = new Set([...matrix.rows.keys()].filter(i => i !== incoming && !this.matrix.rows.has(i)));
    for (const p of hidden) {
      if (!matrix.get(p, p).n) {
        const row = [...hidden].find(i => matrix.get(i, p).n);
        if (row === undefined) return false;
        const swap = matrix.rows.get(p)!;
        matrix.rows.set(p, matrix.rows.get(row)!);
        matrix.rows.set(row, swap);
      }
      matrix.eliminate(p, matrix.rows.keys());
      hidden.delete(p);
    }
    if (!matrix.get(incoming, incoming).n || !matrix.get(old, old).n) return false;
    for (const j of matrix.rows.keys()) {
      if (j !== incoming && j !== old && j !== exterior &&
          (matrix.get(j, incoming).n || matrix.get(incoming, j).n)) return false;
    }
    matrix.eliminate(old, matrix.rows.keys());
    const live = [...matrix.rows.keys()];
    for (let k = 0; k < live.length; k++) {
      const i = live[k];
      if (matrix.get(i, i).n <= 0n) return false;
      const allowed = [i, live[(k + 1) % live.length], live[(k + live.length - 1) % live.length]];
      for (const j of matrix.rows.get(i)!.keys()) if (!allowed.includes(j)) return false;
    }
    this.matrix = matrix;
    return true;
  }
}
