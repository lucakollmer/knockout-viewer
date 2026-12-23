import { exact, gcd, mod } from './exact';
import { vertices, type Fans } from './fans';
import { originalRows } from './split';

type InputRow = ReturnType<typeof originalRows>[number][number];
export type Target = { forward: boolean; word: number; value: bigint };
type Column = { width: bigint; height: bigint; L: bigint; R: bigint };
type Addition = { column: Column; lower: boolean; copies: bigint; shift: bigint };
const floor = (a: bigint, b: bigint) => (a - mod(a, b)) / b;
const min = (a: bigint, b: bigint) => a < b ? a : b;

// Two adjacent columns. Normalising R leaves bL + tR unchanged.
// Group additions only when every intermediate sum makes the same decision.
export function winningColumn(row: InputRow) {
  const { card: { t, b, P, Q, d, e }, x, T, W } = row;
  const D = b*P + t*Q;
  const j = floor(b*d - t*e, D);
  const trace: Addition[] = [];
  function normal(width: bigint, height: bigint, l: bigint, r: bigint, lower: boolean, copies: bigint) {
    const shift = floor(r - 1n, b);
    const column = { width, height, L: l + shift*t, R: r - shift*b };
    trace.push({ column, lower, copies, shift });
    return column;
  }
  let A = normal(1n, T + j*x, P*j - d, Q*j + e, true, 0n);
  let B = normal(0n, x, P, Q, false, 0n);
  const span = (c: Column) => b*c.L + t*c.R;
  while (A.width + B.width < W) {
    const v = span(A), u = span(B);
    if (v >= 0n && (A.L === 0n || A.R === b || v+u > t*b)) break;
    let k = (W - 1n - B.width)/A.width;
    if (v < 0n && v+u > t*b) k = min(k, (u-t*b-1n)/(-v));
    else if (A.L < 0n) {
      let bound = (B.L-1n)/(-A.L);
      if (A.L >= -t && A.R < b) {
        const second = (B.R-1n)/(b-A.R);
        if (second > bound) bound = second;
      }
      k = min(k, bound);
    }
    if (k > 0n) {
      B = normal(B.width+k*A.width, B.height+k*A.height, B.L+k*A.L, B.R+k*A.R, false, k);
      continue;
    }
    k = min((-A.L)/B.L, (b-A.R)/B.R);
    if (B.width) k = min(k, (W-1n-A.width)/B.width);
    if (k > 0n) {
      A = normal(A.width+k*B.width, A.height+k*B.height, A.L+k*B.L, A.R+k*B.R, true, k);
      continue;
    }
    const C = normal(A.width+B.width, A.height+B.height, A.L+B.L, A.R+B.R, false, 1n);
    if (C.L > 0n) B = C;
    else { trace.at(-1)!.lower = true; A = C; }
  }
  const won = span(A) > 0n && A.width < W;
  const { width, height: age, L, R } = won ? A : { width: 0n, height: 0n, L: 0n, R: 0n };
  const f = t/gcd(t,L), g = b/gcd(b,R);
  const p = exact(-L*f,t), q = exact(R*g,b), cross = f*q - g*p;
  return { j, D, A, B, trace, width, age, L, R, f, g, p, q, cross };
}

export function frozenCards(fans: Fans) {
  return originalRows(fans).map((rows, i) => rows.map((row, pos) => {
    const id = vertices[i] + (pos+1);
    const { t, b } = row.card, { W, y, z } = row;
    const win = winningColumn(row);
    const { f, g, cross, width } = win;
    const targets: Target[] = [];
    if (width && g <= cross && cross <= f) targets.push({ forward: true, word: (i+1)%3, value: g*width });
    if (width && f <= cross && cross <= g) targets.push({ forward: false, word: (i+2)%3, value: f*width });
    function edge() {
      if (width) return;
      const H = exact(y*t + z*b, row.origin.opposite);
      const index = gcd(gcd(t,b),W);
      return { side: ['DE','EC','CD'][i], H, index, age: exact(H, index) };
    }
    return { id, i, ...row, ...row.card, win, targets, edge: edge() };
  }));
}
export type FrozenCard = ReturnType<typeof frozenCards>[number][number];
