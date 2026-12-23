import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import { vertices } from './fans';
import { markName, mathStyle, EdgeMath } from './FrozenWork';
import type { FrozenState, Move } from './frozen';
import type { PlottedState } from './plot';
import { stepLabel } from './history';
import type { Schedule } from './schedule';

function ThirdName({ data }: { data: FrozenState }) {
  const z = data.third;
  if (!z) return null;
  const { win: w, b, t } = data.cards.find(r => r.id === z.from)!;
  const Z = data.cards.find(r => r.id === z.name);
  return <details>
    <summary>{z.hit ? 'Why ' + z.name + ' also meets here' : 'Check for a third ray'}</summary>
    <p>Use the issuing end {z.from}. Search the original {vertices[z.word]} word, including retired rays.
      A third name identifies this meeting and never creates another cut.</p>
    <div>{z.forward
      ? `(t, b) = (bd/g, fw) = (${b} × ${w.cross}/${w.g}, ${w.f} × ${w.width})`
      : `(t, b) = (gw, td/f) = (${w.g} × ${w.width}, ${t} × ${w.cross}/${w.f})`}</div>
    <p>{`Look for (${z.t}, ${z.b}). `}{!Z ? 'There is no such row.' : z.forced
      ? `${Z.id} is forced because the smaller denominator equals d = ${w.cross}.`
      : `Require width ${z.forward ? 't/f' : 'b/g'} = ${z.width} and height ${w.age}. ${Z.id} gives (${Z.win.width}, ${Z.win.age}), so it ${z.hit ? 'matches' : 'does not match'}.`}</p>
    {z.hit && <p>{z.compound
      ? `${z.u} does not divide ${z.v}. Keep all three names as one compound contact.`
      : `${z.u} divides ${z.v}. The pair already identifies the contact.`}</p>}
  </details>;
}

function CurrentCut({ data }: { data: FrozenState }) {
  const c = data.cut;
  if (!c) return <Box>
    <b>Step 1 · Prepare the circle</b>
    <p>Write each fan’s strengths in order, with EC, CD and DE separating the words. Use the worksheet under the triangle
      to calculate the counters and marks once. You can leave the marks until TRAPS runs out.</p>
  </Box>;
  const p = c.probe, u = c.unit;
  return <Box>
    <b>{u ? (u.boundary ? 'Boundary unit' : 'Ordinary unit') : 'Shortest interval'} · {c.left} → {c.inside.join(' → ')} → {c.right}</b>
    {u && <>
      <p>{u.id} had strength 1. {u.boundary
        ? 'Exactly one neighbour is a side. Subtract 1 from each neighbour. Record the ray at age 1, even if this endpoint appeared before.'
        : 'The two neighbours are in different fans and pass the order test. Subtract each incident link from its neighbour. Both must stay positive.'}</p>
      <div>{`Join ${c.left} to ${c.right} with link ${u.a} × ${u.b} = ${u.a*u.b}. Age = 1.`}</div>
    </>}
    {p && <>
      <p>{p.from} asks for <b>{markName(p.target)}</b>. On the original word that counter belongs to {p.to}.
        Before the cut {p.from} sat between {p.prev} and {p.next}. The target lay strictly beyond both adjacent gaps.</p>
      <p>The two ways round from {p.from} contained {p.distances!.join(' and ')} rows.
        The shortest eligible interval had {c.inside.length} inside. Retire <b>{c.inside.join(', ')}</b> together.
        Keep {c.left} and {c.right}. They are now neighbours, so this mark closes.</p>
      <p><b>Age {String(c.age)}</b> is the winning height at {p.from}. The number of retired rows has no effect on age.</p>
    </>}
    <ThirdName data={data} />
  </Box>;
}

function Candidate({ m }: { m: Move }) {
  const u = m.unit;
  if (u) return <>{u.left} {String(u.x)} − {String(u.a)} → {String(u.x-u.a)} · {u.right} {String(u.y)} − {String(u.b)} → {String(u.y-u.b)}</>;
  return <>Remove {m.inside.join(', ')} · {m.probe!.from} seeks {markName(m.probe!.target)} · age {String(m.age)}</>;
}

function Tests({ state, data }: { state: PlottedState; data: FrozenState }) {
  const { stop, probes, units } = data;
  const live = state.frame.strengths;
  return <>
    {data.links.length > 0 && <details>
      <summary>Check every strength and link</summary>
      <p>The last row links back to the first. An ordinary ray contributes 1 on each side.
        At the separator XY use the effective mass of Y on the left and X on the right.
        Multiply adjacent contributions for the original link. A unit cut replaces its two links by the product of the two losses.</p>
      <p>Only strength 1 qualifies. Exclude two sides, two neighbours from one fan, and the orders C then E or D then C.
        With three rows only a boundary unit qualifies. Both neighbours must have more strength than they lose.</p>
      <Box sx={{ overflow: 'auto', maxHeight: 300 }}>
        <table aria-label="TRAPS checks">
          <thead><tr><th>Row</th><th>Strength</th><th>Link →</th><th>Test</th></tr></thead>
          <tbody>{live.map(([id,z],i) => {
            const u = units.find(a => a.id === id);
            return <tr key={id}><td>{id}</td><td>{z}</td><td>{String(data.links[i])}</td>
              <td>{!u ? live.length < 3 ? 'Too few rows' : 'Skip' : <>
                {u.left} · {u.right}<br />{u.reason ?? (u.boundary ? 'Boundary unit' : 'Ordinary unit')}
                {(!u.reason || u.x <= u.a || u.y <= u.b) && <div>{`${u.x} − ${u.a}, ${u.y} − ${u.b}`}</div>}
              </>}</td></tr>;
          })}</tbody>
        </table>
      </Box>
    </details>}
    {stop !== undefined && <details>
      <summary>Test all marks · {probes.filter(p => p.open).length} open of {probes.length}</summary>
      <p>Ignore the two gaps up to and including the immediate neighbours of the issuing ray.
        Its original target must lie strictly in the remaining interval. Check both ways round for every open target.
        Count intervening live rows only. Two requests for one directed interval give one choice.</p>
      <Box sx={{ maxHeight: 325, overflow: 'auto' }}>
        <table aria-label="Frozen mark checks"><thead><tr><th>From</th><th>Counter</th><th>Target</th><th>Inside</th></tr></thead>
          <tbody>{probes.map(p => <tr key={p.from+p.target.word}>
            <td>{p.from}</td><td>{markName(p.target)}</td><td>{p.to ?? 'No row'}</td>
            <td>{p.open ? p.distances!.join(' / ') : 'Closed'}</td>
          </tr>)}</tbody>
        </table>
      </Box>
      {!probes.length && <p>No live row issues a mark.</p>}
      <p>With at most three rows or fewer than two ordinary fans, no nonadjacent match is possible.</p>
    </details>}
  </>;
}

function ByHand({ data, step }: { data: FrozenState; step: number }) {
  const { cards, stop } = data;
  let raw = 0n, groups = 0, issuers = 0, marks = 0;
  for (const c of cards) {
    groups += c.win.trace.length - 2;
    for (const a of c.win.trace) raw += a.copies;
    marks += c.targets.length;
    if (c.targets.length) issuers++;
  }
  return <details>
    <summary>How much work by hand?</summary>
    <p><b>Prepare once.</b> This group has {cards.length} original rays and three separators.
      Computing all the winning columns takes {String(raw)} column additions, shown in {groups} groups of identical decisions.
      This count excludes the starting recurrences, reductions and comparisons. The worksheet shows each calculation.</p>
    <p><b>Write down the marks.</b> {issuers} rays issue {marks} marks in the initial words.
      Write each destination counter and height beside the issuing ray. A mark can close during TRAPS.
      Keep the original sheets for checking other names and endpoints.</p>
    <p><b>Work so far.</b> {stop ?? step} TRAPS cuts and {stop === undefined ? 0 : step-stop} interval cuts.
      TRAPS changes two strengths and one link per cut. Afterwards cross out the inside of the shortest interval,
      join the ends and check the new neighbours. The counters and marks never change.</p>
    <p>Next takes the selected legal move. No manual decision is required. Choosing a different button
      lets you try another legal order. Back revisits a choice and Clear choices restores the schedule.</p>
    <Box sx={{ '& a': { color: 'primary.main' } }}>
      Try <a href="?view=knockout&algorithm=Stage6L&group=7:18:5:1:1:1:3:10&step=2">two equal intervals</a>
      {' · '}<a href="?view=knockout&algorithm=Stage6L&group=4:24:2:1:1:8:1:7&step=4">an extra edge endpoint</a>
      {' · '}<a href="?view=knockout&algorithm=Stage6L&group=6:131:4:1:1:74:12:85&step=21">a three-row cut</a>
    </Box>
  </details>;
}

export function FrozenPanel({ state, schedule, disabled, choose, runUnits }: {
  state: PlottedState; schedule: Schedule; disabled: boolean; choose: (k: string) => void; runUnits: () => void;
}) {
  const data = state.frame.frozen!;
  const { stop, next, selected } = data;
  const live = state.frame.strengths, posted = stop === undefined;
  const marked = new Set(next.find(m => m.key === selected)?.inside);
  const size = next[0]?.inside.length;
  return <Box sx={mathStyle}>
    <ByHand data={data} step={state.step} />
    <Box sx={{ borderTop: 1, borderColor: 'divider', mt: 1, pt: 1 }}>
      <b>{!next.length ? 'Step 2 complete' : posted ? 'Next · TRAPS' : 'Next · Frozen marks'}</b>
      {stop === state.step && <div>{!stop ? 'No initial unit qualifies.' : 'TRAPS has exhausted its units.'} Read the original edge endpoints now.</div>}
      {posted && <p>Choose any eligible unit. Next takes the highlighted one. Run TRAPS stops as soon as no unit qualifies.</p>}
      {!posted && !!next.length && <p>Keep the original counters fixed. The minimum is <b>{size} intervening {size === 1 ? 'row' : 'rows'}</b>.
        Each button follows the circle from its first label to its second.</p>}
      {!next.length && <p>No open mark remains. Keep all {live.length} surviving rows. No silent contraction is needed.
        Boundary positions beyond the original rays belong to Step 3.</p>}
      {next.length > 0 && <Box sx={{ maxHeight: 212, overflowY: 'auto', mt: 0.5 }}>
        {next.map(m => <Box key={m.key} sx={{ display: 'flex', gap: 1, alignItems: 'center', py: 0.375 }}>
          <Button size="small" variant={m.key === selected ? 'contained' : 'outlined'} disabled={disabled}
            aria-label={m.unit ? 'Cut ' + m.key : 'Take ' + m.left + ' to ' + m.right}
            disableElevation sx={{ minWidth: m.unit ? 52 : 94, whiteSpace: 'nowrap', textTransform: 'none', flexShrink: 0 }}
            onClick={() => choose(m.key)}>{m.unit ? m.key : m.left + ' → ' + m.right}</Button>
          <span><Candidate m={m} /></span>
        </Box>)}
      </Box>}
      {posted && <Button onClick={runUnits} variant="outlined" size="small" sx={{ mt: 0.75 }} disabled={disabled}>Run TRAPS</Button>}
      {next.length > 1 && <div>{schedule === 'power' ? 'Largest power compares the shared powers of eligible endpoints.' :
        schedule === 'random:713' ? 'The seeded draw chooses among these ties.' : 'First and Last follow the displayed order.'} You can choose another tie.</div>}
    </Box>
    <Box sx={{ mt: 1.25 }}>
      <b>Live circle · {live.length} rows</b>
      <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.4, my: 0.5, maxHeight: 124, overflowY: 'auto' }}>
        {live.map(([id]) => <Box component="span" key={id} sx={{ bgcolor: marked.has(id) ? 'primary.main' : 'action.hover',
          color: marked.has(id) ? 'primary.contrastText' : 'text.primary', borderRadius: 0.75, px: 0.65 }}>{id}</Box>)}
      </Box>
      {next.length > 0 && <div>Highlighted rows leave on Next. The last row links back to the first.</div>}
      <Tests state={state} data={data} />
    </Box>
    <Box sx={{ borderTop: 1, borderColor: 'divider', mt: 1.25, pt: 1.25 }}>
      <CurrentCut data={data} />
    </Box>
  </Box>;
}

export function EdgeReview({ state }: { state: PlottedState }) {
  const f = state.frame.frozen!;
  const edges = f.cards.filter(c => c.edge);
  const hits = state.ledger.filter(r => r.contact?.kind === 'boundary');
  if (f.stop === undefined) return null;
  return <Box sx={{ ...mathStyle, borderTop: 1, borderColor: 'divider', mt: 1, pt: 1 }}>
    <b>Edge check · {f.stop ? 'after ' + stepLabel(f.stop) : 'before the first cut'}</b>
    <p>{hits.length} boundary {hits.length === 1 ? 'cut' : 'cuts'} · {edges.length} visible {edges.length === 1 ? 'endpoint' : 'endpoints'} · {f.extra.length} found without a cut</p>
    {!!edges.length && <>
      <Box sx={{ maxHeight: 220, overflowY: 'auto' }}>
        <table aria-label="Original endpoints"><thead><tr><th>Ray</th><th>Edge</th><th>Age</th><th>Recorded at</th></tr></thead>
          <tbody>{edges.map(c => {
            const steps = hits.filter(r => r.pair[0] === c.id).map(r => stepLabel(r.step));
            return <tr key={c.id}><td>{c.id}</td><td>{c.edge!.side}</td><td>{String(c.edge!.age)}</td>
              <td>{steps.join(', ') || <b>Edge check only</b>}</td></tr>;
          })}</tbody>
        </table>
      </Box>
      <details><summary>Calculate endpoint ages</summary>
        <p>A winning width of zero means that the original ray reaches the edge. Use the two other masses y, z,
          the counters t, b and the opposite index N. Compute H = (yt + zb) / N, then divide by the common factor of t, b and W.</p>
        {edges.map(c => <EdgeMath key={c.id} c={c} />)}
      </details>
    </>}
    <p>Read each original endpoint once, even if two cuts reached it. No strength changes here.
      Step 3 covers lattice positions no original ray reaches. They are excluded from this check.</p>
  </Box>;
}
