import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import LinearProgress from '@mui/material/LinearProgress';
import Stack from '@mui/material/Stack';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import type { GroupRow } from '../groupMath';
import { FrozenPanel, EdgeReview } from './FrozenPanel';
import { Worksheet } from './FrozenWork';
import Diagram from './Diagram';
import { stepLabel } from './history';
import { plotState, type PlottedState } from './plot';
import { PairDetails, PowerCheck, SharedPowers } from './PairDetails';
import { MarkUpdate, NextMarks } from './Marks';
import StrengthTable from './StrengthTable';
import { type Algorithm, type Schedule, schedules } from './schedule';
import type { Command, Line, Reply, State } from './run';

const orders: Record<Schedule, string> = {
  first: 'First', last: 'Last', power: 'Largest power', 'round-robin': 'Round robin', 'random:713': 'Random · seed 713',
};
const horizontal = { display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 1 } as const;
const divider = { borderBottom: 1, borderColor: 'divider' } as const;

function count(n: number, label: string) { return n + ' ' + label + (n === 1 ? '' : 's'); }

function Totals({ state, algorithm }: { state: PlottedState; algorithm: Algorithm }) {
  const { cuts, ledger } = state;
  const points = new Set(ledger.map(p => p.point.join())).size;
  if (algorithm === 'Stage6L') {
    const boundary = ledger.filter(p => p.contact?.kind === 'boundary').length;
    return <Box sx={{ fontSize: 13, lineHeight: 1.65 }}>
      <strong>{count(cuts, 'cut')} · {count(points + state.observed.length, 'distinct point')}</strong>
      <Box sx={{ color: 'text.secondary' }}>
        {ledger.length-boundary} ordinary · {boundary} boundary · {count(state.observed.length, 'additional endpoint')}
      </Box>
    </Box>;
  }
  if (algorithm !== 'Stage5' && algorithm !== 'Stage6I') return <Typography variant="caption" color="text.secondary">
    {count(cuts, algorithm === 'SPK1' ? 'cancellation' : 'cut')} · {count(ledger.length, 'pair')} · {count(points, 'distinct point')}
  </Typography>;
  const boundary = ledger.filter(p => p.contact?.kind === 'boundary').length;
  const compound = ledger.filter(p => p.contact?.kind === 'compound').length;
  const full = ledger.filter(p => p.contact?.kind === 'pair' && p.contact.sectors[0].index === '1').length;
  return <Box sx={{ fontSize: 13, lineHeight: 1.65 }}>
    <strong>{count(cuts, 'cut')} · {count(ledger.length, 'contact')} · {count(points, 'distinct point')}</strong>
    <Box sx={{ color: 'text.secondary' }}>
      {count(ledger.length - compound - boundary, 'pair')} · {compound} compound · {boundary} boundary
      {' · '}{count(full, 'full corner')}
    </Box>
  </Box>;
}

function StageGuide({ state }: { state: PlottedState }) {
  const { frame } = state;
  return <Box component="details" sx={{ fontSize: 13, lineHeight: 1.55,
    '& p': { my: 0.6 }, '& summary': { color: 'primary.main', cursor: 'pointer' } }}>
    <summary>How to read Stage 5</summary>
    <p>A cut removes one label. It can record zero, one or two contacts. Several contacts can share a point.</p>
    <p>Unit cuts preserve integral strengths. If they run out with at least four labels and two fan origins left,
      the full equations restore the strengths and allow fractions.</p>
    <p>Each full cut checks up to two pairs from the ends of the original power intervals. A pair becomes
      eligible when one front has been cut or the two are neighbours. High and low refer to the shared powers.</p>
    <p>At the high end, cross off the larger power. At the low end, cross off the front whose next higher
      power comes first. Cross off both on a tie. This advances the interval even if the pair gives no contact.</p>
    <p>In Strength history the numbers mark the pairs checked during a cut. The small powers below the strengths
      show what remains afterwards. A ray can lose its strength and still have a power to compare.
      Select its cell to see the opposite interval and the edge carrying it.</p>
    <p>First and Last choose both pivots and interval ends in the indicated order. Largest power chooses the
      largest shared exponent at a pivot, breaking ties and taking ends in first order. Random draws both choices.</p>
    <p>A contact records enough ratios to determine all original fronts at that point. A pair with a unique
      configuration across all characters is also a full corner. Repeated boundary occurrences are counted separately.</p>
    <p>The interval bound is an upper limit on the remaining end comparisons. It can reach zero before cuts stop.</p>
    {frame.selection && !frame.terminal && <p>Current selection · {frame.selection}</p>}
  </Box>;
}

// A bookmark only supplies the inputs to a new computation. Selections
// made in this page always start from the new group's initial state.
function bookmark(group: GroupRow) {
  const params = new URLSearchParams(location.search);
  const linked = params.get('group') === group.id && params.get('view') === 'knockout';
  // Old Stage 5 links have a step/schedule but no algorithm field.
  const legacy = linked && (params.get('algorithm') === 'Stage5'
    || !params.has('algorithm') && (params.has('step') || params.has('schedule')));
  const algorithm: Algorithm = legacy ? 'Stage5' : linked && params.get('algorithm') === 'Stage6I'
    && group.m === 1 && group.k === 1 ? 'Stage6I' : 'Stage6L';
  const order = params.get('schedule') as Schedule;
  const step = Number(params.get('step'));
  const picks: Record<number, string> = {};
  if (linked && (algorithm === 'Stage6I' || algorithm === 'Stage6L')) {
    for (const item of (params.get('picks') ?? '').split(',')) {
      const m = /^([1-9]\d*)\.([CDE]\d+(?:-[CDE]\d+)?|CD|DE|EC)$/.exec(item);
      if (m && Number.isSafeInteger(Number(m[1]))) picks[Number(m[1])] = m[2];
    }
  }
  return { order: linked && schedules(algorithm).includes(order) ? order : 'first' as const,
    algorithm, picks, step: linked && Number.isSafeInteger(step) && step > 0 ? step : 0 };
}

export default function Knockout({ group, active }: { group: GroupRow; active: boolean }) {
  const [initial] = useState(() => bookmark(group));
  const startStep = useRef(initial.step);
  const [algorithm, setAlgorithm] = useState<Algorithm>(initial.algorithm);
  const [schedule, setSchedule] = useState<Schedule>(initial.order);
  const [picks, setPicks] = useState(initial.picks);
  const split = algorithm === 'Stage6I';
  const frozen = algorithm === 'Stage6L';
  const interactive = frozen || split;
  const stage = algorithm === 'Stage5' || interactive;
  const supported = group.m === 1 && group.k === 1;
  const [lines, setLines] = useState<Line[]>([]);
  const byId = useMemo(() => new Map(lines.map(line => [line.id, line])), [lines]);
  const [reference, setReference] = useState(false);
  const [calculation, setState] = useState<State | null>(null);
  const state = useMemo(() => calculation && plotState(calculation, group), [calculation, group]);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [busy, setBusy] = useState(true);
  const [showProgress, setShowProgress] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [error, setError] = useState('');
  const [restart, setRestart] = useState(0);
  const [furthest, setFurthest] = useState(0);
  const worker = useRef<Worker | null>(null);
  const pendingDrag = useRef<number | null>(null);
  const [drag, setDrag] = useState<number | null>(null);
  const step = state?.step ?? 0;
  const timelineStep = drag ?? step;
  const terminal = Boolean(state?.frame.terminal);
  const clearDrag = useCallback(() => {
    pendingDrag.current = null;
    setDrag(null);
  }, []);

  useEffect(() => {
    const w = new Worker(new URL('../workers/knockout.worker.ts', import.meta.url), { type: 'module' });
    worker.current = w;
    clearDrag();
    setState(null);
    setLines([]);
    setFurthest(0);
    setPlaying(false);
    setBusy(true);
    setError('');
    const fail = (message: string) => {
      if (worker.current !== w) return;
      clearDrag();
      setError(message);
      setPlaying(false);
      setBusy(false);
    };
    w.onerror = event => fail(event.message || 'The Knockout worker could not start.');
    w.onmessage = ({ data }: MessageEvent<Reply>) => {
      if (worker.current !== w) return;
      if (data.type === 'error') fail(data.error);
      if (data.type === 'diagram') {
        setLines(data.lines);
        setReference(data.reference);
      }
      if (data.type === 'state') {
        startStep.current = 0;
        // A long drag can outrun the worker. Keep the thumb under the
        // pointer and request only the most recent outstanding position.
        const target = pendingDrag.current;
        if (target !== null && target !== data.state.step) {
          w.postMessage({ type: 'seek', step: target } satisfies Command);
          return;
        }
        clearDrag();
        setState(data.state);
        setFurthest(last => Math.max(last, data.state.step));
        setBusy(false);
        if (data.state.frame.terminal) setPlaying(false);
      }
    };
    w.postMessage({ type: 'start', step: startStep.current, config: { input: group, algorithm, schedule, picks } } satisfies Command);
    return () => { w.terminate(); worker.current = null; };
  }, [group, algorithm, schedule, restart, clearDrag, picks]);

  useEffect(() => {
    if (!active || !calculation || busy || playing || error) return;
    const url = new URL(location.href);
    if (stage) url.searchParams.set('algorithm', algorithm);
    else url.searchParams.delete('algorithm');
    const list = Object.entries(picks).map(([step, id]) => step + '.' + id).join(',');
    if (interactive && list) url.searchParams.set('picks', list);
    else url.searchParams.delete('picks');
    if (stage && step) url.searchParams.set('step', String(step));
    else url.searchParams.delete('step');
    if (stage && schedule !== 'first') url.searchParams.set('schedule', schedule);
    else url.searchParams.delete('schedule');
    if (url.href !== location.href) history.replaceState(history.state, '', url);
  }, [active, calculation, busy, playing, error, stage, step, schedule, algorithm, interactive, picks]);

  const seek = useCallback((target: number | 'traps', auto = false) => {
    if (!worker.current) return;
    if (!auto) setPlaying(false);
    setBusy(true);
    worker.current.postMessage({ type: 'seek', step: target } satisfies Command);
  }, []);

  const choose = (pivot: string) => {
    if ((state?.frame.split?.selected ?? state?.frame.frozen?.selected) === pivot) return seek(step + 1);
    // Replay the same prefix. A fork discards manual choices beyond it.
    const prior = Object.fromEntries(Object.entries(picks).filter(([n]) => Number(n) <= step));
    startStep.current = step + 1;
    setPlaying(false);
    setPicks({ ...prior, [step + 1]: pivot });
  };

  const scrub = (target: number) => {
    const starting = pendingDrag.current === null;
    pendingDrag.current = target;
    setDrag(target);
    if (starting) seek(target);
  };

  useEffect(() => {
    if (!active) { setPlaying(false); return; }
    if (!playing || busy || terminal) return;
    const timer = window.setTimeout(() => seek(step + 1, true), 1050);
    return () => window.clearTimeout(timer);
  }, [active, playing, busy, terminal, step, seek]);

  useEffect(() => {
    if (!busy) { setShowProgress(false); return; }
    const timer = window.setTimeout(() => setShowProgress(true), 180);
    return () => window.clearTimeout(timer);
  }, [busy]);

  const cancel = () => {
    clearDrag();
    worker.current?.terminate();
    worker.current = null;
    setPlaying(false);
    setBusy(false);
    setError('Calculation stopped.');
  };

  return (
    <Box sx={{ containerType: 'inline-size', fontVariantNumeric: 'tabular-nums', minWidth: 0 }}>
      <Box sx={{ ...horizontal, ...divider, justifyContent: 'space-between', px: 1.5, py: 1.25 }}>
        <Box sx={{ ...horizontal, flex: '1 1 390px', maxWidth: 450,
          '@container (max-width: 428px)': { '& .MuiFormControl-root': { flexBasis: '100%', maxWidth: 'none' } } }}>
          <TextField select size="small" label="Algorithm" value={algorithm} sx={{ flex: '1 1 216px', maxWidth: 246 }}
            slotProps={{ select: { native: true } }}
            onChange={event => {
              const next = event.target.value as Algorithm;
              startStep.current = 0;
              setPicks({});
              setAlgorithm(next);
              if (!schedules(next).includes(schedule)) setSchedule('first');
            }}>
            <option value="Stage6L">Step 2 · Frozen marks</option>
            <option value="Stage6I" disabled={!supported}>Stage 6I · Split marks</option>
            <option value="Stage5">Stage 5 · Candidate</option>
            <option value="BPG1">BPG1 · Boundary guard</option>
            <option value="SG1">SG1 · Earlier guard</option>
            <option value="SPK1">SPK1 · Shared power</option>
            {reference && <option value="Old">Dissertation reference</option>}
          </TextField>
          <TextField select size="small" label="Schedule" value={schedule} sx={{ flex: '1 1 166px', maxWidth: 180 }}
            slotProps={{ select: { native: true } }} onChange={e => { startStep.current = 0; setPicks({}); setSchedule(e.target.value as Schedule); }}>
            {schedules(algorithm).map(value => <option value={value} key={value}>{orders[value]}</option>)}
          </TextField>
        </Box>
        <Box role="group" aria-label="Playback" sx={{ ...horizontal, flex: '1 1 526px', minWidth: 0, columnGap: 2 }}>
          <Box sx={{ ...horizontal, gap: 0.5, '& button': { minWidth: 0, minHeight: 36, px: 1 },
            '@container (max-width: 368px)': { gap: 0.25, '& button': { px: 0.65 } } }}>
            <Button size="small" disabled={!step || busy || !!error} onClick={() => seek(0)}>Reset</Button>
            <Button size="small" variant="outlined" aria-label="Previous step" disabled={!step || busy || !!error}
              onClick={() => seek(step - 1)}>Back</Button>
            <Button size="small" variant="contained" disableElevation sx={{ width: 65 }} disabled={!state || (!!error || (busy && !playing)) || (terminal && !step)}
              onClick={() => {
                if (terminal) seek(0, true);
                setPlaying(!playing);
              }}>{playing ? 'Pause' : 'Play'}</Button>
            <Button size="small" variant="outlined" aria-label="Next step" disabled={terminal || busy || !!error}
              onClick={() => seek(step + 1)}>Next</Button>
            <Button size="small" disabled={terminal || busy || !!error} onClick={() => seek(Infinity)}>End</Button>
          </Box>
          <Box sx={{ flex: '1 1 200px', minWidth: 0, maxWidth: 620 }}>
            <Box sx={{ display: 'flex', justifyContent: 'space-between', gap: 1, whiteSpace: 'nowrap' }}>
              <Typography variant="caption" color="text.secondary">Revisit steps</Typography>
              <Typography variant="caption">{stepLabel(timelineStep)} / {stepLabel(furthest)}</Typography>
            </Box>
            <Box component="input" type="range" min={0} max={furthest} value={timelineStep}
              aria-label="Revisit calculated steps" aria-valuetext={stepLabel(timelineStep)}
              disabled={!furthest || (busy && drag === null) || !!error}
              onChange={e => scrub(Number(e.target.value))}
              sx={{ display: 'block', width: '100%', height: 24, m: 0, accentColor: 'primary.main',
                cursor: 'pointer', '&:disabled': { cursor: 'default' } }} />
          </Box>
        </Box>
      </Box>
      {!supported && !frozen && <Typography variant="body2" color="text.secondary" sx={{ px: 1.5, py: 0.75 }}>
        Stage 6I covers (n, 1, 1) groups. The earlier algorithms are available for this presentation.
      </Typography>}
      {interactive && Object.keys(picks).length > 0 && <Box sx={{ ...horizontal, px: 1.5, ...divider }}>
        <Typography variant="caption">Manual choices · {Object.entries(picks).map(([k,v]) => stepLabel(+k) + ' ' + v).join(', ')}</Typography>
        <Button size="small" onClick={() => { startStep.current = 0; setPicks({}); }}>Clear choices</Button>
      </Box>}
      {busy && showProgress && <Box sx={{ ...horizontal, px: 1.5 }}>
        <Typography variant="caption">{state ? 'Calculating steps…' : 'Building fans…'}</Typography>
        <LinearProgress sx={{ flex: 1 }} />
        <Button size="small" onClick={cancel}>Stop</Button>
      </Box>}
      {error && <Alert severity="warning" action={<Button onClick={() => setRestart(v => v + 1)}>Restart</Button>}>{error}</Alert>}
      {state && <Box sx={{
        display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)',
        '@container (min-width: 720px)': {
          gridTemplateColumns: 'minmax(0, 1.55fr) minmax(292px, 1fr)',
          gridTemplateRows: stage ? 'auto 1fr' : 'auto',
        },
      }}>
        <Diagram group={group} lines={lines} state={state} />
        <Stack spacing={1.25} sx={{ minWidth: 0, px: 1.5, py: 1.25,
          borderTop: 1, borderColor: 'divider', overflowWrap: 'anywhere',
          '@container (min-width: 720px)': { borderTop: 0, borderLeft: 1, borderColor: 'divider',
            gridColumn: 2, gridRow: stage ? '1 / span 2' : '1' },
        }}>
          <Box>
            <Box sx={{ ...horizontal, justifyContent: 'space-between' }}>
              <Typography variant="subtitle1" sx={{ fontWeight: 700 }} aria-live="polite">
                {stepLabel(step)} · {state.frame.title}
              </Typography>
              {terminal && <Typography variant="caption" color="text.secondary">
                {step ? 'Final state' : 'No eligible moves'}
              </Typography>}
            </Box>
            <Totals state={state} algorithm={algorithm} />
            {algorithm === 'Stage5' && <StageGuide state={state} />}
            {state.frame.frozen && <FrozenPanel state={state} schedule={schedule} disabled={busy || !!error}
              choose={choose} runUnits={() => seek('traps')} />}
            {state.frame.split && <NextMarks split={state.frame.split} disabled={busy || !!error}
              choose={choose} runUnits={() => seek('traps')} />}
          </Box>
          {stage && state.frame.phase && <Typography variant="body2" sx={{ fontWeight: 600 }}>
            {state.frame.phase === 'unit' ? 'Unit' : 'Full'} cut · pivot strength {state.frame.pivotStrength}
          </Typography>}
          {!frozen && <Box sx={split && step ? { borderTop: 1, borderColor: 'divider', pt: 1 } : {}}>
            {split && step > 0 && <Typography variant="body2" sx={{ fontWeight: 700 }}>
              This cut · {state.frame.split?.cut?.pivot} · strength {state.frame.pivotStrength}
            </Typography>}
            <Typography variant="body2">{state.frame.detail}</Typography>
          </Box>}
          {state.frame.changes && <Box sx={{ border: 1, borderRadius: 1, borderColor: 'divider' }}>
            {state.frame.changes.map(row => <Box key={row.name} sx={{ ...horizontal, gap: 0.5, justifyContent: 'space-between', px: 1, py: 0.6,
              '& + &': { borderTop: 1, borderColor: 'divider' } }}>
              <Typography variant="body2" sx={{ fontWeight: 600 }}>{row.name}</Typography>
              <Typography variant="body2">{row.before} − {row.loss} = <strong>{row.after}</strong></Typography>
            </Box>)}
          </Box>}
          {!!state.frame.restored?.length && <Box sx={{ typography: 'body2' }}>
            <strong>Restored strengths</strong> · {state.frame.restored.map(c => c.name + ' ' + c.before + ' → ' + c.after).join(', ')}
          </Box>}
          {state.frame.win && <Typography variant="caption" color="text.secondary">
            {state.frame.win.front} · {state.frame.win.first ? 'first' : 'repeat'} win against {state.frame.win.against}
          </Typography>}
          {state.frame.comparison && <Box sx={{ pl: 1, borderLeft: 2, borderColor: 'primary.main' }}>
            <Typography variant="caption" sx={{ fontWeight: 600 }}>{frozen ? 'Contact endpoints' : stage ? 'Pivot neighbours' : 'Compared at this step'}</Typography>
            <SharedPowers {...state.frame.comparison} lines={byId} group={group}
              outside={state.frame.comparison.outside ?? state.frame.kind === 'exchange'} />
          </Box>}
          {state.frame.checks?.map((check, i) => <PowerCheck key={step + '-' + i} number={i + 1} check={check} lines={byId} group={group} />)}
          {algorithm === 'Stage5' && <Typography variant="caption" color="text.secondary">
            Interval bound · {state.frame.remaining}
            {!terminal && (state.frame.nextPhase === 'unit' ? ' · Next cut uses the unit rule' : ' · Next cut uses the full rule')}
          </Typography>}
          {!interactive && !!state.frame.choices?.length && <Typography variant="caption" color="text.secondary">
            {stage ? 'Eligible next pivots' : 'Eligible pivots'} · {state.frame.choices.join(', ')}
          </Typography>}
          {state.frame.blocked?.map(note => <Typography key={note} variant="body2">{note}</Typography>)}
          {!stage && <Box sx={{ bgcolor: 'action.hover', borderRadius: 1, px: 1, py: 0.75 }}>
            <Typography variant="caption" sx={{ fontWeight: 600 }}>Pairs at this step</Typography>
            {state.frame.fresh.length ? state.frame.fresh.map(p =>
              <Box key={p.pair.join()} sx={{ py: 0.5, '& + &': { borderTop: 1, borderColor: 'divider' } }}>
                <PairDetails record={p} lines={byId} group={group}
                  showPowers={p.pair.join() !== state.frame.comparison?.pair.join()} />
              </Box>) : <Typography variant="body2" color="text.secondary">No new pairs</Typography>}
          </Box>}
          <Typography variant="caption" color="text.secondary">
            {frozen ? 'Step 2 · Frozen marks. Each cut records one contact. Edge checks take no turn. Mixed groups remain under study.'
              : split ? 'Stage 6I · Step Two research candidate. Boundary occurrences follow the numerical convention.'
              : stage ? 'Step Two research candidate. Step Three is separate. A contact need not represent an elementary contraction.'
              : algorithm === 'Old' ? 'Dissertation reference.' : 'Research candidate. A final state means no further move is available.'}
          </Typography>
        </Stack>
        {stage && <Box sx={{ minWidth: 0, alignSelf: 'start', mx: 1.5, mb: 1.5, p: 1,
          bgcolor: 'action.hover', borderRadius: 1, overflowWrap: 'anywhere' }}>
          <Typography variant="caption" sx={{ fontWeight: 700 }}>
            Contacts at this step{step > 0 && ' · ' + count(state.frame.fresh.length, 'contact') + ' · ' +
              count(state.frame.fresh.filter(p => p.seenAt === undefined).length, 'new point')}
          </Typography>
          {state.frame.fresh.length ? <Box sx={{ display: 'grid', gap: 1, pt: 0.5,
            gridTemplateColumns: 'repeat(auto-fit, minmax(min(255px, 100%), 1fr))' }}>
            {state.frame.fresh.map(p => <PairDetails key={step + '-' + p.pair.join()}
              record={p} lines={byId} group={group} showPowers={p.pair.length === 3} />)}
          </Box> : <Typography variant="body2" color="text.secondary">
            {step ? 'No new contacts' : terminal ? 'No eligible cuts' : 'Select Next to make the first cut.'}
          </Typography>}
          {state.frame.frozen && <>
            <EdgeReview state={state} />
            <Worksheet data={state.frame.frozen} live={state.frame.strengths} />
          </>}
          {state.frame.split && <MarkUpdate split={state.frame.split} />}
        </Box>}
      </Box>}
      {state && <Box sx={{ '& > details': { borderTop: 1, borderColor: 'divider' },
        '& > details > summary': { px: 1.5, py: 1.25, typography: 'body2', fontWeight: 600, cursor: 'pointer' } }}>
        <StrengthTable frozen={state.frame.frozen} history={state.history} powers={state.powerHistory} lines={byId}
          seek={seek} disabled={busy || !!error} active={active} />
        <details open={historyOpen} onToggle={event => setHistoryOpen(event.currentTarget.open)}>
          <summary>{stage ? 'Contact history' : 'Pair history'} ({state.ledger.length})</summary>
          <Box sx={{ px: 1.5, pb: 1, maxHeight: 310, overflowY: 'auto' }}>
            {state.ledger.length === 0 && <Typography variant="body2">{stage ? 'No contacts yet.' : 'No pairs yet.'}</Typography>}
            {historyOpen && state.ledger.map((p, index) => <Box key={index} sx={{ ...horizontal, ...divider, py: 0.5 }}>
              <Button size="small" disabled={busy || !!error} sx={{ minWidth: 90, textTransform: 'none' }}
                onClick={() => seek(p.step)}>{stepLabel(p.step)}</Button>
              <PairDetails record={p} lines={byId} group={group} showPowers />
            </Box>)}
          </Box>
        </details>
      </Box>}
    </Box>
  );
}
