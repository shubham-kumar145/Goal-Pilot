import { createSlice, type PayloadAction } from '@reduxjs/toolkit';

export interface LiveLog { at: number; index?: number; kind: string; text: string }
export interface GPState {
  boxOpen: boolean;
  panelOpen: boolean;
  runId?: string;
  lastDoneRunId?: string;
  current?: number;
  total?: number;
  progress?: { done: number; total: number };
  results: Record<number, { text: string; status: string; chart?: any; download?: { filename: string }; verify?: { ok: boolean; detail: string } }>;
  logs: LiveLog[];
  finished?: { status: string; summary: string; clicksSaved?: number; timeTakenMs?: number };
  selection: { ids: string[]; type?: 'order' | 'payment' | 'product' | 'customer' | 'refund' };
}
const initial: GPState = { boxOpen: false, panelOpen: false, results: {}, logs: [], selection: { ids: [] } };

const slice = createSlice({
  name: 'gp',
  initialState: initial,
  reducers: {
    openBox: (s, a: PayloadAction<boolean>) => { s.boxOpen = a.payload; },
    openPanel: (s, a: PayloadAction<boolean>) => { s.panelOpen = a.payload; },
    startRun: (s, a: PayloadAction<string>) => {
      s.runId = a.payload; s.panelOpen = true; s.boxOpen = false; s.results = {}; s.logs = []; s.finished = undefined; s.current = undefined; s.progress = undefined;
    },
    event: (s, a: PayloadAction<{ type: string; p: any }>) => {
      const { type, p } = a.payload;
      if (p.runId && p.runId !== s.runId) return;
      const log = (kind: string, text: string, index?: number) => s.logs.push({ at: Date.now(), kind, text, index });
      switch (type) {
        case 'gp:run-start': s.total = p.total; s.finished = undefined; log('info', 'Started running the plan'); break;
        case 'gp:step-start': s.current = p.index; s.total = p.total ?? s.total; s.progress = undefined; break;
        case 'gp:step-done': s.results[p.index] = { text: p.result, status: p.status ?? 'done', chart: p.chart, download: p.download, verify: p.verify }; break;
        case 'gp:step-failed': s.results[p.index] = { text: p.error, status: 'failed' }; log('error', `Step ${p.index + 1} failed: ${p.error}`, p.index); break;
        case 'gp:recover': log(p.kind, p.message, p.index); break;
        case 'gp:rollback': log('rollback', `Rolled back: ${p.title}`, p.index); break;
        case 'gp:progress': s.progress = { done: p.done, total: p.total }; break;
        case 'gp:blocked': log('error', p.reason, p.index); break;
        case 'gp:ask': log('ask', p.question?.text ?? 'GoalPilot has a question', p.index); break;
        case 'gp:done': s.finished = { status: p.status, summary: p.summary, clicksSaved: p.clicksSaved, timeTakenMs: p.timeTakenMs }; s.current = undefined; if (p.status === 'done') s.lastDoneRunId = s.runId; break;
      }
    },
    setSelection: (s, a: PayloadAction<GPState['selection']>) => { s.selection = a.payload; },
    reset: (s) => { s.runId = undefined; s.results = {}; s.logs = []; s.finished = undefined; s.current = undefined; },
  },
});

export const gp = slice.actions;
export default slice.reducer;
