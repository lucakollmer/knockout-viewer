import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';
import type { PlottedPair } from './plot';
import type { Line } from './run';

const variables = 'CDE';
type Lines = Map<string, Line>;

export function SharedPowers({ pair, lines, upper, outside = false }: {
  pair: string[]; lines: Lines; upper?: string | null; outside?: boolean;
}) {
  const [a, b] = pair.map(id => lines.get(id));
  // The dissertation reference can meet a boundary endpoint with no binomial.
  if (!a || !b || a.vertex === b.vertex) {
    return <Typography variant="caption" component="div">Boundary meeting · no pair of interior powers</Typography>;
  }
  const h = 3 - a.vertex - b.vertex;
  const power = (line: Line, index: number) => <>{variables[index]}{line.powers[index] !== '1' &&
    <sup>{line.powers[index]}</sup>}</>;
  const term = (line: Line, index: number) => index === h
    ? <Box component="strong" sx={{ color: 'primary.main' }}>{power(line, index)}</Box>
    : power(line, index);
  return (
    <Box sx={{ fontSize: 13, lineHeight: 1.65, '& sup': { lineHeight: 0 } }}>
      <Box sx={{ display: 'flex', flexWrap: 'wrap', columnGap: 2 }}>
        {[a, b].map(line => <span key={line.id}>
          <strong>{line.id}</strong> &nbsp;{term(line, (line.vertex + 1) % 3)} = {term(line, (line.vertex + 2) % 3)}
        </span>)}
      </Box>
      <Box sx={{ color: 'text.secondary' }}>
        Shared {variables[h]} powers · {power(a, h)} and {power(b, h)}
        {upper === null && ' · no upper bound'}
        {upper != null && (' · ' + (outside ? 'larger exponent reaches or exceeds ' : 'both exponents below ') + upper)}
      </Box>
    </Box>
  );
}

function tuple(row: bigint[]) { return '(' + row.join(', ') + ')'; }

function combination(a: bigint, b: bigint) {
  const term = (n: bigint, name: string) => n === 1n ? name : n === -1n ? '−' + name : String(n) + name;
  if (!a) return term(b, 'b');
  if (!b) return term(a, 'a');
  return term(a, 'a') + (b < 0n ? ' − ' : ' + ') + term(b < 0n ? -b : b, 'b');
}

function AgeCalculation({ record }: { record: PlottedPair }) {
  const { fronts, basis, grade, rows, operations, reduced } = record.degree;
  const labels = [...fronts, 'Grade'];
  return (
    <Box component="details" sx={{ fontSize: 13, lineHeight: 1.6 }}>
      <Box component="summary" sx={{ cursor: 'pointer', color: 'primary.main', py: 0.25 }}>
        How Knockout gets age {record.age}
      </Box>
      <Box sx={{ py: 0.5 }}>
        Write the two exponent relations and the grading row {tuple(grade)} in the invariant lattice
        basis {basis.map(tuple).join(', ')}.
      </Box>
      <Box sx={{ display: 'grid', gridTemplateColumns: 'auto 1fr 1fr', gap: 0.5, columnGap: 1 }}>
        <strong>Row</strong><strong>In basis</strong><strong>Reduced</strong>
        {rows.map((row, i) => <Box key={i} sx={{ display: 'contents' }}>
          <span>{labels[i]}</span><span>{tuple(row)}</span><span>{tuple(reduced[i])}</span>
        </Box>)}
      </Box>
      {operations.length > 0 && <Box sx={{ my: 0.5, color: 'text.secondary' }}>
        Apply these column changes to all three rows, in order.
        {operations.map(({ i, j, u, v, x, y }) => <div key={i + '-' + j}>
          Columns {i + 1}, {j + 1} · (a, b) → ({combination(u, v)}, {combination(x, y)})
        </div>)}
      </Box>}
      Both relations end in zero. The remaining grade gives age |{String(reduced[2][2])}| = {record.age}.
      The viewer draws the point afterwards.
    </Box>
  );
}

export function PairDetails({ record, lines, showPowers }: {
  record: PlottedPair; lines: Lines; showPowers: boolean;
}) {
  return (
    <Box sx={{ minWidth: 0, overflowWrap: 'anywhere' }}>
      <Typography variant="body2" sx={{ fontWeight: 600 }}>
        {record.pair.join(' / ')} · ({record.point.join(', ')}) · age {record.age}
      </Typography>
      {showPowers && <SharedPowers pair={record.pair} lines={lines} />}
      <AgeCalculation record={record} />
    </Box>
  );
}
