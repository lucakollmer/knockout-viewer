import { useEffect, useRef, useState } from 'react';
import { useTheme } from '@mui/material/styles';
import Box from '@mui/material/Box';
import type { LegacyViewerData } from './asetsLegacyAdapter';

const VIEWER_MESSAGE = 'knockout-asets-viewer-data';
const READY_MESSAGE = 'knockout-asets-viewer-ready';

export type ViewerMode = 'projection' | 'raw' | 'monomial';

export default function AsetsLegacyViewer({ data, mode }: { data: LegacyViewerData; mode: ViewerMode }) {
  const themeMode = useTheme().palette.mode;
  const frameRef = useRef<HTMLIFrameElement | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (event.source !== frameRef.current?.contentWindow) return;
      if (event.data?.type === READY_MESSAGE) setReady(true);
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, []);

  useEffect(() => {
    if (!ready) return;
    frameRef.current?.contentWindow?.postMessage(
      { type: VIEWER_MESSAGE, data },
      window.location.origin,
    );
  }, [data, ready]);

  useEffect(() => {
    if (!ready) return;
    const body = frameRef.current?.contentDocument?.body;
    if (!body) return;
    body.dataset.viewMode = mode;
    if (body.dataset.theme !== themeMode) body.dataset.theme = themeMode;
  }, [mode, ready, themeMode]);

  return (
    <Box sx={{ minWidth: 0 }}>
      <Box sx={{ height: { xs: 560, md: 620, xl: 'clamp(470px, calc(100dvh - 250px), 700px)' }, minHeight: 0 }}>
        <iframe
          ref={frameRef}
          title="Generated Asets viewer"
          src="/asets-viewer-v0.3.10-embedded.html"
          style={{
            display: 'block',
            width: '100%',
            height: '100%',
            border: 0,
            background: 'transparent',
          }}
        />
      </Box>
    </Box>
  );
}
