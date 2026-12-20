import { LiveRun, type Command, type Reply } from '../knockout/run';

let run: LiveRun | undefined;
const reply = (message: Reply) => self.postMessage(message);

self.onmessage = ({ data }: MessageEvent<Command>) => {
  try {
    if (data.type === 'start') {
      run = new LiveRun(data.config);
      reply({ type: 'diagram', lines: run.diagram(), reference: run.reference });
      reply({ type: 'state', state: run.seek(data.step ?? 0) });
    } else if (run) {
      reply({ type: 'state', state: run.seek(data.step) });
    }
  } catch (e) {
    run = undefined;
    reply({ type: 'error', error: e instanceof Error ? e.message : 'Knockout computation failed.' });
  }
};
