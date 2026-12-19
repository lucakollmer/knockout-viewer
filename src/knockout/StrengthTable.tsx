import { useLayoutEffect, useRef, useState } from 'react';
import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';
import { changeAt, stepLabel, type StrengthHistory } from './history';

const height = 35, stepWidth = 100, overscan = 3;

export default function StrengthTable({ history, seek, disabled, active }: {
  history: StrengthHistory; seek: (step: number) => void; disabled: boolean; active: boolean;
}) {
  const { columns, actions } = history;
  const last = actions.length - 1;
  const scroller = useRef<HTMLDivElement>(null);
  const [window, setWindow] = useState({ top: 0, left: 0, width: 0 });
  const measure = () => {
    const el = scroller.current!;
    setWindow({ top: el.scrollTop, left: el.scrollLeft, width: el.clientWidth });
  };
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
  }, [last, active]);

  // Keep the header and step labels pinned. For large fans, mount just the
  // nearby rows and columns. Spacer cells keep the scroll extent unchanged.
  const width = columns[0]?.id.includes(' · ') ? 96 : 68;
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
      <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1, alignItems: 'baseline', px: 1.5, py: 1 }}>
        <Typography variant="body2" sx={{ fontWeight: 600 }}>Strength history</Typography>
        <Typography variant="caption" color="text.secondary">Changes in bold · — inactive</Typography>
      </Box>
      <Box ref={scroller} onScroll={measure} tabIndex={0} role="region" aria-label="Scroll strength history"
        sx={{ maxHeight: height * 6 + 1 + 'px', overflow: 'auto', overflowAnchor: 'none',
          '& table': { borderCollapse: 'separate', borderSpacing: 0, tableLayout: 'fixed', minWidth: '100%', fontSize: 13 },
          '& th, & td': { textAlign: 'center', height, p: 0, whiteSpace: 'nowrap', borderTop: 1, borderColor: 'divider' },
          '& th': { position: 'sticky', bgcolor: 'background.paper', zIndex: 1 },
          '& thead th': { top: 0, boxShadow: theme => 'inset 0 -1px ' + theme.palette.divider },
          '& th:first-of-type': { left: 0, borderRight: 1, borderColor: 'divider' },
          '& thead th:first-of-type': { zIndex: 2 },
          '& tr[aria-current] td, & tr[aria-current] button': { bgcolor: 'action.selected' },
          '& button': { color: 'primary.main', border: 0, bgcolor: 'transparent', font: 'inherit',
            cursor: 'pointer', width: '100%', height: height - 1, outlineOffset: '-2px', '&:hover': { bgcolor: 'action.hover' } },
          '& td[data-changed]': { fontWeight: 800, color: 'primary.main' },
          '& td[data-inactive]': { color: 'text.secondary' },
          '& td span': { display: 'block', overflowX: 'auto', scrollbarWidth: 'thin' },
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
                <th scope="row"><button disabled={disabled} title={action} onClick={() => seek(step)}>
                  {stepLabel(step)}
                </button></th>
                {left > 0 && <td aria-hidden="true" />}
                {visible.map((c, j) => {
                  const [since, value] = changeAt(c, step);
                  return <td key={c.id} aria-colindex={firstCol + j + 2} data-inactive={value === null || undefined}
                    data-changed={(step > 0 && step === since) || undefined} title={c.id + ' · ' + (value ?? 'inactive')}>
                    <span>{value ?? '—'}</span>
                  </td>;
                })}
                {right > 0 && <td aria-hidden="true" />}
              </tr>;
            })}
            {spacer(actions.length - endRow)}
          </tbody>
        </table>
      </Box>
    </Box>
  );
}
