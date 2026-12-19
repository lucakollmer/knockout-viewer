import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
import Chip from '@mui/material/Chip';
import CssBaseline from '@mui/material/CssBaseline';
import Paper from '@mui/material/Paper';
import Stack from '@mui/material/Stack';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import AsetsPanel from './AsetsPanel';
import { emptyDirectValues, resolveDirectValues, type DirectField, type DirectValues } from './directInput';
import { gcd, groupRow, type Group8, type GroupRow } from './groupMath';

type NavigatorStatus = {
  computing: boolean;
  streaming: boolean;
  totalRows: number | null;
  lastCompletedR: number | null;
  cacheHits: number;
  lastDurationMs: number | null;
  error: string | null;
  exactDone: boolean;
};

function useGroupNavigator(d: number, exactR?: number) {
  const [rows, setRows] = useState<GroupRow[]>([]);
  const [status, setStatus] = useState<NavigatorStatus>({
    computing: false,
    streaming: false,
    totalRows: null,
    lastCompletedR: null,
    cacheHits: 0,
    lastDurationMs: null,
    error: null,
    exactDone: false,
  });
  const workerRef = useRef<Worker | null>(null);
  const runIdRef = useRef(0);
  const rowCountRef = useRef(0);

  useEffect(() => {
    workerRef.current?.terminate();
    const runId = ++runIdRef.current;
    rowCountRef.current = 0;
    setRows([]);
    setStatus({
      computing: true,
      streaming: false,
      totalRows: null,
      lastCompletedR: null,
      cacheHits: 0,
      lastDurationMs: null,
      error: null,
      exactDone: false,
    });

    const worker = new Worker(new URL('./workers/groupNavigator.worker.ts', import.meta.url), { type: 'module' });
    workerRef.current = worker;
    worker.onmessage = (event) => {
      const message = event.data as Record<string, unknown>;
      if (message.runId !== runId) return;
      if (message.type === 'batch-start') {
        setStatus((previous) => ({
          ...previous,
          computing: true,
          streaming: true,
          totalRows: exactR === undefined ? null : message.batchRows as number,
          cacheHits: previous.cacheHits + (message.cached ? 1 : 0),
          lastDurationMs: message.durationMs as number,
        }));
      } else if (message.type === 'batch') {
        const incoming = (message.groups as Group8[]).map(groupRow);
        setRows((previous) => {
          const next = previous.concat(incoming);
          rowCountRef.current = next.length;
          return next;
        });
        const batchDone = Boolean(message.batchDone);
        setStatus((previous) => ({
          ...previous,
          computing: !batchDone,
          streaming: !batchDone,
          lastCompletedR: batchDone ? message.r as number : previous.lastCompletedR,
          exactDone: Boolean(message.done),
        }));
      } else if (message.type === 'progress') {
        setStatus((previous) => ({
          ...previous,
          computing: Boolean(message.computing),
          streaming: false,
          exactDone: Boolean(message.done),
        }));
      } else if (message.type === 'error') {
        setStatus((previous) => ({ ...previous, computing: false, streaming: false, error: String(message.message) }));
      }
    };
    worker.postMessage({ type: 'start', runId, d, r: exactR, targetRows: 500 });
    return () => worker.terminate();
  }, [d, exactR]);

  const requestMore = useCallback(() => {
    if (exactR !== undefined || status.computing) return;
    workerRef.current?.postMessage({ type: 'more', runId: runIdRef.current, targetRows: rowCountRef.current + 750 });
  }, [exactR, status.computing]);

  return { rows, status, requestMore };
}

function decimalDigits(value: number): number {
  return String(Math.max(0, Math.trunc(value))).length;
}

function maxGroupNotationChars(d: number, r: number): number {
  return 12 + 3 * decimalDigits(d) + 4 * decimalDigits(r);
}

function GroupNotation({ row }: { row: GroupRow }) {
  const block = (residue: number, multiplicity: number) => (
    <Box component="span" sx={{ whiteSpace: 'nowrap' }}>
      {residue}
      {multiplicity === 1 ? null : <Box component="sup" sx={{ fontSize: '0.72em', ml: 0.15 }}>{multiplicity}</Box>}
    </Box>
  );
  return (
    <Typography component="span" variant="body2" sx={{ fontVariantNumeric: 'tabular-nums', fontWeight: 600, whiteSpace: 'nowrap' }}>
      1/{row.r} ({block(row.a, row.n)}, {block(row.b, row.m)}, {block(row.c, row.k)})
    </Typography>
  );
}

function DirectSelector({ onOpen }: { onOpen: (row: GroupRow) => void }) {
  const [values, setValues] = useState<DirectValues>(() => emptyDirectValues());
  const resolution = useMemo(() => resolveDirectValues(values), [values]);
  const [canonical, setCanonical] = useState<GroupRow | null>(null);
  const [canonicalError, setCanonicalError] = useState<string | null>(null);

  useEffect(() => {
    setCanonical(null);
    setCanonicalError(null);
    if (!resolution.group) return;
    const worker = new Worker(new URL('./workers/directCanonicalize.worker.ts', import.meta.url), { type: 'module' });
    worker.onmessage = (event) => {
      const message = event.data as { type: string; canonical?: GroupRow | null; message?: string };
      if (message.type === 'result') {
        setCanonical(message.canonical ?? null);
        setCanonicalError(message.canonical ? null : 'This presentation has trivial effective image.');
      } else if (message.type === 'error') {
        setCanonicalError(message.message ?? 'Canonicalization failed.');
      }
    };
    worker.postMessage({ type: 'canonicalize', requestId: 1, group: resolution.group });
    return () => worker.terminate();
  }, [resolution.group]);

  const setField = (field: DirectField, value: string) => {
    setValues((previous) => ({ ...previous, [field]: value.replace(/[^0-9-]/g, '') }));
  };

  const inferredText = Object.entries(resolution.inferred).map(([field, value]) => `${field}=${value}`).join(', ');

  const fieldRow = (names: DirectField[]) => (
    <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: 0.75 }}>
      {names.map((field) => (
        <TextField
          key={field}
          label={field}
          value={values[field]}
          placeholder={resolution.inferred[field] === undefined ? '\u2014' : `auto ${resolution.inferred[field]}`}
          onChange={(event) => setField(field, event.target.value)}
          onKeyDown={(event) => { if (event.key === 'Enter' && canonical) onOpen(canonical); }}
          size="small"
          fullWidth
        />
      ))}
    </Box>
  );

  return (
    <Card variant="outlined">
      <CardContent sx={{ p: 1.5, '&:last-child': { pb: 1.5 } }}>
        <Stack spacing={1}>
          <Box>
            <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>Direct selection</Typography>
            <Typography variant="caption" color="text.secondary">Enter three values in either row and leave the inferable fourth blank.</Typography>
          </Box>
          {fieldRow(['d', 'n', 'm', 'k'])}
          {fieldRow(['r', 'a', 'b', 'c'])}
          {inferredText ? <Typography variant="caption" sx={{ color: 'primary.main' }}>Inferred: {inferredText}</Typography> : null}
          {resolution.choice ? (
            <Box>
              <Typography variant="caption" color="text.secondary">{resolution.choice.reason}</Typography>
              <Stack direction="row" useFlexGap sx={{ flexWrap: 'wrap', gap: 0.5, mt: 0.5 }}>
                {resolution.choice.values.slice(0, 18).map((value) => (
                  <Chip key={value} size="small" label={`${resolution.choice?.field}=${value}`} onClick={() => setField(resolution.choice!.field, String(value))} />
                ))}
              </Stack>
            </Box>
          ) : null}
          {resolution.error || canonicalError ? <Alert severity="error">{resolution.error ?? canonicalError}</Alert> : null}
          {canonical ? (
            <Paper variant="outlined" sx={{ p: 1, bgcolor: 'action.hover' }}>
              <GroupNotation row={canonical} />
            </Paper>
          ) : null}
          <Stack direction="row" spacing={1}>
            <Button variant="contained" disabled={!canonical} onClick={() => canonical && onOpen(canonical)} fullWidth>Open</Button>
            <Button variant="outlined" onClick={() => setValues(emptyDirectValues())}>Clear</Button>
          </Stack>
        </Stack>
      </CardContent>
    </Card>
  );
}

const ROW_HEIGHT = 36;
const OVERSCAN = 10;
const NUMBER_COLUMNS: Array<keyof Pick<GroupRow, 'd' | 'r' | 'n' | 'm' | 'k' | 'a' | 'b' | 'c'>> = ['d', 'r', 'n', 'm', 'k', 'a', 'b', 'c'];

function VirtualTable({ rows, selected, onSelect, onNeedMore }: {
  rows: GroupRow[];
  selected: GroupRow | null;
  onSelect: (row: GroupRow) => void;
  onNeedMore: () => void;
}) {
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const [scrollTop, setScrollTop] = useState(0);
  const [height, setHeight] = useState(500);

  useEffect(() => {
    const viewport = viewportRef.current;
    if (!viewport) return;
    const update = () => setHeight(viewport.clientHeight || 500);
    update();
    const observer = new ResizeObserver(update);
    observer.observe(viewport);
    return () => observer.disconnect();
  }, []);

  const selectedIndex = selected ? rows.findIndex((row) => row.id === selected.id) : -1;
  useEffect(() => {
    const viewport = viewportRef.current;
    if (!viewport || selectedIndex < 0) return;
    const top = selectedIndex * ROW_HEIGHT;
    const bottom = top + ROW_HEIGHT;
    if (top < viewport.scrollTop || bottom > viewport.scrollTop + viewport.clientHeight) {
      viewport.scrollTo({ top: Math.max(0, top - viewport.clientHeight / 3) });
    }
  }, [selectedIndex]);

  const metrics = useMemo(() => {
    const maxD = rows[0]?.d ?? selected?.d ?? 3;
    const maxR = rows[rows.length - 1]?.r ?? selected?.r ?? 2;
    const dChars = decimalDigits(maxD);
    const rChars = decimalDigits(maxR);
    const groupChars = Math.max('Group'.length, maxGroupNotationChars(maxD, maxR));
    const groupWidth = Math.max(96, Math.min(210, Math.ceil(groupChars * 7 + 12)));
    const numericWidths = NUMBER_COLUMNS.map((name) => {
      const boundedChars = name === 'd' || name === 'n' || name === 'm' || name === 'k' ? dChars : rChars;
      const chars = Math.max(name.length, boundedChars);
      return Math.max(28, Math.min(54, chars * 8 + 12));
    });
    const gap = 6;
    const horizontalPadding = 12;
    const totalWidth = groupWidth + numericWidths.reduce((sum, width) => sum + width, 0) + gap * NUMBER_COLUMNS.length + horizontalPadding;
    return {
      template: `${groupWidth}px ${numericWidths.map((width) => `${width}px`).join(' ')}`,
      totalWidth,
    };
  }, [rows, selected]);

  const start = Math.max(0, Math.floor(scrollTop / ROW_HEIGHT) - OVERSCAN);
  const end = Math.min(rows.length, Math.ceil((scrollTop + height) / ROW_HEIGHT) + OVERSCAN);
  const visible = rows.slice(start, end);

  const numberCell = (value: number) => (
    <Typography variant="body2" sx={{ textAlign: 'right', fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>
      {value}
    </Typography>
  );

  const rowGrid = {
    display: 'grid',
    gridTemplateColumns: metrics.template,
    columnGap: '6px',
    alignItems: 'center',
    px: 0.75,
  } as const;

  return (
    <Box sx={{ flex: 1, minHeight: 0, overflowX: 'auto', overflowY: 'hidden', scrollbarGutter: 'stable' }}>
      <Box sx={{ width: `max(100%, ${metrics.totalWidth}px)`, height: '100%', minHeight: 0, display: 'flex', flexDirection: 'column' }}>
        <Box sx={{ ...rowGrid, py: 0.65, bgcolor: 'action.hover', borderBottom: 1, borderColor: 'divider', flex: '0 0 auto' }}>
          <Typography variant="caption" sx={{ fontWeight: 700 }}>Group</Typography>
          {NUMBER_COLUMNS.map((name) => (
            <Typography key={name} variant="caption" sx={{ fontWeight: 700, textAlign: 'right' }}>{name}</Typography>
          ))}
        </Box>
        <Box
          ref={viewportRef}
          onScroll={(event) => {
            const element = event.currentTarget;
            setScrollTop(element.scrollTop);
            if (element.scrollHeight - element.scrollTop - element.clientHeight < 1200) onNeedMore();
          }}
          sx={{ flex: 1, minHeight: 0, overflowY: 'auto', overflowX: 'hidden', position: 'relative' }}
        >
          <Box sx={{ height: rows.length * ROW_HEIGHT, position: 'relative', width: '100%' }}>
            {visible.map((row, offset) => {
              const index = start + offset;
              const active = row.id === selected?.id;
              return (
                <Box
                  key={row.id}
                  tabIndex={0}
                  onClick={() => onSelect(row)}
                  onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') onSelect(row); }}
                  sx={{
                    ...rowGrid,
                    position: 'absolute', top: index * ROW_HEIGHT, left: 0, right: 0, height: ROW_HEIGHT,
                    borderBottom: 1, borderColor: 'divider', bgcolor: active ? 'action.selected' : 'background.paper',
                    cursor: 'pointer', '&:hover': { bgcolor: active ? 'action.selected' : 'action.hover' },
                  }}
                >
                  <Box sx={{ minWidth: 0, overflow: 'hidden' }}><GroupNotation row={row} /></Box>
                  {NUMBER_COLUMNS.map((name) => <Box key={name}>{numberCell(row[name])}</Box>)}
                </Box>
              );
            })}
          </Box>
        </Box>
      </Box>
    </Box>
  );
}

// A share link carries only the eight displayed group parameters. It never
// contains a run or a lookup key for a precomputed example.
function linkedGroup() {
  const params = new URLSearchParams(location.search);
  if (params.get('view') !== 'knockout') return null;
  const fields = params.get('group')?.split(':');
  if (fields?.length !== 8 || fields.some(v => !/^\d+$/.test(v) || !Number.isSafeInteger(Number(v)))) return null;
  const [d, r, n, m, k, a, b, c] = fields.map(Number);
  if (r < 2 || Math.min(n, m, k) < 1 || n + m + k !== d || Math.max(a, b, c) >= r || gcd(r, a, b, c) !== 1) return null;
  if ((BigInt(n) * BigInt(a) + BigInt(m) * BigInt(b) + BigInt(k) * BigInt(c)) % BigInt(r)) return null;
  return groupRow([d, r, n, m, k, a, b, c]);
}

export default function BrowserApp({ dark, toggleMode }: { dark: boolean; toggleMode: () => void }) {
  const [initial] = useState(linkedGroup);
  const [compact, setCompact] = useState(Boolean(initial));
  const [directOpen, setDirectOpen] = useState(false);
  const [dimension, setDimension] = useState(initial?.d ?? 3);
  const [dimensionText, setDimensionText] = useState(String(initial?.d ?? 3));
  const [exactR, setExactR] = useState<number | undefined>(initial?.r);
  const [modulusText, setModulusText] = useState(String(initial?.r ?? ''));
  const [selected, setSelected] = useState<GroupRow | null>(initial);
  const [navigatorHeight, setNavigatorHeight] = useState<number | null>(null);
  const navigatorPaperRef = useRef<HTMLDivElement | null>(null);
  const { rows, status, requestMore } = useGroupNavigator(dimension, exactR);

  useEffect(() => {
    const element = navigatorPaperRef.current;
    if (!element) return;
    const syncHeight = () => {
      const next = Math.round(element.getBoundingClientRect().height);
      setNavigatorHeight((previous) => previous === next ? previous : next);
    };
    syncHeight();
    const observer = new ResizeObserver(syncHeight);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const updateDimension = (value: string) => {
    setDimensionText(value);
    if (!value.trim()) return;
    const parsed = Number(value);
    if (!Number.isSafeInteger(parsed) || parsed < 3 || parsed === dimension) return;
    setDimension(parsed);
    setSelected(null);
  };

  const applyDimension = () => {
    const parsed = Number(dimensionText);
    if (!Number.isSafeInteger(parsed) || parsed < 3) {
      setDimensionText(String(dimension));
      return;
    }
    if (parsed !== dimension) {
      setDimension(parsed);
      setSelected(null);
    }
    setDimensionText(String(parsed));
  };

  const updateModulus = (value: string) => {
    setModulusText(value);
    if (!value.trim()) {
      if (exactR !== undefined) {
        setExactR(undefined);
        setSelected(null);
      }
      return;
    }
    const parsed = Number(value);
    if (!Number.isSafeInteger(parsed) || parsed < 2 || parsed === exactR) return;
    setExactR(parsed);
    if (selected?.d !== dimension || selected.r !== parsed) setSelected(null);
  };

  const applyModulus = () => {
    if (!modulusText.trim()) {
      setExactR(undefined);
      setModulusText('');
      return;
    }
    const parsed = Number(modulusText);
    if (!Number.isSafeInteger(parsed) || parsed < 2) {
      setModulusText(exactR === undefined ? '' : String(exactR));
      return;
    }
    if (parsed !== exactR) {
      setExactR(parsed);
      if (selected?.d !== dimension || selected.r !== parsed) setSelected(null);
    }
    setModulusText(String(parsed));
  };

  const openDirect = (row: GroupRow) => {
    setDimension(row.d);
    setDimensionText(String(row.d));
    setExactR(row.r);
    setModulusText(String(row.r));
    setSelected(row);
    setDirectOpen(false);
  };

  const selectedIndex = selected ? rows.findIndex((row) => row.id === selected.id) : -1;
  const selectOffset = (delta: number) => {
    if (!rows.length) return;
    const base = selectedIndex < 0 ? 0 : selectedIndex;
    if (delta > 0 && base >= rows.length - 3) requestMore();
    setSelected(rows[Math.max(0, Math.min(rows.length - 1, base + delta))]);
  };

  const toggleNavigator = () => {
    setDirectOpen(false);
    setCompact(v => !v);
    window.scrollTo({ top: 0 });
  };

  return (
    <>
      <CssBaseline enableColorScheme />
      <Box sx={{ minHeight: '100vh', bgcolor: 'background.default' }}>
        <Box component="header" sx={{ position: 'sticky', top: 0, zIndex: 'appBar', bgcolor: 'background.paper',
          px: { xs: 1.5, md: 2.5 }, py: 1, borderBottom: 1, borderColor: 'divider' }}>
          <Stack direction="row" useFlexGap sx={{ alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 1 }}>
            <Typography variant="h5" sx={{ fontWeight: 800, fontSize: { xs: '1.06rem', sm: '1.5rem' } }}>Knockout group browser</Typography>
            <Button variant="outlined" size="small" onClick={toggleMode}
              aria-label={dark ? 'Switch to light mode' : 'Switch to dark mode'}
              sx={{ minHeight: 36, textTransform: 'none', gap: 0.75 }}>
              <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                {dark ? <><circle cx="12" cy="12" r="4" />
                  <path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5" /></>
                  : <path d="M20.5 14.5A9 9 0 0 1 9.5 3.5a9.1 9.1 0 1 0 11 11Z" />}
              </svg>
              {dark ? 'Light' : 'Dark'}
            </Button>
          </Stack>
          {!compact && <Typography variant="body2" color="text.secondary" sx={{ display: { xs: 'none', sm: 'block' } }}>
            Canonical effective cyclic SL three-block presentations, generated locally as you navigate.
          </Typography>}
        </Box>
        <Box component="main" data-compact={compact || undefined} sx={{ p: compact ? 1 : { xs: 1.5, md: 2.5 }, display: 'flex', flexDirection: 'column', gap: compact ? 1 : 2, minHeight: 0 }}>
          <Box
            sx={{
              display: 'grid',
              gridTemplateColumns: compact ? 'minmax(0, 1fr)' : { xs: 'minmax(0,1fr)', lg: 'minmax(0,1fr) 390px' },
              gap: 2,
              minHeight: 0,
              alignItems: 'start',
            }}
          >
            <Paper
              id="group-navigator"
              ref={navigatorPaperRef}
              variant="outlined"
              sx={{
                boxSizing: 'border-box',
                height: { xs: 'clamp(300px, 59dvh, 530px)', lg: 'clamp(360px, calc(100dvh - 150px), 720px)' },
                minHeight: { xs: 300, lg: 360 },
                maxHeight: { lg: 1000 },
                resize: { xs: 'none', lg: 'vertical' },
                overflow: 'hidden',
                display: compact ? 'none' : 'flex',
                flexDirection: 'column',
              }}
            >
              <Box sx={{ px: 1.5, py: 1, borderBottom: 1, borderColor: 'divider' }}>
                <Stack direction="row" sx={{ alignItems: 'center', justifyContent: 'space-between', mb: 1 }}>
                  <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>Canonical groups</Typography>
                  <Button size="small" variant="outlined" title="Hide navigator" aria-expanded
                    aria-controls="group-navigator" onClick={toggleNavigator} sx={{ textTransform: 'none', minHeight: 34 }}>
                    Hide
                  </Button>
                </Stack>
                <Stack direction={{ xs: 'column', md: 'row' }} spacing={1} sx={{ justifyContent: 'space-between', alignItems: { md: 'flex-end' } }}>
                  <Stack direction="row" spacing={0.75} sx={{ alignItems: 'center' }}>
                    <TextField
                      label="d"
                      type="number"
                      value={dimensionText}
                      onChange={(event) => updateDimension(event.target.value)}
                      onBlur={applyDimension}
                      onKeyDown={(event) => { if (event.key === 'Enter') event.currentTarget.blur(); }}
                      size="small"
                      sx={{ width: 92 }}
                      slotProps={{ htmlInput: { min: 3, step: 1, 'aria-label': 'Dimension d' } }}
                    />
                    <TextField
                      label="r"
                      type="number"
                      value={modulusText}
                      placeholder="all"
                      onChange={(event) => updateModulus(event.target.value)}
                      onBlur={applyModulus}
                      onKeyDown={(event) => { if (event.key === 'Enter') event.currentTarget.blur(); }}
                      size="small"
                      sx={{ width: 112 }}
                      slotProps={{ htmlInput: { min: 2, step: 1, 'aria-label': 'Modulus r; leave blank for all moduli' } }}
                    />
                  </Stack>
                  <Stack direction="row" useFlexGap sx={{ flexWrap: 'wrap', gap: 0.5, alignItems: 'center', justifyContent: { md: 'flex-end' } }}>
                    <Chip
                      size="small"
                      label={exactR !== undefined && status.totalRows !== null
                        ? `${rows.length.toLocaleString()} / ${status.totalRows.toLocaleString()} loaded`
                        : `${rows.length.toLocaleString()} loaded`}
                    />
                    {exactR === undefined ? <Chip size="small" variant="outlined" label={status.lastCompletedR ? `through r=${status.lastCompletedR}` : 'starting r=2'} /> : null}
                    {exactR !== undefined && status.exactDone ? <Chip size="small" variant="outlined" label="r complete" /> : null}
                    {status.computing ? <Chip size="small" color="primary" label={status.streaming ? 'streaming\u2026' : 'generating\u2026'} /> : null}
                    {status.cacheHits ? <Chip size="small" variant="outlined" label={`${status.cacheHits} cached`} /> : null}
                    {status.lastDurationMs !== null && status.lastDurationMs > 250 ? <Chip size="small" variant="outlined" label={`${(status.lastDurationMs / 1000).toFixed(2)} s batch`} /> : null}
                  </Stack>
                </Stack>
              </Box>
              {status.error ? <Alert severity="error">{status.error}</Alert> : null}
              <VirtualTable rows={rows} selected={selected} onSelect={setSelected} onNeedMore={() => { if (!compact) requestMore(); }} />
            </Paper>

            <Paper
              variant="outlined"
              sx={{
                minHeight: 0,
                height: compact ? 'auto' : { xs: 'auto', lg: navigatorHeight === null ? 'clamp(360px, calc(100dvh - 150px), 720px)' : `${navigatorHeight}px` },
                overflowY: compact ? 'visible' : { lg: 'auto' },
                scrollbarGutter: compact ? 'auto' : 'stable',
              }}
            >
              <Stack
                spacing={0}
                sx={{
                  '& > .MuiCard-root': {
                    border: 0,
                    borderRadius: 0,
                    boxShadow: 'none',
                    flexShrink: 0,
                  },
                  '& > .MuiCard-root + .MuiCard-root': {
                    borderTop: 1,
                    borderColor: 'divider',
                  },
                }}
              >
                <Box sx={{ display: compact ? 'flex' : 'none', alignItems: 'center', flexWrap: 'wrap', gap: 1, px: 1.5, py: 0.75 }}>
                  <Button size="small" variant="outlined" aria-expanded={false} aria-controls="group-navigator"
                    onClick={toggleNavigator} sx={{ textTransform: 'none', minHeight: 34 }}>Show navigator</Button>
                  <Box sx={{ flex: '1 1 auto', minWidth: 0, overflowX: 'auto' }}>
                    {selected ? <GroupNotation row={selected} /> : <Typography variant="body2">Select a group</Typography>}
                  </Box>
                  {selected && <>
                    <Button size="small" variant="outlined" disabled={selectedIndex <= 0} onClick={() => selectOffset(-1)}>Previous</Button>
                    <Button size="small" variant="outlined" disabled={selectedIndex < 0 || selectedIndex >= rows.length - 1} onClick={() => selectOffset(1)}>Next</Button>
                    <Button size="small" aria-expanded={directOpen} onClick={() => setDirectOpen(v => !v)}>
                      {directOpen ? 'Close selection' : 'Direct selection'}
                    </Button>
                  </>}
                </Box>
                <Card variant="outlined" sx={{ display: compact ? 'none' : 'block' }}><CardContent sx={{ p: 1.5, '&:last-child': { pb: 1.5 } }}>
                  <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>Selected group</Typography>
                  {selected ? <Stack spacing={1} sx={{ mt: 0.75 }}>
                    <Paper variant="outlined" sx={{ p: 1, bgcolor: 'action.hover' }}><GroupNotation row={selected} /></Paper>
                    <Stack direction="row" spacing={1}>
                      <Button variant="outlined" disabled={selectedIndex <= 0} onClick={() => selectOffset(-1)} fullWidth>Previous</Button>
                      <Button variant="outlined" disabled={selectedIndex < 0 || selectedIndex >= rows.length - 1} onClick={() => selectOffset(1)} fullWidth>Next</Button>
                    </Stack>
                  </Stack> : <Typography variant="body2" color="text.secondary" sx={{ mt: 0.75 }}>Click a row or use direct selection.</Typography>}
                </CardContent></Card>

                <Box sx={{ display: compact && selected && !directOpen ? 'none' : 'block', borderTop: 1, borderColor: 'divider',
                  '& .MuiCard-root': { border: 0, borderRadius: 0 } }}>
                  <DirectSelector onOpen={openDirect} />
                </Box>
              </Stack>
            </Paper>
          </Box>

          <Box sx={{ minWidth: 0 }}>
            <AsetsPanel selected={selected} />
          </Box>
        </Box>
      </Box>
    </>
  );
}
