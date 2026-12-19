import type { GroupRow } from '../groupMath';
import { Q, abs, bezout, cross, dot, exact, gcd, inverse, mod } from './exact';

export type Input = Pick<GroupRow, 'r' | 'n' | 'm' | 'k' | 'a' | 'b' | 'c'>;
export type Front = { id: string; vertex: number; index: number; row: bigint[]; strength: bigint };
export type Token = Front & { left: bigint; right: bigint };
export const vertices = 'CDE';
const other = (i: number) => [(i + 1) % 3, (i + 2) % 3];

// The binary fan records the two pure exponents in each HJ relation.
// Factor out both the common kernel and the two reflection orders.
function binaryFan(r: bigint, b: bigint, c: bigint) {
  const h = gcd(r, gcd(b, c)), R = r / h;
  const x = b / h, y = c / h, gx = gcd(R, x), gy = gcd(R, y);
  const order = R / gx / gy;
  let p = order, q = order > 1n ? mod((y / gy) * inverse(x / gx, order), order) : 0n;
  const word: bigint[] = [];
  const rays = [[0n, R / gx]];
  // A ray is [exponent of z, exponent of y]. Consecutive determinants are R.
  rays.push([gx, q * gy]);
  while (q) {
    const k = (p + q - 1n) / q;
    word.push(k);
    rays.push(rays.at(-1)!.map((v, j) => k * v - rays.at(-2)![j]));
    [p, q] = [q, k * q - p];
  }
  if (rays.at(-1)![0] !== R / gy || rays.at(-1)![1] !== 0n) throw new Error('Invalid HJ endpoint.');
  const [, beta, gamma] = bezout([R, x, y]).coefficients;
  return { h, R, rays, word, beta, gamma };
}
type Binary = ReturnType<typeof binaryFan>;

function normal(f: Binary, sector: number, character: bigint) {
  if (character % f.h) return null;
  let j = mod(f.beta * (character / f.h), f.R), k = mod(f.gamma * (character / f.h), f.R);
  const [u, v] = f.rays[sector], [w, z] = f.rays[sector + 1];
  const a = v - z, b = w - u;
  while (j >= v || k >= w || (j >= a && k >= b)) {
    if (j >= v) { k += j / v * u; j %= v; }
    else if (k >= w) { j += k / w * z; k %= w; }
    else {
      const t = j / a < k / b ? j / a : k / b;
      j -= t * a;
      k -= t * b;
    }
  }
  return [j, k];
}

export class Fans {
  readonly r: bigint;
  readonly s: bigint[];
  readonly w: bigint[];
  readonly alpha: bigint[];
  readonly fans: Front[][];
  readonly tokens: Token[] = [];
  private readonly binary = new Map<string, Binary>();
  private readonly blocks = new Map<string, bigint[] | null>();
  private readonly basis: bigint[][];
  private readonly coordinates = new Map<bigint[], bigint[]>();

  constructor(input: Input) {
    this.r = BigInt(input.r);
    this.s = [input.n, input.m, input.k].map(BigInt);
    this.w = [input.a, input.b, input.c].map(BigInt);
    const { r, s, w } = this;
    if (r < 2n || s.some(v => v <= 0n) || w.reduce(gcd, r) !== 1n || dot(s, w) % r)
      throw new Error('Choose an effective SL presentation with three positive blocks.');
    this.alpha = s.map((v, i) => exact(v, other(i).reduce((g, j) => gcd(g, w[j]), r)));
    this.fans = s.map((_, i) => {
      const [y, z] = other(i);
      const { rays, word } = this.surface(y, z);
      return rays.map(([u, v], j) => {
        const row = [0n, 0n, 0n];
        row[y] = v;
        row[z] = -u;
        return { id: vertices[i] + j, vertex: i, index: j, row, strength: word[j - 1] ?? 0n };
      });
    });
    for (const i of [2, 0, 1]) {
      const j = (i + 1) % 3;
      for (const f of this.fans[i].slice(1, -1)) this.tokens.push({ ...f, left: 1n, right: 1n });
      this.tokens.push({
        id: vertices[i] + vertices[j], vertex: -1, index: 3 - i - j, row: [],
        strength: this.side(i, j), left: this.alpha[j], right: this.alpha[i],
      });
    }
    // Triangular basis of exponent rows invariant under w.
    const [a, b, c] = w;
    const { g: g1, coefficients: [, u] } = bezout([r, a]);
    const { g: g2, coefficients: [, v, t] } = bezout([r, a, b]);
    const A = r / g1, B = mod(-u * (b / g2), A), D = g1 / g2;
    const y = mod(-t * c, D), x = mod(-v * c - ((-t * c - y) / D) * B, A);
    this.basis = [[A, 0n, 0n], [B, D, 0n], [x, y, g2]];
  }

  private surface(i: number, j: number) {
    const key = vertices[i] + vertices[j];
    if (!this.binary.has(key)) this.binary.set(key, binaryFan(this.r, this.w[i], this.w[j]));
    return this.binary.get(key)!;
  }

  direction(f: Front) {
    const i = f.vertex, [y, z] = other(i);
    const v = [0n, 0n, 0n];
    v[y] = -f.row[z] * this.s[i];
    v[z] = f.row[y] * this.s[i];
    v[i] = -this.s[y] * (-f.row[z]) - this.s[z] * f.row[y];
    return v;
  }

  private side(i: number, j: number) {
    const a = this.direction(this.fans[i].at(-2)!)[j], b = this.direction(this.fans[j][1])[j];
    const edge = this.direction(this.fans[i].at(-1)!)[j];
    return exact(this.alpha[j] * a - this.alpha[i] * b, edge);
  }

  // Test visibility only when a pair is proposed. A binary normal form in
  // each sector gives the endpoint obstruction as an invariant exponent row.
  private blocker(f: Front) {
    if (this.blocks.has(f.id)) return this.blocks.get(f.id)!;
    const i = f.vertex;
    let [y, z] = other(i);
    let A = f.row[y], B = -f.row[z];
    if (A > B) [A, B, y, z] = [B, A, z, y];
    const binary = this.surface(i, z), chi = mod(A * this.w[y], this.r);
    // Each competing cost has nonnegative slope in the focal weight.
    // The active sectors form a suffix. Locate its first sector by testing
    // right endpoints, then find the exact tight relation only once.
    let low = 0, high = binary.rays.length - 2;
    while (low < high) {
      const t = Math.floor((low + high) / 2);
      const [p, q] = binary.rays[t + 1];
      let active = true;
      for (let l = 0n; l < A; l++) {
        const nf = normal(binary, t, chi - l * this.w[y]);
        if (!nf) continue;
        const [j, k] = nf;
        if (((A - l) * B - k * A) * q > j * A * p) { active = false; break; }
      }
      if (active) high = t;
      else low = t + 1;
    }
    const [u, v] = binary.rays[low], [p, q] = binary.rays[low + 1];
    let lo = new Q(A * u, v), block: bigint[] | null = null;
    for (let l = 0n; l < A; l++) {
      const nf = normal(binary, low, chi - l * this.w[y]);
      if (!nf) continue;
      const [j, k] = nf, rhs = (A - l) * B - k * A;
      if (!j) {
        if (rhs > 0n) throw new Error('No feasible endpoint sector.');
      } else if (rhs * lo.d > lo.n * j || (!block && rhs * lo.d === lo.n * j)) {
        lo = new Q(rhs, j);
        block = [0n, 0n, 0n];
        block[i] = j;
        block[y] = l - A;
        block[z] = k;
      }
    }
    if ((q && lo.n * q > A * p * lo.d) || (lo.n > 0n && !block))
      throw new Error('No supporting endpoint relation.');
    this.blocks.set(f.id, block);
    return block;
  }

  private dual(m: bigint[]) {
    let coords = this.coordinates.get(m);
    if (!coords) {
      const [a, b, c] = this.basis;
      const z = exact(m[2], c[2]), y = exact(m[1] - z * c[1], b[1]);
      coords = [exact(m[0] - z * c[0] - y * b[0], a[0]), y, z];
      this.coordinates.set(m, coords);
    }
    return coords;
  }

  meeting(a: Front, b: Front) {
    // Primitive functional on the invariant lattice. Grade and visibility
    // are evaluated before converting to display coordinates.
    const normal = cross(this.dual(a.row), this.dual(b.row));
    const grade = this.dual(this.s);
    const scale = normal.reduce(gcd, 0n) * (dot(normal, grade) < 0n ? -1n : 1n);
    const evaluate = (row: bigint[]) => exact(dot(normal, this.dual(row)), scale);
    const age = evaluate(this.s);
    const visible = (f: Front) => {
      if (dot(normal, this.dual(f.row))) return false;
      const block = this.blocker(f);
      return !block || evaluate(block) >= 0n;
    };
    const point = () => {
      const ray = cross(a.row, b.row), sum = dot(ray, this.s);
      return ray.map(x => exact(this.r * age * x, sum));
    };
    return { age, point, visible };
  }
}
