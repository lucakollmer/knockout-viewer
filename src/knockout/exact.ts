// The worker keeps all decisions in integer or reduced rational arithmetic.
// Only the SVG projection converts coordinates to floating point.
export const abs = (x: bigint) => x < 0n ? -x : x;
export const mod = (x: bigint, r: bigint) => ((x % r) + r) % r;

export function gcd(a: bigint, b: bigint): bigint {
  while (b) [a, b] = [b, a % b];
  return abs(a);
}

export function exact(a: bigint, b: bigint): bigint {
  if (!b || a % b) throw new Error('Expected an integral fan or lattice coefficient.');
  return a / b;
}

export function bezout(values: bigint[]) {
  let g = 0n;
  let coefficients: bigint[] = [];
  for (const x of values) {
    let a = g, b = x, u = 1n, v = 0n, s = 0n, t = 1n;
    while (b) {
      const q = a / b;
      [a, b, u, v, s, t] = [b, a % b, s, t, u - q * s, v - q * t];
    }
    const sign = a < 0n ? -1n : 1n;
    g = abs(a);
    coefficients = [...coefficients.map(c => c * u * sign), v * sign];
  }
  return { g, coefficients };
}

export function inverse(a: bigint, r: bigint) {
  const { g, coefficients } = bezout([r, a]);
  if (g !== 1n) throw new Error('The reduced weight must be a unit.');
  return mod(coefficients[1], r);
}

export class Q {
  readonly n: bigint;
  readonly d: bigint;
  constructor(n: bigint, d = 1n) {
    if (!d) throw new Error('Zero pivot in the current response.');
    const f = d === 1n ? 1n : gcd(n, d) * (d < 0n ? -1n : 1n);
    this.n = n / f;
    this.d = d / f;
  }
  add(x: Q) { return new Q(this.n * x.d + x.n * this.d, this.d * x.d); }
  sub(x: Q) { return new Q(this.n * x.d - x.n * this.d, this.d * x.d); }
  mul(x: Q) { return new Q(this.n * x.n, this.d * x.d); }
  div(x: Q) { return new Q(this.n * x.d, this.d * x.n); }
  cmp(x: Q) { return this.n * x.d - x.n * this.d; }
  toString() { return this.d === 1n ? String(this.n) : this.n + '/' + this.d; }
}
export const ONE = new Q(1n), ZERO = new Q(0n);
export const dot = (a: bigint[], b: bigint[]) => a.reduce((s, x, i) => s + x * b[i], 0n);
export const cross = (a: bigint[], b: bigint[]) => [0, 1, 2].map(i =>
  a[(i + 1) % 3] * b[(i + 2) % 3] - a[(i + 2) % 3] * b[(i + 1) % 3]);
