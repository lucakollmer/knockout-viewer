import { useState } from 'react';
import Box from '@mui/material/Box';
import Checkbox from '@mui/material/Checkbox';
import FormControlLabel from '@mui/material/FormControlLabel';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { useTheme } from '@mui/material/styles';
import type { GroupRow } from '../groupMath';
import { stepLabel } from './history';
import type { PlottedState } from './plot';
import type { Line } from './run';

// Same weighted projection and orientation as the A-set 2D tab.
const corners = [[400, 55], [95, 470], [705, 470]];
const names = 'CDE';

export default function Diagram({ group, lines, state }: { group: GroupRow; lines: Line[]; state: PlottedState }) {
  const { palette } = useTheme();
  const blue = palette.primary.main;
  const orange = palette.mode === 'dark' ? palette.warning.light : palette.warning.dark;
  const [directions, setDirections] = useState(true);
  const [coordinates, setCoordinates] = useState(false);
  const weights = [group.n, group.m, group.k];
  const project = (point: string[]) => {
    const mass = point.map((x, i) => Number(x) * weights[i]);
    const total = mass[0] + mass[1] + mass[2];
    return [0, 1].map(j => mass.reduce((s, x, i) => s + x * corners[i][j], 0) / total);
  };
  const { frame, step } = state;
  const ledger = [...state.ledger, ...state.observed];
  const active = new Set(frame.strengths.map(([id]) => id.split(' · ').at(-1)));
  const removed = frame.frozen?.cut?.inside ?? (frame.kind === 'cut' ? [frame.focus[1]] : []);
  const pivot = removed[0];
  const points = new Map(ledger.map(p => [p.point.join(','), p]));
  const edges = new Map<string, { i: number; point: string[]; current: boolean }>();
  for (const p of ledger) for (const front of p.pair) {
    const i = names.indexOf(front[0]);
    edges.set(i + '/' + p.point.join(','), { i, point: p.point, current: p.step === step });
  }
  // Label only the fronts involved in the current move. Keep the numbers
  // at contact points readable even when neighboring directions are close.
  const occupied = [...points.values()].map(p => project(p.point));
  const labels = [];
  for (const id of frame.focus) {
    const line = lines.find(f => f.id === id);
    if (line && !directions && !removed.includes(id)) continue;
    const start = corners[names.indexOf(id[0])];
    const end = line ? project(line.direction.map((x, i) => line.vertex === i ? '0' : x))
      : corners[names.indexOf(id[1])];
    if (!start || !end) continue;
    for (const t of line ? [0.23, 0.37, 0.61, 0.77] : [0.5, 0.63, 0.37]) {
      const [x, y] = start.map((v, i) => v + t * (end[i] - v));
      if (occupied.some(([u, v]) => Math.abs(x - u) < (coordinates ? 90 : 54) && Math.abs(y - v) < (coordinates ? 52 : 32))) continue;
      labels.push({ id, x, y });
      occupied.push([x, y]);
      break;
    }
  }
  const font = points.size > 24 ? 15 : 22;
  const label = { paintOrder: 'stroke', stroke: palette.background.paper, strokeWidth: 6, strokeLinejoin: 'round' } as const;

  return (
    <Box sx={{ minWidth: 0 }}>
      <Stack direction="row" useFlexGap sx={{ alignItems: 'center', px: 1.5, flexWrap: 'wrap', gap: 1 }}>
        <FormControlLabel sx={{ mr: 0 }} control={<Checkbox size="small" checked={directions}
          onChange={(_, checked) => setDirections(checked)} />} label={<Typography variant="caption">Fan directions</Typography>} />
        <FormControlLabel sx={{ mr: 0 }} control={<Checkbox size="small" checked={coordinates}
          onChange={(_, checked) => setCoordinates(checked)} />} label={<Typography variant="caption">Coordinates</Typography>} />
      </Stack>
      <Box component="svg" role="img" aria-label={'Knockout triangle at ' + stepLabel(step) + ', ' + points.size + ' distinct points'}
        viewBox="42 4 716 510" sx={{ display: 'block', width: '100%', maxHeight: 'clamp(290px, 49dvh, 550px)' }}>
        <polygon points="400,55 95,470 705,470" stroke={palette.text.secondary} strokeWidth="1.5" fill="none" />
        {lines.map(line => {
          if (!directions && !removed.includes(line.id)) return null;
          const focus = frame.focus.includes(line.id);
          if (!focus && !active.has(line.id)) return null;
          const [x, y] = corners[line.vertex];
          const [u, v] = project(line.direction.map((a, i) => i === line.vertex ? '0' : a));
          return <line key={line.id} x1={x} y1={y} x2={u} y2={v}
            stroke={removed.includes(line.id) ? orange : focus ? blue : palette.text.secondary}
            strokeOpacity={focus ? 0.9 : 0.45} strokeWidth={focus ? 2.8 : 1.3} strokeDasharray="6 5">
            <title>{line.id} fan direction</title>
          </line>;
        })}
        {(['EC', 'CD', 'DE']).filter(side => frame.focus.includes(side)).map(side => {
          const [x, y] = corners[names.indexOf(side[0])], [u, v] = corners[names.indexOf(side[1])];
          return <line key={side} x1={x} y1={y} x2={u} y2={v} stroke={removed.includes(side) ? orange : blue} strokeWidth="4" />;
        })}
        {[...edges.entries()].sort((a, b) => Number(a[1].current) - Number(b[1].current)).map(([key, edge]) => {
          const [x, y] = corners[edge.i], [u, v] = project(edge.point);
          return <line key={key} x1={x} y1={y} x2={u} y2={v} stroke={edge.current ? blue : palette.text.primary} strokeWidth={edge.current ? 3.2 : 1.6} />;
        })}
        {[...points].map(([key, p]) => {
          const [x, y] = project(p.point);
          const current = p.step === step;
          return <g key={key} transform={'translate(' + x + ' ' + y + ')'} textAnchor="middle">
            <title>{p.pair.join(' / ') + ' · (' + key + ') · age ' + p.age}</title>
            {current && <circle r={font * 0.86} stroke={blue} strokeWidth="2" fill={palette.background.paper} />}
            <text y={font * 0.34} fill={current ? blue : palette.text.primary} fontWeight={700} fontSize={font} style={label}>{p.age}</text>
            {coordinates && <text y={font * 1.65} fill={palette.text.primary} fontSize={font * 0.78} style={label}>({p.point.join(', ')})</text>}
          </g>;
        })}
        {labels.map(({ id, x, y }) =>
          <text key={id} x={x} y={y + 6} textAnchor="middle" fill={removed.includes(id) ? orange : blue}
            fontWeight={700} fontSize="18" style={label}>{id}</text>)}
        {[[400, 35], [75, 493], [725, 493]].map(([x, y], i) =>
          <text key={i} x={x} y={y} textAnchor="middle" fill={palette.text.secondary} style={label} fontSize="21">{names[i]}</text>)}
      </Box>
      <Typography variant="caption" component="div" color="text.secondary" sx={{ px: 1.5, py: 1, textAlign: 'center' }}>
        Numbers show {frame.split || frame.frozen ? 'Knockout age' : 'quotient age'}. <Box component="span" sx={{ color: 'primary.main', fontWeight: 600 }}>Blue</Box> marks this step’s fronts and {frame.nextPhase || frame.split || frame.frozen ? 'contacts' : 'recorded pairs'}.
        {frame.frozen && removed.length > 0 && <Box component="span" sx={{ color: orange, fontWeight: 600 }}> Orange marks the removed {removed.length === 1 ? 'row' : 'interval'} ({removed.join(', ')}).</Box>}
        {!frame.frozen && pivot && <Box component="span" sx={{ color: orange, fontWeight: 600 }}> Orange marks the {pivot.length === 2 && names.includes(pivot[1]) ? 'side' : 'ray'} removed ({pivot}).</Box>}
        {directions && ' Dashed lines show directions only.'}
      </Typography>
    </Box>
  );
}
