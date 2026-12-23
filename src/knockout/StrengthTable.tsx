import { useLayoutEffect, useRef, useState } from 'react';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Checkbox from '@mui/material/Checkbox';
import FormControlLabel from '@mui/material/FormControlLabel';
import Typography from '@mui/material/Typography';
import { carriedBy, changeAt, stepLabel, type Column, type PowerRow, type StrengthHistory } from './history';
import { MarkDetails, splitAt, splitLabel } from './Marks';
import type { Line } from './run';

const stepWidth = 100, overscan = 3;
const variables = 'CDE';

function power(line: Line, index: number) {
  const exponent = line.powers[index];
  return <span key={index}>{variables[index]}{exponent !== '1' && <sup>{exponent}</sup>}</span>;
}

function RayCell({ line, row, column, step, value, selected, select }: {
  line: Line; row: PowerRow; column: number; step: number; value: string | null;
  selected: boolean; select: () => void;
}) {
  const carried = carriedBy(row, column);
  const checks = row.checks.flatMap((c, i) => c.pair.includes(line.id) ? [i + 1] : []);
  const label = [
    line.id, stepLabel(step), value === null ? 'no strength' : 'strength ' + value,
    ...checks.map(n => 'check ' + n),
    ...carried.map(({ variable: v }) => 'carrying ' + variables[v] + ' to power ' + line.powers[v]),
  ].join(', ');
  return <button aria-pressed={selected} aria-label={label} title={label} onClick={select}>
    <span className="value">{value ?? '—'}{checks.map(n => <b className="check" key={n}>{n}</b>)}</span>
    <span className="powers">{carried.map(({ variable }) => power(line, variable))}</span>
  </button>;
}

function RayDetails({ line, row, lines, columns, column, step, close }: {
  line: Line; row: PowerRow; lines: Map<string, Line>; columns: Column[]; column: number; step: number; close: () => void;
}) {
  const carried = carriedBy(row, column);
  const [since, value] = changeAt(columns[column], step);
  const name = (i: number) => columns[i].id;
  return <Box role="region" aria-label="Ray details" sx={{ borderTop: 1, borderColor: 'divider',
    px: 1.5, py: 0.75, fontSize: 13, lineHeight: 1.7, overflowWrap: 'anywhere', '& sup': { lineHeight: 0 } }}>
    <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 1 }}>
      <strong>{line.id} · {stepLabel(step)} · {value === null
        ? since === step ? 'Cut this step' : 'Cut at ' + stepLabel(since)
        : 'Strength ' + value}</strong>
      <Button size="small" onClick={close}>Close</Button>
    </Box>
    {row.checks.map((check, i) => {
      if (!check.pair.includes(line.id)) return null;
      const [a, b] = check.pair.map(id => lines.get(id)!);
      const shared = 3 - a.vertex - b.vertex;
      return <div key={i}>
        Check {i + 1} · {a.id} ({power(a, shared)}) and {b.id} ({power(b, shared)}) · {check.kind === 'pair' ? 'Contact'
        : check.kind === 'compound' ? check.waiting ? 'Waiting for the other pairs' : 'Compound contact'
        : check.kind === 'gap' ? 'No overlap' : check.kind === 'rejected' ? 'Cheaper substitute' : 'Redundant pair'}
      </div>;
    })}
    {carried.map(({ variable, opposite: [a, b], edge }) => <div key={variable}>
      <strong>{power(line, variable)}</strong> remains · Opposite {a === b ? 'ray' : 'rays'} {name(a)}
      {a !== b && ' to ' + name(b)} · Carried by {edge.map(name).join(' / ')}
    </div>)}
    {!carried.length && <div>No powers remain to compare for {line.id}.</div>}
  </Box>;
}

export default function StrengthTable({ frozen, history, powers, lines, seek, disabled, active }: {
  frozen?: import('./frozen').FrozenState;
  history: StrengthHistory; seek: (step: number) => void; disabled: boolean; active: boolean;
  powers?: PowerRow[]; lines: Map<string, Line>;
}) {
  const { columns, actions } = history;
  const last = actions.length - 1;
  const [show, setShow] = useState(true);
  const [focus, setFocus] = useState<{ column: number; step: number }>();
  const marked = columns.some(c => c.splits);
  const decorated = show && (powers !== undefined || marked || !!frozen);
  const cards = new Map(frozen?.cards.map(c => [c.id,c]));
  const height = decorated ? 50 : 35;
  const selected = focus && Math.min(last, focus.step);
  const selectedLine = focus && lines.get(columns[focus.column]?.id);
  const scroller = useRef<HTMLDivElement>(null);
  const [window, setWindow] = useState({ top: 0, left: 0, width: 0 });
  const measure = () => {
    const el = scroller.current!;
    setWindow({ top: el.scrollTop, left: el.scrollLeft, width: el.clientWidth });
  };
  useLayoutEffect(() => {
    // Follow the inspected ray during playback. Inspecting an earlier row
    // alone does not rewind the calculation.
    setFocus(f => f && f.step !== last ? { column: f.column, step: last } : f);
  }, [last]);
  useLayoutEffect(() => {
    const observer = new ResizeObserver(measure);
    observer.observe(scroller.current!);
    return () => observer.disconnect();
  }, []);
  useLayoutEffect(() => {
    if (!active) return;
    const el = scroller.current!;
    el.scrollTop = el.scrollHeight;
    measure();
  }, [last, active, height]);

  // Keep the header and step labels pinned. For large fans, mount just the
  // nearby rows and columns. Spacer cells keep the scroll extent unchanged.
  const width = columns[0]?.id.includes(' · ') ? 96 : decorated ? (marked ? 100 : 76) : 68;
  const firstCol = Math.max(0, Math.floor(window.left / width) - overscan);
  const endCol = Math.min(columns.length, Math.ceil((window.left + window.width) / width) + overscan);
  const visible = columns.slice(firstCol, endCol);
  const firstRow = Math.max(0, Math.floor(window.top / height) - overscan);
  const endRow = Math.min(actions.length, Math.ceil(window.top / height) + 7 + overscan);
  const left = firstCol * width, right = (columns.length - endCol) * width;
  const span = 1 + Number(!!left) + visible.length + Number(!!right);
  const spacer = (rows: number) => rows > 0 && <tr aria-hidden="true">
    <td colSpan={span} style={{ height: rows * height, padding: 0, border: 0 }} />
  </tr>;

  return (
    <Box sx={{ borderTop: 1, borderColor: 'divider' }}>
      <Box sx={{ display: 'flex', flexWrap: 'wrap', columnGap: 1.5, alignItems: 'center', px: 1.5, py: 0.75 }}>
        <Typography variant="body2" sx={{ fontWeight: 600 }}>Strength history</Typography>
        {frozen && <FormControlLabel sx={{ mr: 0 }} control={<Checkbox size="small" checked={show}
          onChange={(_, checked) => setShow(checked)} />} label={<Typography variant="caption">Fixed counters</Typography>} />}
        {marked && <FormControlLabel sx={{ mr: 0 }} control={<Checkbox size="small" checked={show}
          onChange={(_, checked) => setShow(checked)} />} label={<Typography variant="caption">Split marks</Typography>} />}
        {powers && <FormControlLabel sx={{ mr: 0 }} control={<Checkbox size="small" checked={show}
          onChange={(_, checked) => setShow(checked)} />} label={<Typography variant="caption">Carried powers</Typography>} />}
        <Typography variant="caption" color="text.secondary">Changes in bold · — {frozen ? 'retired' : 'no strength'}</Typography>
        {frozen && <Typography variant="caption" color="text.secondary" sx={{ flexBasis: '100%' }}>
          Numbers are TRAPS strengths. After the first interval cut, live means the row survives. Strengths are no longer used.
          {decorated && ' The lower line gives the original counters t | b. Select a step label to revisit its arithmetic.'}
        </Typography>}
        {decorated && marked && <Typography variant="caption" component="div" color="text.secondary" sx={{ px: 1.5, pb: 1 }}>
        Left | right below a strength shows each unpaid split. Select a ray cell for its target height, age and initial split.
      </Typography>}
      {decorated && powers && <Typography variant="caption" color="text.secondary" sx={{ flexBasis: '100%' }}>
          Matching circles mark the two rays in each check. Powers below a strength or dash remain after the cut.
          Select a ray cell to see what carries over.
        </Typography>}
      </Box>
      <Box ref={scroller} onScroll={measure} tabIndex={0} role="region" aria-label="Scroll strength history"
        sx={{ maxHeight: height * 6 + 1 + 'px', overflow: 'auto', overflowAnchor: 'none',
          '& table': { borderCollapse: 'separate', borderSpacing: 0, tableLayout: 'fixed', minWidth: '100%', fontSize: 13 },
          '& th, & td': { textAlign: 'center', height, p: 0, whiteSpace: 'nowrap', borderTop: 1, borderColor: 'divider' },
          '& th': { position: 'sticky', bgcolor: 'background.paper', zIndex: 1 },
          '& thead th': { top: 0, boxShadow: theme => 'inset 0 -1px ' + theme.palette.divider },
          '& th:first-of-type': { left: 0, borderRight: 1, borderColor: 'divider' },
          '& thead th:first-of-type': { zIndex: 2 },
          '& tr[aria-current] td, & tr[aria-current] th button': { bgcolor: 'action.selected' },
          '& button': { color: 'primary.main', border: 0, bgcolor: 'transparent', font: 'inherit',
            p: 0, cursor: 'pointer', width: '100%', height: height - 1, outlineOffset: '-2px', '&:hover': { bgcolor: 'action.hover' } },
          '& th small': { display: 'block', fontWeight: 400, fontSize: 12, color: 'text.secondary' },
          '& td button': { color: 'inherit', display: 'block' },
          '& td button[aria-pressed=true]': { outline: '2px solid', outlineColor: 'primary.main' },
          '& td[data-changed]': { fontWeight: 800, color: 'primary.main' },
          '& td[data-inactive]': { color: 'text.secondary' },
          '& .value, & .powers': { display: 'block', lineHeight: '20px', overflowX: 'auto', scrollbarWidth: 'none' },
          '& .check': { display: 'inline-block', textAlign: 'center', verticalAlign: '1px', ml: '3px',
            borderRadius: '50%', fontSize: 11, width: 16, lineHeight: '16px', bgcolor: 'primary.main', color: 'primary.contrastText' },
          '& .powers': { height: 20, color: 'text.secondary', fontSize: 12, fontWeight: 500, '& sup': { lineHeight: 0 },
            '& span + span': { ml: '7px' } },
          '& td[data-inactive] .powers': { color: 'primary.main', fontWeight: 700 },
        }}>
        <table aria-label="Strength history" aria-rowcount={actions.length + 1} aria-colcount={columns.length + 1}
          style={{ width: stepWidth + columns.length * width }}>
          <colgroup>
            <col style={{ width: stepWidth }} />
            {left > 0 && <col style={{ width: left }} />}
            {visible.map(c => <col key={c.id} style={{ width }} />)}
            {right > 0 && <col style={{ width: right }} />}
          </colgroup>
          <thead><tr>
            <th scope="col">Step</th>
            {left > 0 && <th aria-hidden="true" />}
            {visible.map((c, i) => <th scope="col" aria-colindex={firstCol + i + 2} key={c.id}>{c.id}</th>)}
            {right > 0 && <th aria-hidden="true" />}
          </tr></thead>
          <tbody>
            {spacer(firstRow)}
            {actions.slice(firstRow, endRow).map((action, i) => {
              const step = firstRow + i;
              return <tr key={step} aria-rowindex={step + 2} aria-current={step === last ? 'step' : undefined}>
                <th scope="row"><button disabled={disabled} title={action} aria-label={stepLabel(step)} onClick={() => seek(step)}>
                  {stepLabel(step)}{decorated && step > 0 && <small>{action}</small>}
                </button></th>
                {left > 0 && <td aria-hidden="true" />}
                {visible.map((c, j) => {
                  const [since, value] = changeAt(c, step);
                  const column = firstCol + j;
                  const line = decorated && lines.get(c.id);
                  const card = cards.get(c.id);
                  const picked = focus?.column === column && selected === step;
                  return <td key={c.id} aria-colindex={firstCol + j + 2} data-inactive={value === null || undefined}
                    data-changed={(step > 0 && step === since) || undefined} title={c.id + ' · ' + (value ?? 'inactive')}>
                    {decorated && card && value !== null ? <>
                      <span className="value">{value}</span>
                      <span className="powers">{String(card.t)} | {String(card.b)}</span>
                    </> : line && marked && value !== null ? <button aria-pressed={picked}
                      aria-label={c.id + ' · ' + stepLabel(step) + ' · strength ' + value + ' · show split'}
                      onClick={() => setFocus(picked ? undefined : { column, step })}>
                      <span className="value">{value}</span>
                      <span className="powers">{splitLabel(splitAt(c, step))}</span>
                    </button> : line && powers ? <RayCell line={line} row={powers[step]} column={column} step={step} value={value}
                      selected={picked} select={() => setFocus(picked ? undefined : { column, step })} />
                      : <span className="value" style={decorated ? { paddingBottom: 20 } : undefined}>{value ?? '—'}</span>}
                  </td>;
                })}
                {right > 0 && <td aria-hidden="true" />}
              </tr>;
            })}
            {spacer(actions.length - endRow)}
          </tbody>
        </table>
      </Box>
      {decorated && focus && selected !== undefined && marked && columns[focus.column]?.splits &&
        <MarkDetails column={columns[focus.column]} step={selected} active={changeAt(columns[focus.column], selected)[1] !== null}
          close={() => setFocus(undefined)} />}
      {decorated && powers && focus && selectedLine && selected !== undefined && <RayDetails line={selectedLine}
        row={powers[selected]} lines={lines} columns={columns} column={focus.column} step={selected} close={() => setFocus(undefined)} />}
    </Box>
  );
}
