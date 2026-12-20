import { abs, bezout, exact, gcd, mod, Q } from './exact';
import type { Fans, Front } from './fans';

// All divisions in the two Euclidean descents are floors, including
// negative level shifts. JavaScript bigint division truncates toward zero.
const floor = (a: bigint, b: bigint) => a / b - (a % b < 0n ? 1n : 0n);
const max = (a: bigint, b: bigint) => a > b ? a : b;

type Block = { t: bigint; s: bigint; step: bigint; drop: bigint; n: bigint };

// Only weak running minima of 1 + ((alpha*t - 1) mod b) can give the
// first cheaper monomial. Keep repetitions of the minimum, even on ties.
export function* records(b: bigint, alpha: bigint): Generator<Block> {
  if (b <= 1n) return;
  let a = mod(alpha, b), u = 1n, v = 0n, c = b, first = true;
  if (!a) {
    yield { t: 1n, s: b, step: 1n, drop: 0n, n: b - 1n };
    return;
  }
  for (;;) {
    const j = (c - 1n) / a;
    v += j * u;
    c -= j * a;
    if (a === c) {
      const n = first ? a : a - 1n;
      if (n) yield { t: first ? u : u + (u + v), s: a, step: u + v, drop: 0n, n };
      return;
    }
    const n = (a - 1n) / c;
    yield first ? { t: u, s: a, step: v, drop: c, n: n + 1n }
      : { t: u + v, s: a - c, step: v, drop: c, n };
    first = false;
    u += n * v;
    a -= n * c;
  }
}

// First x in [0,n) with f+e*x+p*floor((u*x+v)/m) >= 0. This need
// not be monotone. Descend to one endpoint of each floor level.
export function firstHit(n: bigint, f: bigint, e: bigint, p: bigint, u: bigint, v: bigint, m: bigint): bigint | null {
  e += floor(u, m) * p;
  f += floor(v, m) * p;
  u = mod(u, m);
  v = mod(v, m);
  if (2n * u > m) [u, v, e, p] = [m - u, m - 1n - v, e + p, -p];
  if (f >= 0n) return 0n;
  const K = (u * (n - 1n) + v) / m;
  const last = f + e * (n - 1n) + p * K;
  if (!K || !p) return e > 0n && last >= 0n ? -floor(f, e) : null;
  if ((e <= 0n && e + p <= 0n) || (e >= 0n && e + p >= 0n && last < 0n)) return null;
  if (e <= 0n) {
    const k = firstHit(K, f + p, p, e, m, m + u - 1n - v, u);
    return k === null ? null : ((k + 1n) * m - v + u - 1n) / u;
  }
  const k = firstHit(K, f, p, e, m, m - 1n - v, u) ?? (last >= 0n ? K : null);
  return k === null ? null : max(max(0n, (k * m - v + u - 1n) / u), -floor(f + p * k, e));
}

export type Witness = { x: number; y: number; z: number; i: bigint; j: bigint; h: bigint; cost: string };

export class Visibility {
  private binary;
  private byRow = new Map<string, number>();
  private fans: Fans;

  constructor(fans: Fans) {
    this.fans = fans;
    this.binary = fans.w.map((_, x) => {
      const { g, coefficients: [, u, v] } = bezout([fans.r, fans.w[(x + 1) % 3], fans.w[(x + 2) % 3]]);
      return { g, H: fans.r / g, u, v };
    });
    fans.tokens.forEach((f, i) => { if (f.vertex >= 0) this.byRow.set(f.row.map(abs).join(), i); });
  }

  // Orient the original ties as X^B=Z^q, Y^A=Z^p, then minimize the
  // reduced length of the X side. A strict improvement must survive
  // normalization modulo the other binary relation.
  cheaper(a: Front, b: Front): Witness | null {
    let x = b.vertex, y = a.vertex;
    const z = 3 - x - y;
    if (abs(a.row[x]) / this.binary[x].g > abs(b.row[y]) / this.binary[y].g) {
      [a, b, x, y] = [b, a, y, x];
    }
    const { w } = this.fans, { g, H, u, v } = this.binary[x];
    const B = abs(a.row[x]), q = abs(a.row[z]), A = abs(b.row[y]), p = abs(b.row[z]);
    const forward = y === (x + 1) % 3;
    const row = this.fans.fans[x][b.index + (forward ? 1 : -1)].row;
    const C = abs(row[y]), D = abs(row[z]), M = max(p, q);
    const witness = (i: bigint, j: bigint, h: bigint) => ({
      x, y, z, i, j, h, cost: String(new Q(i * q * A + j * p * B, A * B)),
    });
    if (D <= M) return witness(0n, C, D);
    const count = exact(B, g);
    if (count === 1n) return null;
    const J = -w[x] * (forward ? u : v), L = -w[x] * (forward ? v : u);
    const nu = exact(-A * q - count * (p * J + A * L), H);
    const beta = mod(exact(count * J - C * nu, A), count);
    for (const { t, s, step, drop, n } of records(count, nu)) {
      const j0 = exact(A * beta * t + C * s, count);
      const h0 = exact((p * beta + q) * t + D * s, count);
      const U = exact(A * beta * step - C * drop, count);
      const V = exact((p * beta + q) * step - D * drop, count);
      const index = firstHit(n, M - h0, -V, p, U, j0, A);
      if (index === null) continue;
      const j = j0 + index * U;
      return witness(g * (t + index * step), mod(j, A), h0 + index * V - p * floor(j, A));
    }
    return null;
  }

  // At most one other original equality can meet this plane. Its
  // primitive powers may have a common factor in the ambient coordinates.
  third(a: Front, b: Front) {
    const { w, r, tokens } = this.fans;
    const x = b.vertex, y = a.vertex, z = 3 - x - y;
    const B = abs(a.row[x]), A = abs(b.row[y]), q = abs(a.row[z]), p = abs(b.row[z]);
    const d = gcd(p * B, q * A);
    const i = p * B / d, j = q * A / d;
    const scale = r / gcd(r, i * w[x] - j * w[y]);
    const row = [0n, 0n, 0n];
    row[x] = i * scale;
    row[y] = j * scale;
    const c = this.byRow.get(row.join());
    if (c === undefined || (row[x] > B && row[y] > A && this.cheaper(a, tokens[c]))) return undefined;
    return c;
  }
}
