import { abs, bezout } from './exact';

type Operation = { i: number; j: number; u: bigint; v: bigint; x: bigint; y: bigint };

// Carry the grade through the same unimodular column operations as the two
// invariant exponent relations. The remaining free coefficient is primitive:
// each 2-by-2 change of basis has determinant one, even for nonsaturated pairs.
function apply(row: bigint[], op: Operation) {
  const { i, j, u, v, x, y } = op;
  const a = row[i], b = row[j];
  row[i] = u * a + v * b;
  row[j] = x * a + y * b;
}

export function quotientDegree(a: bigint[], b: bigint[], grade: bigint[]) {
  const rows = [a, b, grade];
  const reduced = rows.map(row => row.slice());
  const operations: Operation[] = [];
  for (const [k, i, j] of [[0, 0, 1], [0, 0, 2], [1, 1, 2]]) {
    const p = reduced[k][i], q = reduced[k][j];
    if (!q) continue;
    const { g, coefficients: [u, v] } = bezout([p, q]);
    const op = { i, j, u, v, x: -q / g, y: p / g };
    operations.push(op);
    for (const row of reduced) apply(row, op);
  }
  if (!reduced[0][0] || !reduced[1][1]) throw new Error('Dependent exponent relations.');
  const free = reduced[2][2];
  if (!free) throw new Error('Zero degree on the grading row.');
  const evaluate = (input: bigint[]) => {
    const row = input.slice();
    for (const op of operations) apply(row, op);
    return free < 0n ? -row[2] : row[2];
  };
  return { age: abs(free), evaluate, certificate: { rows, operations, reduced } };
}

export type DegreeCertificate = ReturnType<typeof quotientDegree>['certificate'] & {
  fronts: string[];
  relations: bigint[][];
  basis: bigint[][];
  grade: bigint[];
};
