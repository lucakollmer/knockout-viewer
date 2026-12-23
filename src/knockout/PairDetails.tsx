import type { Check, Contact, Sector } from './intervals';
import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';
import type { Input } from './fans';
import type { PlottedPair } from './plot';
import type { Line } from './run';
import { stepLabel } from './history';

const variables = 'CDE';
type Lines = Map<string, Line>;

export function SharedPowers({ pair, lines, group, upper, outside = false }: {
  pair: string[]; lines: Lines; group: Input; upper?: string | null; outside?: boolean;
}) {
  const [a, b] = pair.map(id => lines.get(id));
  // The dissertation reference can meet a boundary endpoint with no binomial.
  if (!a || !b || a.vertex === b.vertex) {
    return <Typography variant="caption" component="div">Boundary meeting · no pair of interior powers</Typography>;
  }
  const h = 3 - a.vertex - b.vertex;
  const power = (line: Line, index: number) => <>{variables[index]}{line.powers[index] !== '1' &&
    <sup>{line.powers[index]}</sup>}</>;
  const weights = [group.a, group.b, group.c];
  const cost = (line: Line, i: number) => (line.powers[i] === '1' ? '' : line.powers[i]) + 'xyz'[i];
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
      <Box component="details">
        <Box component="summary" sx={{ color: 'primary.main', cursor: 'pointer', py: 0.25 }}>
          Shared {variables[h]} powers · {power(a, h)} and {power(b, h)}
          {upper === null && ' · no upper bound'}
          {upper != null && (' · ' + (outside ? 'larger exponent reaches or exceeds ' : 'both exponents below ') + upper)}
        </Box>
        <Box sx={{ color: 'text.secondary', pb: 0.5 }}>
          Both relations contain {variables[h]}. Its exponents are {a.powers[h]} in {a.id} and {b.powers[h]} in {b.id}.
          {' '}These stay fixed as strengths change.
          <Box sx={{ my: 0.5 }}>
            Each equality marks a tie in cost between monomials of the same group character.
            Let x, y and z be the costs of C, D and E.
          </Box>
          {[a, b].map(line => {
            const i = (line.vertex + 1) % 3, j = (line.vertex + 2) % 3;
            const residue = BigInt(line.powers[i]) * BigInt(weights[i]) % BigInt(group.r);
            return <div key={line.id}>
              <strong>{line.id}</strong> · {cost(line, i)} = {cost(line, j)}
              <div>{line.powers[i]} × {weights[i]} ≡ {line.powers[j]} × {weights[j]} ≡ {String(residue)} (mod {group.r})</div>
            </div>;
          })}
        </Box>
      </Box>
    </Box>
  );
}


function Power({ index, n }: { index: number; n: bigint }) {
  return n === 0n ? null : <>{variables[index]}{n !== 1n && <sup>{String(n)}</sup>}</>;
}

function Result({ check }: { check: Check }) {
  const w = check.witness;
  if (w) return <>A cheaper substitute rules this pair out.{' '}
    <strong>{w.i + w.j === 0n ? '1' : <><Power index={w.x} n={w.i} /><Power index={w.y} n={w.j} /></>}</strong>
    {' '}has the same character as <strong><Power index={w.z} n={w.h} /></strong> and costs {w.cost} instead of {String(w.h)} when {variables[w.z]} costs 1.</>;
  if (check.kind === 'gap') return <>The power intervals do not overlap. Skip this pair.</>;
  if (check.kind === 'redundant') return <>This pair leaves {check.possibilities} possible values for {check.third}. Another pair determines all three fronts.</>;
  if (check.kind === 'compound') return <>This pair leaves {check.possibilities} choices for {check.third}. No pair determines all three fronts. {check.waiting
    ? 'Wait for the other comparisons.' : 'This last comparison closes one compound contact.'}</>;
  return <>{check.third ? 'This pair also determines ' + check.third + '.' : 'Both ties have minimum cost.'} Record one contact.</>;
}

export function PowerCheck({ check, lines, group, number }: { check: Check; lines: Lines; group: Input; number: number }) {
  return <Box sx={{ pl: 1, borderLeft: 2, borderColor: check.kind === 'pair' ? 'primary.main' : 'divider' }}>
    <Typography variant="caption" sx={{ fontWeight: 600 }}>
      Check {number} · {check.side === 'unit' ? 'Unit comparison' : check.side === 'high' ? 'High end' : 'Low end'}
      {check.edge && ' · carried by ' + check.edge}
      {check.retired > 0 && (' · ' + (check.retired === 1 ? 'one retired front' : 'two retired fronts'))}
    </Typography>
    <SharedPowers pair={check.pair} group={group} lines={lines} upper={check.upper} outside={check.kind === 'gap'} />
    <Typography variant="body2"><Result check={check} /></Typography>
    {check.nextEnd !== undefined && <Typography variant="caption" color="text.secondary">
      {check.nextEnd
        ? 'The ' + check.side + ' end is now ' + check.nextEnd.join(' / ') + '.'
        : 'This closes the interval.'}
    </Typography>}
  </Box>;
}

function SectorList({ sectors }: { sectors: Sector[] }) {
  return <Box component="details" sx={{ fontSize: 13, lineHeight: 1.6 }}>
    <Box component="summary" sx={{ cursor: 'pointer', color: 'primary.main', py: 0.25 }}>
      What the fronts determine
    </Box>
    Fix each pair of ratios. The counts show how many possibilities remain for the original fronts
    and for the full configuration.
    <Box component="table" sx={{ width: '100%', my: 0.5, '& th, & td': { textAlign: 'right', px: 0.25 },
      '& :is(th,td):first-of-type': { textAlign: 'left' } }}>
      <thead><tr><th>Fixed pair</th><th>Original</th><th>All characters</th></tr></thead>
      <tbody>{sectors.map(s => <tr key={s.pair.join()}>
        <td>{s.pair.join(' / ')}</td><td>{s.possibilities}</td><td>{s.index}</td>
      </tr>)}</tbody>
    </Box>
    A pair earns a contact if it determines the original fronts uniquely. If no pair suffices,
    the three fronts together earn one compound contact. A full corner requires a unique configuration across all characters.
  </Box>;
}

function contactLabel(contact: Contact) {
  if (contact.kind === 'boundary') return 'Boundary occurrence';
  if (contact.kind === 'compound') return 'Compound contact';
  return contact.sectors[0].index === '1' ? 'Pair · full corner' : 'Pair · extra walls in the full fan';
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
        {record.ageSource ? 'Check age ' + record.age + ' in the quotient' : 'How Knockout gets age ' + record.age}
      </Box>
      <Box sx={{ py: 0.5 }}>
        {record.ageSource === 'unit' && 'The TRAPS unit rule gives age 1. '}
        {record.ageSource === 'edge' && 'The original ray gives the primitive endpoint age before plotting. '}
        {record.ageSource === 'mark' && 'The matching mark supplied age ' + record.age + ' before plotting. '}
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

export function PairDetails({ record, lines, group, showPowers }: {
  record: PlottedPair; lines: Lines; group: Input; showPowers: boolean;
}) {
  return (
    <Box sx={{ minWidth: 0, overflowWrap: 'anywhere' }}>
      <Typography variant="body2" sx={{ fontWeight: 600 }}>
        {record.pair.join(' / ')} · ({record.point.join(', ')}) · age {record.age}
      </Typography>
      {record.contact && <Typography component="div" variant="caption" color="text.secondary">
        <strong>{record.seenAt === undefined ? 'New point'
          : record.seenAt === record.step ? 'Same point on this cut'
          : 'First seen at ' + stepLabel(record.seenAt)}</strong> · {record.ageSource === 'edge' ? 'Original endpoint · no cut' : contactLabel(record.contact)}
      </Typography>}
      {showPowers && record.pair.length >= 2 && (record.pair.length === 3
        ? <Box component="details" sx={{ fontSize: 13 }}>
            <Box component="summary" sx={{ cursor: 'pointer', color: 'primary.main', py: 0.25 }}>All three shared powers</Box>
            {record.contact?.sectors.map(s => <SharedPowers key={s.pair.join()} pair={s.pair} lines={lines} group={group} />)}
          </Box>
        : <SharedPowers pair={record.pair} lines={lines} group={group} />)}
      {record.contact && record.contact.sectors.length > 0 && <SectorList sectors={record.contact.sectors} />}
      <AgeCalculation record={record} />
    </Box>
  );
}
