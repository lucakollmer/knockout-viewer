import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import LinearProgress from '@mui/material/LinearProgress';
import Stack from '@mui/material/Stack';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import type { GroupRow } from '../groupMath';
import Diagram from './Diagram';
import { stepLabel } from './history';
import { plotState } from './plot';
import { PairDetails, SharedPowers } from './PairDetails';
import StrengthTable from './StrengthTable';
import { type Algorithm, type Schedule, schedules } from './schedule';
import type { Command, Line, Reply, State } from './run';

const orders: Record<Schedule, string> = {
  first: 'First', last: 'Last', power: 'Largest power', 'round-robin': 'Round robin', 'random:713': 'Random · seed 713',
};
const horizontal = { display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 1 } as const;
const divider = { borderBottom: 1, borderColor: 'divider' } as const;

function count(n: number, label: string) { return n + ' ' + label + (n === 1 ? '' : 's'); }

export default function Knockout({ group, active }: { group: GroupRow; active: boolean }) {
  const [algorithm, setAlgorithm] = useState<Algorithm>('BPG1');
  const [schedule, setSchedule] = useState<Schedule>('first');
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
    w.postMessage({ type: 'start', config: { input: group, algorithm, schedule } } satisfies Command);
    return () => { w.terminate(); worker.current = null; };
  }, [group, algorithm, schedule, restart, clearDrag]);

  const seek = useCallback((target: number, auto = false) => {
    if (!worker.current) return;
    if (!auto) setPlaying(false);
    setBusy(true);
    worker.current.postMessage({ type: 'seek', step: target } satisfies Command);
  }, []);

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
              setAlgorithm(next);
              if (!schedules(next).includes(schedule)) setSchedule('first');
            }}>
            <option value="BPG1">BPG1 · Boundary guard</option>
            <option value="SG1">SG1 · Earlier guard</option>
            <option value="SPK1">SPK1 · Shared power</option>
            {reference && <option value="Old">Dissertation reference</option>}
          </TextField>
          <TextField select size="small" label="Schedule" value={schedule} sx={{ flex: '1 1 166px', maxWidth: 180 }}
            slotProps={{ select: { native: true } }} onChange={e => setSchedule(e.target.value as Schedule)}>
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
      {busy && showProgress && <Box sx={{ ...horizontal, px: 1.5 }}>
        <Typography variant="caption">{state ? 'Calculating steps…' : 'Building fans…'}</Typography>
        <LinearProgress sx={{ flex: 1 }} />
        <Button size="small" onClick={cancel}>Stop</Button>
      </Box>}
      {error && <Alert severity="warning" action={<Button onClick={() => setRestart(v => v + 1)}>Restart</Button>}>{error}</Alert>}
      {state && <Box sx={{
        display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)',
        '@container (min-width: 720px)': { gridTemplateColumns: 'minmax(0, 1.55fr) minmax(292px, 1fr)' },
      }}>
        <Diagram group={group} lines={lines} state={state} />
        <Stack spacing={1.25} sx={{ minWidth: 0, px: 1.5, py: 1.25,
          borderTop: 1, borderColor: 'divider', overflowWrap: 'anywhere',
          '@container (min-width: 720px)': { borderTop: 0, borderLeft: 1, borderColor: 'divider' },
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
            <Typography variant="caption" color="text.secondary">
              {count(state.cuts, algorithm === 'SPK1' ? 'cancellation' : 'cut')} · {count(state.ledger.length, 'pair')} · {count(new Set(state.ledger.map(p => p.point.join())).size, 'distinct point')}
            </Typography>
          </Box>
          {state.frame.comparison && <Box sx={{ pl: 1, borderLeft: 2, borderColor: 'primary.main' }}>
            <Typography variant="caption" sx={{ fontWeight: 600 }}>Compared at this step</Typography>
            <SharedPowers {...state.frame.comparison} lines={byId} group={group} outside={state.frame.kind === 'exchange'} />
          </Box>}
          <Typography variant="body2">{state.frame.detail}</Typography>
          {state.frame.changes && <Box sx={{ border: 1, borderRadius: 1, borderColor: 'divider' }}>
            {state.frame.changes.map(row => <Box key={row.name} sx={{ ...horizontal, gap: 0.5, justifyContent: 'space-between', px: 1, py: 0.6,
              '& + &': { borderTop: 1, borderColor: 'divider' } }}>
              <Typography variant="body2" sx={{ fontWeight: 600 }}>{row.name}</Typography>
              <Typography variant="body2">{row.before} − {row.loss} = <strong>{row.after}</strong></Typography>
            </Box>)}
          </Box>}
          {state.frame.choices && <Typography variant="caption" color="text.secondary">
            Eligible pivots · {state.frame.choices.join(', ')}
          </Typography>}
          {state.frame.blocked?.map(note => <Typography key={note} variant="body2">{note}</Typography>)}
          <Box sx={{ bgcolor: 'action.hover', borderRadius: 1, px: 1, py: 0.75 }}>
            <Typography variant="caption" sx={{ fontWeight: 600 }}>Pairs at this step</Typography>
            {state.frame.fresh.length ? state.frame.fresh.map(p =>
              <Box key={p.pair.join()} sx={{ py: 0.5, '& + &': { borderTop: 1, borderColor: 'divider' } }}>
                <PairDetails record={p} lines={byId} group={group}
                  showPowers={p.pair.join() !== state.frame.comparison?.pair.join()} />
              </Box>) : <Typography variant="body2" color="text.secondary">No new pairs</Typography>}
          </Box>
          <Typography variant="caption" color="text.secondary">
            {algorithm === 'Old' ? 'Dissertation reference.' : 'Research candidate. A final state means no further move is available.'}
          </Typography>
        </Stack>
      </Box>}
      {state && <Box sx={{ '& > details': { borderTop: 1, borderColor: 'divider' },
        '& > details > summary': { px: 1.5, py: 1.25, typography: 'body2', fontWeight: 600, cursor: 'pointer' } }}>
        <StrengthTable history={state.history} seek={seek} disabled={busy || !!error} active={active} />
        <details open={historyOpen} onToggle={event => setHistoryOpen(event.currentTarget.open)}>
          <summary>Pair history ({state.ledger.length})</summary>
          <Box sx={{ px: 1.5, pb: 1, maxHeight: 310, overflowY: 'auto' }}>
            {state.ledger.length === 0 && <Typography variant="body2">No pairs yet.</Typography>}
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
