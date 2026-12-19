import { useMemo, useState } from 'react';
import { createTheme, ThemeProvider } from '@mui/material/styles';
import Box from '@mui/material/Box';
import AsetsBenchmarkPageV2 from './AsetsBenchmarkPageV2';
import AsetsFrontierBenchmarkPage from './AsetsFrontierBenchmarkPage';
import BrowserApp from './BrowserApp';

type Mode = 'light' | 'dark';
const preference = 'knockout-theme';

function initialMode(): Mode {
  try {
    const saved = localStorage.getItem(preference);
    if (saved === 'light' || saved === 'dark') return saved;
  } catch { /* Storage is optional. */ }
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

export default function App() {
  const [mode, setMode] = useState(initialMode);
  const theme = useMemo(() => createTheme({ palette: { mode } }), [mode]);
  const toggleMode = () => {
    const next = mode === 'dark' ? 'light' : 'dark';
    setMode(next);
    try { localStorage.setItem(preference, next); } catch { /* Keep this tab's preference. */ }
  };
  const benchmark = new URLSearchParams(window.location.search).get('benchmark');
  if (benchmark === 'asets-frontier') return <AsetsFrontierBenchmarkPage />;
  if (benchmark === 'asets') return <AsetsBenchmarkPageV2 />;

  return (
    <ThemeProvider theme={theme}>
      <Box
        sx={{
          minHeight: '100dvh',
          overflowX: 'clip',
          '& main > .MuiBox-root:first-child': {
            gap: 0,
            border: 1,
            borderColor: 'divider',
            borderRadius: 1,
            overflow: 'hidden',
            bgcolor: 'background.paper',
          },
          '& main > .MuiBox-root:first-child > .MuiPaper-root': {
            border: 0,
            borderRadius: 0,
            boxShadow: 'none',
          },
          '& main:not([data-compact]) > .MuiBox-root:first-child > .MuiPaper-root + .MuiPaper-root': {
            borderTop: 1,
            borderColor: 'divider',
          },
          '@media (min-width: 1200px)': {
            '& main:not([data-compact]) > .MuiBox-root:first-child > .MuiPaper-root + .MuiPaper-root': {
              borderTop: 0,
              borderLeft: 1,
              borderColor: 'divider',
            },
          },
          '@media (min-width: 1536px)': {
            '& main:not([data-compact])': {
              display: 'grid',
              gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1fr)',
              alignItems: 'start',
            },
            '& main > .MuiBox-root': {
              minWidth: 0,
            },
          },
        }}
      >
        <BrowserApp dark={mode === 'dark'} toggleMode={toggleMode} />
      </Box>
    </ThemeProvider>
  );
}
