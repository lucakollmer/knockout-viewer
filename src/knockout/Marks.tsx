import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Typography from '@mui/material/Typography';
import type { SplitFrame, Trial } from './splitCycle';
import type { Column, SplitChange } from './history';
import { stepLabel } from './history';

const row = { display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 0.75 } as const;
const details = { fontSize: 13, lineHeight: 1.55, minWidth: 0, overflowWrap: 'anywhere',
  '& summary': { color: 'primary.main', cursor: 'pointer', py: 0.3 }, '& p': { my: 0.6 } } as const;
const pair = (a: bigint, b: bigint) => '(' + a + ', ' + b + ')';
const dest = (id: string, dir: number) => 'CDE'[('CDE'.indexOf(id[0]) + dir + 3) % 3];

export function SplitGuide() {
  return <Box component="details" sx={details}>
    <summary>How to read Stage 6I</summary>
    <p>TRAPS takes eligible unit pivots first. Run TRAPS jumps to the first table with no eligible unit.
      Then choose any matching mark. A silent cut removes one certified ray or separator without recording a contact.</p>
    <p>Each request splits the ray’s starting strength times J into left and right integers.
      J is the required pivot height. K is the integer on the side facing the pivot.
      A mark fits when the pivot height H equals J and the link across the pivot has height K.
      One issuing ray is enough. Two pivots of the same strength can have different eligibility.</p>
    <p>Each cut replaces only the touched side by (H × K − J × far link) / near link.
      A cut can make another mark fit. A half mark shares a meeting with the other end.
      The outstanding count excludes boundary contacts. It can reach zero before cleanup ends.</p>
    <p>After TRAPS, a ray’s strength is its mass times its height divided by the two adjacent link
      heights. On a cut it loses (mass × far link) / (near link × H). The near link is the one
      between that ray and the pivot. The far link is across the pivot.</p>
    <p>Select a strength cell to inspect a ray’s split, indices and conditional age. The points
      on the triangle use the age already recorded by the worker.</p>
    <p>Try <a href="?view=knockout&algorithm=Stage6I&group=6:131:4:1:1:74:12:85&step=11">order 131 at the stop</a>
      {' · '}<a href="?view=knockout&algorithm=Stage6I&group=9:42:7:1:1:1:17:18&step=2">order 42</a>
      {' · '}<a href="?view=knockout&algorithm=Stage6I&group=7:18:5:1:1:1:3:10&step=2">silent restart</a>.</p>
  </Box>;
}

function TrialDetails({ trial: t }: { trial: Trial }) {
  return <Box sx={{ fontSize: 13, lineHeight: 1.5 }}>
    <Box component="div" sx={{ fontWeight: 600 }}>
      {t.ends[0]} · {t.pivot} · {t.ends[1]} <Box component="span" sx={{ fontWeight: 400, color: 'text.secondary' }}>
        · strength {t.strength} · links {t.links.map(String).join(' / ')} · H = {String(t.H)}
      </Box>
    </Box>
    {t.signals.map(s => <Box key={s.issuer} sx={{ color: s.match ? 'primary.main' : 'text.secondary' }}>
      {s.issuer} {s.side} · {s.match ? pair(s.J, s.K) + ' matches' : 'needs ' + pair(s.J, s.K) + ' · actual ' + pair(t.H, s.far)}
      {s.match ? ' · age ' + s.age + (s.half ? ' · half mark' : '') : ' · waiting'}
    </Box>)}
    {!t.signals.length && !t.boundary && t.tier !== 'silent' &&
      <Box sx={{ color: 'text.secondary' }}>Neither end has a mark for this meeting.</Box>}
  </Box>;
}

type NextProps = { split: SplitFrame; disabled: boolean; choose: (pivot: string) => void; runUnits: () => void };
export function NextMarks({ split, disabled, choose, runUnits }: NextProps) {
  const { remaining, total, next, selected, waiting, unlocked } = split;
  const units = next[0]?.tier === 'unit', silent = next[0]?.tier === 'silent';
  const nextTrial = next.find(t => t.pivot === selected);
  return <Box sx={{ ...details, '& a': { color: 'primary.main' } }}>
    <Box sx={{ ...row, justifyContent: 'space-between', pt: 0.6 }}>
      <strong>{remaining} of {total} ordinary meetings left</strong>
      {next.length > 0 && <Box component="span" sx={{ color: 'text.secondary' }}>
        {units ? 'TRAPS' : 'TRAPS exhausted'}
      </Box>}
    </Box>
    <Box sx={{ borderTop: 1, borderColor: 'divider', mt: 1, pt: 1 }}>
      {nextTrial ? <>
        <Box sx={{ ...row, justifyContent: 'space-between' }}>
          <strong>{units ? 'Unit pivots' : silent ? 'Silent cuts' : 'Matching pivots'}</strong>
          {units && <Button size="small" variant="outlined" disabled={disabled} onClick={runUnits}
            sx={{ textTransform: 'none' }}>Run TRAPS</Button>}
        </Box>
        <Box sx={{ ...row, my: 0.6 }}>
          {next.map(t => <Button key={t.pivot} size="small" variant={t.pivot === selected ? 'contained' : 'outlined'}
            disableElevation disabled={disabled} aria-label={'Cut ' + t.pivot + ' next'}
            onClick={() => choose(t.pivot)} sx={{ minWidth: 46, minHeight: 34, textTransform: 'none' }}>
            {t.pivot}
          </Button>)}
        </Box>
        <Box sx={{ color: 'text.secondary' }}>
          Next cuts {selected}. {next.length > 1 ? 'Pick any listed pivot to cut it now.' : ''}
        </Box>
        {!!unlocked.length && !units && <Box sx={{ color: 'primary.main', fontWeight: 600 }}>
          Newly eligible · {unlocked.join(', ')}
        </Box>}
        {!units && !silent && <Box sx={{ mt: 0.8 }}>
          <strong>Required (J, K) vs actual (H, far link)</strong>
          {next.map(t => <Box key={t.pivot} sx={{ mt: 0.75 }}>
            <TrialDetails trial={t} />
            {unlocked.includes(t.pivot) && t.signals.filter(s => s.match).map(s => {
              const u = split.updates.find(v => v.issuer === s.issuer && v.to === s.to && v.side === s.side && !v.paid);
              if (!u || u.K === u.next) return null;
              return <Box key={s.issuer} sx={{ fontWeight: 600 }}>
                {split.cut!.pivot} changed {s.issuer} {s.side} from {String(u.K)} to {String(u.next)}.
              </Box>;
            })}
          </Box>)}
        </Box>}
        {silent && <p>{remaining ? 'No mark fits yet. Remove one safe end and try again.'
          : 'All ordinary meetings are recorded. Only silent cleanup remains.'}</p>}
        {!!waiting.length && <details>
          <summary>Other pivot trials ({waiting.length})</summary>
          {units && <p>Matching marks wait while TRAPS has a move.</p>}
          {waiting.map(t => <Box key={t.pivot} sx={{ my: 0.5 }}><TrialDetails trial={t} /></Box>)}
        </details>}
      </> : <strong>Stopped · no further eligible cut</strong>}
      <SplitGuide />
    </Box>
  </Box>;
}

export function MarkUpdate({ split }: { split: SplitFrame }) {
  const { cut: t, updates } = split;
  if (!t) return null;
  return <Box sx={{ ...details, borderTop: 1, borderColor: 'divider', pt: 1, mt: 1 }}>
    <Box sx={{ ...row, justifyContent: 'space-between', mb: 0.5 }}>
      <strong>{t.tier === 'unit' ? 'TRAPS unit' : t.tier === 'silent' ? 'Silent cut'
        : t.tier === 'common' ? 'Common arc' : 'Complementary arc'} · {t.pivot}</strong>
    </Box>
    <TrialDetails trial={t} />
    {updates.length > 0 && <Box sx={{ mt: 0.75 }}>
      <strong>Updated halves</strong>
      <Box sx={{ display: 'grid', gap: 0.75, gridTemplateColumns: 'repeat(auto-fit, minmax(min(230px, 100%), 1fr))' }}>
        {updates.map(u => <Box key={u.issuer + u.to} sx={{ pl: 1, mt: 0.5, borderLeft: 2,
          borderColor: u.paid ? 'primary.main' : 'divider', overflowWrap: 'anywhere' }}>
          <strong>{u.issuer} {u.side}</strong> · toward {u.to} · {String(u.K)} → {String(u.next)}
          {u.paid && ' · paid'}
          <Box sx={{ color: 'text.secondary' }}>
            ({String(t.H)} × {String(u.K)} − {String(u.J)} × {String(u.far)}) / {String(u.near)} = {String(u.next)}
          </Box>
        </Box>)}
      </Box>
    </Box>}
  </Box>;
}

export function splitAt(column: Column, step: number) {
  const rows = column.splits;
  if (!rows?.length) return;
  let i = 0, n = rows.length;
  while (i + 1 < n) {
    const k = (i + n) >>> 1;
    if (rows[k].step <= step) i = k;
    else n = k;
  }
  return rows[i];
}
export function splitLabel(s?: SplitChange) {
  return s?.split.marks.filter(m => !m.spent).map(m => String(m.left) + ' | ' + m.right).join(' · ') || '';
}

export function MarkDetails({ column, step, active, close }: {
  column: Column; step: number; active: boolean; close: () => void;
}) {
  const state = splitAt(column, step);
  if (!state) return null;
  const { id, split: s } = state;
  const { f, g, d, age, width, marks } = s;
  return <Box role="region" aria-label="Ray details" sx={{ ...details, borderTop: 1, borderColor: 'divider', px: 1.5, py: 1 }}>
    <Box sx={{ ...row, justifyContent: 'space-between' }}>
      <strong>{id} · {stepLabel(step)}{!active && ' · removed'}</strong>
      <Button size="small" onClick={close}>Close</Button>
    </Box>
    {active && <div>Link heights {pair(state.left,state.right)} · pivot height {String(state.H)}
      {' · mass ' + state.mass}</div>}
    {!age ? <div>No positive mark column.</div> :
      <div>First maximum at width {String(width)} · height {String(age)} · (f, g, d) = ({[f,g,d].map(String).join(', ')})</div>}
    <div>For a positive mark column, send right if g ≤ d ≤ f. Send left if f ≤ d ≤ g. A ray can receive a meeting without sending a mark.</div>
    {active && !marks.length && <div>No outgoing marks.</div>}
    {active && marks.map((m,k) => {
      const initial = column.splits![0].split.marks[k];
      return <Box key={m.direction} sx={{ mt: 0.75 }}>
        <strong>Toward {dest(id,m.direction)} · {m.spent ? 'paid' : m.half ? 'half mark' : 'open mark'}</strong>
        {' · J = ' + m.J + ' · conditional age ' + m.age}
        <div>Initial split {String(initial.left)} + {String(initial.right)} = {column.changes[0][1]} × {String(m.J)}
          {!m.spent && ' · live left | right = ' + m.left + ' | ' + m.right}</div>
      </Box>;
    })}
    <Typography variant="caption" color="text.secondary">
      The first maximum supplies age when a mark pays. J is age times g for a right request, or age times f for a left request.
    </Typography>
  </Box>;
}
