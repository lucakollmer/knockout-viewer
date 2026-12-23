import { exact, gcd, inverse, mod } from './exact';
import type { Fans } from './fans';

const floor = (a: bigint, b: bigint) => (a - mod(a, b)) / b;
const min = (a: bigint, b: bigint) => a < b ? a : b;
type Card = { t: bigint; b: bigint; P: bigint; Q: bigint; d: bigint; e: bigint };
export type Mark = {
  // Logical direction +1 means the next word, -1 the previous one.
  direction: 1 | -1; J: bigint; age: bigint; left: bigint; right: bigint;
  half: boolean; spent: boolean;
};
export type Split = {
  marks: Mark[]; f: bigint; g: bigint; d: bigint; width: bigint; age: bigint;
  U: bigint; V: bigint; scale: bigint; card: Card;
};

function walk(word: bigint[]) {
  const t = [0n, 1n], q = [-1n, 0n];
  for (const c of word) {
    t.push(c * t.at(-1)! - t.at(-2)!);
    q.push(c * q.at(-1)! - q.at(-2)!);
  }
  return { t, q, determinant: t.at(-1)! };
}

// Compute Step One cards directly from the viewer's integer strength
// words. No Number products, coordinate lookup or table of contacts.
export function splitFans(fans: Fans) {
  return originalRows(fans).map(rows => rows.map(({ card, c, T, W, x, y, z }) =>
    prepare(card, c, T, W, x, y, z)));
}

// Both versions use the very same initial words, including empty ones.
export function originalRows(fans: Fans) {
  const words = fans.fans.map(rows => rows.slice(1, -1).map(row => row.strength));
  const left = words.map(walk), right = words.map(w => walk(w.slice().reverse()));
  const common = left.map(w => w.determinant).reduce(gcd);
  const index = left.map(w => exact(w.determinant, common));
  const sides = ['CD', 'DE', 'EC'].map(id => fans.tokens.find(t => t.id === id)!.strength);
  return words.map((word, i) => {
    if (!word.length) return [];
    const j = (i + 1) % 3, k = (i + 2) % 3;
    const x = fans.alpha[i], y = fans.alpha[j], z = fans.alpha[k];
    const M = index[j], N = index[k], W = N * left[j].determinant;
    const p = M === 1n ? 0n : inverse(N, M), q = exact(1n - p * N, M);
    const a = left[i], b = right[i];
    const bases = [0, 1].map(pos => {
      const rev = word.length + 1 - pos;
      return [b.t[rev] * sides[i] - b.q[rev] * y, a.t[pos] * sides[k] - a.q[pos] * z];
    });
    let [G,T] = bases.map(([right,left]) => mod(p*right + q*left, x));
    const origin = { M, N, p, q, bases, det: a.determinant, common, G, T,
      opposite: index[i], nextDet: left[j].determinant };
    const d = exact(z - M * G, x);
    const e = exact(N * (b.determinant * T - b.t[word.length] * G) - y, x);
    return word.map((c, pos) => {
      const t = M * a.t[pos + 1], u = N * b.t[word.length - pos];
      const card = { t, b: u, P: t - M * a.t[pos], Q: N * b.t[word.length - pos + 1] - u, d, e };
      const split = { card, c, T, W, x, y, z, origin };
      [G, T] = [T, c * T - G];
      return split;
    });
  });
}

// Stage 6I. Keep the first maximum, since its height is the age. A
// common divisor of height and width need not divide the lattice column.
function prepare(card: Card, c: bigint, T: bigint, W: bigint, x: bigint, y: bigint, z: bigint): Split {
  const { t, b, P, Q, d, e } = card;
  const D = P*b + t*Q, N = t*y + b*z;
  let width = 0n, age = 0n, L = 0n, R = 0n;
  for (let m = 1n; m < W; m++) {
    if (width && m * (age*D - width*N) >= width*x*t*b) break;
    let j = floor(m*(b*d - t*e) + t*b, D);
    const normalize = () => {
      const u = Q*j + e*m, k = floor(u - 1n, b);
      return [P*j - d*m + k*t, u - k*b];
    };
    let [l, u] = normalize();
    if (l > 0n) {
      j -= min((l + P - 1n)/P, (u + Q - 1n)/Q);
      [l, u] = normalize();
    }
    const h = m*T + j*x;
    if (l > 0n || h*D - m*N !== x*(b*l + t*u)) throw new Error('Invalid mark column.');
    if (h*D > m*N && (!width || h*width > age*m)) [width, age, L, R] = [m, h, l, u];
  }
  const H = age || N, M = width || D;
  const A = b*((t-P)*H + z*M), B = t*((c*b-b-Q)*H + y*M), den = t*b*H;
  const v = gcd(gcd(A, B), den), U = A/v, V = B/v, scale = den/v;
  const band = c*scale-U-V;
  const f = t/gcd(t,L), g = b/gcd(b,R), cross = exact(f*g*(b*L + t*R), t*b);
  const marks: Mark[] = [];
  function issue(direction: 1 | -1, J: bigint) {
    const left = exact(J * (direction === -1 ? U : U + band), scale);
    if (band < 0n || J*band > x*scale) throw new Error('Inconsistent mark weight.');
    marks.push({ direction, J, age, left, right: c*J-left, half: J*band === x*scale, spent: false });
  }
  if (age && g <= cross && cross <= f) issue(1, age*g);
  if (age && f <= cross && cross <= g) issue(-1, age*f);
  return { card, U, V, scale, f, g, d: cross, marks, age, width };
}

// Only original same-word gaps need an arrow when no payment is
// available. Bit 1 closes the left end, bit 2 closes the right.
export function direction({ t, b, P, Q, d, e }: Card) {
  const s = t - P, a = b + Q, D = t*a - s*b;
  if (s <= 0n || b <= 0n || P <= 0n || Q <= 0n) throw new Error('Expected an interior gap.');
  // Choose the first strictly positive pair of blocked-height differences.
  const n = floor(a*d - s*e, D) + 1n, j = floor(b*d - t*e, D) + 1n;
  let F = t*n - s*j - d, G = a*j - b*n + e;
  while (F <= 0n || G <= 0n) {
    if (F <= 0n) {
      const k = 1n - F/t;
      F += k*t;
      G -= k*b;
    }
    if (G <= 0n) {
      const k = 1n - G/a;
      G += k*a;
      F -= k*s;
    }
  }
  const f = F, g = G;
  for (;;) {
    const U = F - P, V = G - Q;
    if (!U && !V) return 3;
    if ((!U && V > 0n) || (U === s && V < 0n)) return 1;
    if ((!V && U > 0n) || (V === b && U < 0n)) return 2;
    // Add the fixed unit and lower heights while keeping both
    // differences positive. Group repeated subtractions.
    F += f;
    G += g;
    for (;;) {
      if (F > t) {
        const k = (F - 1n)/t;
        F -= k*t;
        G += k*b;
      } else if (G > a) {
        const k = (G - 1n)/a;
        G -= k*a;
        F += k*s;
      } else if (F > P && G > Q) {
        const k = min((F - 1n)/P, (G - 1n)/Q);
        F -= k*P;
        G -= k*Q;
      } else break;
    }
  }
}
