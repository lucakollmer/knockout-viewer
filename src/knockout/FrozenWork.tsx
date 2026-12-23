import { useState } from 'react';
import Box from '@mui/material/Box';
import TextField from '@mui/material/TextField';
import { vertices } from './fans';
import type { FrozenCard, Target } from './frozenCards';
import type { FrozenState } from './frozen';
import type { PlottedState } from './plot';

export const mathStyle = {
  fontSize: 13, lineHeight: 1.58, overflowWrap: 'anywhere',
  '& p': { my: 0.6 }, '& details': { mt: 0.5 },
  '& summary': { cursor: 'pointer', color: 'primary.main', fontWeight: 600, py: 0.4 },
  '& table': { width: '100%', borderCollapse: 'collapse', fontSize: 13 },
  '& th, & td': { textAlign: 'left', borderBottom: 1, borderColor: 'divider', py: 0.5, pr: 1 },
  '& th': { fontWeight: 600, color: 'text.secondary' },
};
export const markName = (m: Target) => vertices[m.word] + ' · ' + (m.forward ? 't' : 'b') + ' = ' + m.value;

export function EdgeMath({ c }: { c: FrozenCard }) {
  const e = c.edge!;
  return <Box sx={{ pl: 1, borderLeft: 2, borderColor: 'primary.main', my: 0.75 }}>
    <strong>{c.id} reaches {e.side} · age {String(e.age)}</strong>
    <div>{`H = (${c.y} × ${c.t} + ${c.z} × ${c.b}) / ${c.origin.opposite} = ${e.H}`}</div>
    <div>{`Index = gcd(t, b, W) = gcd(${c.t}, ${c.b}, ${c.W}) = ${e.index}`}</div>
    <div>{`Primitive age = H / index = ${e.H} / ${e.index} = ${e.age}`}</div>
  </Box>;
}

function WordWork({ c, cards }: { c: FrozenCard; cards: FrozenCard[] }) {
  const word = cards.filter(r => r.i === c.i);
  const { x, y, z, W, origin: o, t, b, T, P, Q, d, e } = c;
  const { M, N, p, q } = o;
  return <details>
    <summary>Start from the original strengths</summary>
    <p>Read the three fans cyclically in the order C, D, E. A two-letter label separates consecutive fans.
      In each word start with 0, 1. For each strength c append c × current − previous.
      The final number is the determinant, including 1 for an empty word.</p>
    {Array.from(vertices, (name,i) => {
      const rows = cards.filter(r => r.i === i);
      return <div key={name}><b>{name}</b> · [{rows.map(r => String(r.c)).join(', ')}] · determinant {String(rows[0]?.origin.det ?? 1)}</div>;
    })}
    <p>{`Divide the three determinants by their gcd ${o.common}. In the order of this fan, the next and the previous, the indices are ${o.opposite}, M = ${M}, N = ${N}. The period W = N × (next determinant) = ${N} × ${o.nextDet} = ${W}.`}</p>
    <p>Walk from the left with 0, M to get t. Walk back from the right with 0, N to get b.
      Use the original strengths in the direction of travel. Keep their values when rows disappear.</p>
    <Box sx={{ maxHeight: 220, overflow: 'auto' }}>
      <table aria-label="Original word counters"><thead><tr><th>Ray</th><th>c</th><th>t</th><th>b</th><th>T</th></tr></thead>
        <tbody>{word.map(r => <tr key={r.id} style={{ fontWeight: c.id === r.id ? 750 : 400 }}>
          <td>{r.id}</td>{[r.c,r.t,r.b,r.T].map((v,i) => <td key={i}>{String(v)}</td>)}
        </tr>)}</tbody>
      </table>
    </Box>
    <p>{`Use successive differences. P = ${t} − ${t-P} = ${P} and Q = ${b+Q} − ${b} = ${Q}.`}</p>
    <p>{`Divide each block size by the gcd of the order and the other two characters. The resulting masses in this cyclic order are x = ${x}, y = ${y}, z = ${z}.`}</p>
    <details>
      <summary>Derive the two starting heights</summary>
      <p>{`Choose u₀, v₀ with u₀N + v₀M = 1 and 0 ≤ u₀ < M. Here u₀ = ${p} and v₀ = ${q}.`}</p>
      <p>Walk the word in each direction twice, first from 0, 1 and then from −1, 0. Call the sequences u and v.
        At position h from the left use u × left separator strength − v × z for the left input.
        From the right use position {word.length+1} − h and the right separator strength with y.
        Number the start of each sequence 0. Take u₀ × right input + v₀ × left input modulo x.</p>
      {o.bases.map(([a,b],i) => <div key={i}>{`${i ? 'T₁' : 'G'} = (${p} × ${a} + ${q} × ${b}) mod ${x} = ${i ? o.T : o.G}`}</div>)}
      <p>{`Continue the same recurrence from G, T₁ without reducing again. At ${c.id} this gives T = ${T}.`}</p>
      <div>{`δ = (z − M × G) / x = (${z} − ${M} × ${o.G}) / ${x} = ${d}`}</div>
      <div>{`ε = (N × (${o.det} × ${o.T} − ${word[0].b/N} × ${o.G}) − ${y}) / ${x} = ${e}`}</div>
      <p>Inside the brackets use the last and penultimate values of u from the right, multiplied by T₁ and G respectively.</p>
    </details>
  </details>;
}

function ColumnWork({ c }: { c: FrozenCard }) {
  const { t, b, d, e, P, Q, x, T, W, win: w } = c;
  const { A, B } = w;
  const length = b*A.L+t*A.R;
  return <details>
    <summary>Work out the winning column · {w.trace.length-2} addition groups</summary>
    <p>A column lists width, height and margins L, R. Start with a lower column A and an upper column B.
      The goal is the steepest clear column of positive span with width strictly below W. Keep the first on a tie.</p>
    <div>{`D = bP + tQ = ${b} × ${P} + ${t} × ${Q} = ${w.D}`}</div>
    <div>{`j = floor((bδ − tε) / D) = floor((${b} × ${d} − ${t} × ${e}) / ${w.D}) = ${w.j}`}</div>
    <div>{`A = (1, T + jx, Pj − δ, Qj + ε) = (1, ${T+w.j*x}, ${P*w.j-d}, ${Q*w.j+e})`}</div>
    <div>{`B = (0, x, P, Q) = (0, ${x}, ${P}, ${Q})`}</div>
    <p>{`For the starting columns and each sum put R in 1…${b}. Subtract k × ${b} from R and add k × ${t} to L. Here k = floor((R − 1) / ${b}).`}</p>
    <p>Add A and B. If the adjusted L is positive, the sum is blocked and replaces B. Otherwise replace A.
      A multiplier combines successive additions with the same outcome. The table gives the adjusted values.</p>
    <Box sx={{ overflow: 'auto', maxHeight: 260 }}>
      <table aria-label="Column calculation"><thead><tr><th>Replace</th><th>k</th><th>Width</th><th>Height</th><th>L</th><th>R</th></tr></thead>
        <tbody>{w.trace.map(({ column: a, copies, lower, shift },i) => {
          const label = lower ? 'A' : 'B', term = lower ? 'B' : 'A';
          return <tr key={i}><td>{i < 2 ? label : label + ' + ' + (copies === 1n ? '' : copies.toString()) + term + ' → ' + label}</td>
            {[shift,a.width,a.height,a.L,a.R].map((v,j) => <td key={j}>{String(v)}</td>)}</tr>;
        })}</tbody>
      </table>
    </Box>
    <p>{`Span(A) = bL + tR = ${b} × ${A.L} + ${t} × ${A.R} = ${length}. `}
      {A.width+B.width >= W ? `The next width ${A.width+B.width} reaches or exceeds W = ${W}.`
        : A.L === 0n ? 'The span is nonnegative and L has reached zero.'
        : A.R === b ? 'The span is nonnegative and R has reached b.'
        : `The span is nonnegative and the next span ${length+b*B.L+t*B.R} exceeds tb = ${t*b}.`}
      {' '}{w.width ? 'Stop and keep A.' : 'Stop. A needs positive span and width below W, so set the winning width to zero.'}</p>
  </details>;
}

export function MarkMath({ c }: { c: FrozenCard }) {
  const { win: w, t, b } = c;
  if (!w.width) return <><p>The winning width is zero. This original ray reaches the opposite edge and sends no ordinary mark.</p>
    <EdgeMath c={c} /></>;
  return <>
    <p>{`Width w = ${w.width}, height α = ${w.age}, margins (L, R) = (${w.L}, ${w.R}). Reduce the two ends separately.`}</p>
    <div>{`p/f = −L/t = ${-w.L}/${t} = ${w.p}/${w.f}`}</div>
    <div>{`q/g = R/b = ${w.R}/${b} = ${w.q}/${w.g}`}</div>
    <div>{`d = fq − gp = ${w.f} × ${w.q} − ${w.g} × ${w.p} = ${w.cross}`}</div>
    <p>{`Next if g ≤ d ≤ f. Previous if f ≤ d ≤ g. Here (f, g, d) = (${w.f}, ${w.g}, ${w.cross}).`}</p>
    {c.targets.map(m => <div key={m.word}><b>{m.forward ? 'Next' : 'Previous'} · {vertices[m.word]}</b>
      {` · ${m.forward ? 't = g' : 'b = f'} × w = ${m.forward ? w.g : w.f} × ${w.width} = ${m.value} · age ${w.age}`}</div>)}
    {!c.targets.length && <p>Neither inequality holds. This ray can still receive a mark. Its positive width rules out an edge endpoint.</p>}
  </>;
}

export function Worksheet({ data, live }: { data: FrozenState; live: PlottedState['frame']['strengths'] }) {
  const [manual, setManual] = useState('');
  const { cut, cards, next } = data;
  const chosen = next.find(m => m.key === data.selected);
  const suggested = cut?.probe?.from ?? chosen?.probe?.from ?? data.extra[0]?.pair[0]
    ?? data.third?.from ?? cards[0]?.id;
  const c = cards.find(r => r.id === (manual || suggested));
  if (!c) return null;
  return <Box sx={{ ...mathStyle, borderTop: 1, borderColor: 'divider', mt: 1.25, pt: 1.25 }}>
    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap', justifyContent: 'space-between' }}>
      <strong>Calculate a ray by hand</strong>
      <TextField select size="small" label="Original ray" value={manual} slotProps={{ select: { native: true } }}
        onChange={e => setManual(e.target.value)}>
        <option value="">Follow step · {suggested}</option>
        {cards.map(r => <option key={r.id} value={r.id}>{r.id}</option>)}
      </TextField>
    </Box>
    <p><b>{c.id}</b> · {live.some(([id]) => id === c.id) ? 'live' : 'retired'}
      {` · original strength ${c.c} · t = ${c.t} · b = ${c.b} · W = ${c.W}`}</p>
    <WordWork c={c} cards={cards} />
    <ColumnWork c={c} />
    <MarkMath c={c} />
  </Box>;
}
