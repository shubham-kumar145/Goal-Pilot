// The GoalPilot panel: the plan as a "flight plan" of waypoints, live progress, questions,
// approvals, dry run, result summary with clicks saved, undo, follow-ups.
import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle, Ban, Check, ChevronDown, CircleDashed, Download, FlaskConical, Lock, MousePointerClick, Play, RefreshCw, RotateCcw,
  Save, Send, Sparkles, Timer, Trash2, Undo2, X, Wrench, MessageCircleQuestion, Hourglass,
} from 'lucide-react';
import { toast } from 'sonner';
import { Badge, Button, Input, Modal, Spinner, StatusBadge, Textarea, Toggle } from '@shared/ui';
import { cn } from '@shared/cn';
import { apiUrl, errMsg } from '@shared/api';
import { useGetQuery, useSendMutation } from '../api';
import { useAppDispatch, useAppSelector } from '../store';
import { gp } from './gpSlice';
import { Bars, Lines } from '../components/Charts';
import { CompareCard, PaymentWhyCard } from './ResultCards';
import { useAuth } from '../lib/auth';

const RISK: Record<string, { label: string; tone: 'green' | 'amber' | 'red' }> = {
  allowed: { label: 'Safe', tone: 'green' },
  needs_approval: { label: 'Needs approval', tone: 'amber' },
  blocked: { label: 'Blocked', tone: 'red' },
};

function Waypoint({ status, policy, running }: { status: string; policy?: string; running: boolean }) {
  const base = 'relative z-10 grid h-7 w-7 shrink-0 place-items-center rounded-full border-2 bg-white dark:bg-night-card';
  if (running) return <span className={cn(base, 'border-cobalt-500')}><span className="h-2.5 w-2.5 animate-ping rounded-full bg-cobalt-500" /></span>;
  if (status === 'done') return <span className={cn(base, 'border-mint bg-mint text-white dark:bg-mint')}><Check className="h-4 w-4" /></span>;
  if (status === 'failed') return <span className={cn(base, 'border-rose bg-rose text-white dark:bg-rose')}><X className="h-4 w-4" /></span>;
  if (status === 'skipped' || status === 'rolled_back' || status === 'undone') return <span className={cn(base, 'border-ink/20 text-ink-muted')}><RotateCcw className="h-3.5 w-3.5" /></span>;
  if (policy === 'blocked') return <span className={cn(base, 'border-rose text-rose')}><Lock className="h-3.5 w-3.5" /></span>;
  if (policy === 'needs_approval') return <span className={cn(base, 'border-amber text-amber')}><AlertTriangle className="h-3.5 w-3.5" /></span>;
  return <span className={cn(base, 'border-ink/20 text-ink-muted dark:border-white/20')}><CircleDashed className="h-3.5 w-3.5" /></span>;
}

const isRef = (v: unknown) => typeof v === 'string' && v.startsWith('$');
const show = (v: unknown) => (Array.isArray(v) ? `${v.length} items` : isRef(v) ? `from step ${String(v).match(/\$(\d+)/)?.[1] ?? 'last goal'}` : typeof v === 'object' && v ? JSON.stringify(v) : String(v));

/** Which planner made this plan, in words. */
const plannerLabel = (m: string) => {
  const who = m.startsWith('groq') ? 'Groq (backup AI)' : 'Gemini';
  if (m.includes('fallback')) return 'built-in (AI unavailable)';
  if (m.includes('cached')) return `${who}, cached plan`;
  if (m === 'gemini' || m === 'groq') return who;
  return 'built-in planner';
};

export function GoalPanel() {
  const { runId, panelOpen, results, logs, current, progress, finished } = useAppSelector((s) => s.gp);
  const dispatch = useAppDispatch();
  const { user } = useAuth();
  const [send, sendState] = useSendMutation();
  const { data, refetch } = useGetQuery({ path: `/goalpilot/runs/${runId}` }, { skip: !runId, pollingInterval: 0 });
  const run = data?.run;
  const steps: any[] = data?.steps ?? [];
  const running = run?.status === 'running' && !finished;
  // Poll as a backup in case the live socket is not connected
  useEffect(() => {
    if (!runId || !(run?.status === 'running')) return;
    const t = setInterval(refetch, 2000);
    return () => clearInterval(t);
  }, [runId, run?.status, refetch]);
  useEffect(() => { if (finished) refetch(); }, [finished, refetch]);
  useEffect(() => { if (logs.length && logs[logs.length - 1].kind === 'ask') refetch(); }, [logs, refetch]);

  const [approve, setApprove] = useState(false);
  const [edits, setEdits] = useState<Record<string, Record<string, unknown>>>({});
  const [openStep, setOpenStep] = useState<number | null>(null);
  const [answer, setAnswer] = useState('');
  const [note, setNote] = useState('');
  const [dry, setDry] = useState<any[] | null>(null);
  const [saveOpen, setSaveOpen] = useState(false);
  const [follow, setFollow] = useState('');
  useEffect(() => { setApprove(false); setEdits({}); setDry(null); setAnswer(''); setOpenStep(null); }, [runId]);

  const risky = steps.filter((s) => s.permissionResult?.status === 'needs_approval').length;
  const blocked = steps.filter((s) => s.permissionResult?.status === 'blocked');
  const undoable = steps.some((s) => s.status === 'done' && s.undoable && s.risk !== 'safe');
  const doneCount = steps.filter((s) => ['done', 'skipped'].includes(s.status)).length;
  const curIndex = current ?? steps.findIndex((s) => s.status === 'running');
  const charts = useMemo(() => steps.map((s) => ({ s, chart: results[s.index]?.chart ?? s.output?.chart })).filter((x) => x.chart), [steps, results]);
  const files = steps.filter((s) => s.output?.download || results[s.index]?.download);
  // Rich results: product comparison tables and "why did this payment fail" diagnoses
  const compares = useMemo(() => steps.filter((s) => s.output?.comparison).map((s) => ({ s, o: s.output })), [steps]);
  const whys = useMemo(() => steps.filter((s) => s.output?.diagnosis).map((s) => ({ s, o: s.output })), [steps]);
  const status: string = run?.status ?? '';

  const act = async (path: string, body?: unknown, ok?: string) => {
    try {
      const r = await send({ path, body }).unwrap();
      if (ok) toast.success(ok);
      refetch();
      return r;
    } catch (e) { toast.error(errMsg(e)); }
  };
  const execute = async () => {
    if (Object.keys(edits).length) await act(`/goalpilot/runs/${runId}/plan`, { inputs: edits });
    setEdits({});
    dispatch(gp.startRun(runId!));
    await act(`/goalpilot/runs/${runId}/execute`, { confirm: approve });
  };
  const removeStep = (i: number) => act(`/goalpilot/runs/${runId}/plan`, { remove: [i] });
  const doDry = async () => { const r = await act(`/goalpilot/runs/${runId}/dry-run`); if (r) setDry(r.results); };
  const reply = async (a: string) => { dispatch(gp.startRun(runId!)); await act(`/goalpilot/runs/${runId}/answer`, { answer: a }); setAnswer(''); };
  const again = async () => { const r = await act(`/goalpilot/runs/${runId}/again`); if (r) dispatch(gp.startRun(r.run._id)); };
  const askNext = async (goal: string) => {
    const r = await act('/goalpilot/plan', { goal, context: { lastRunId: runId } });
    if (r) dispatch(gp.startRun(r.run._id));
  };
  const followUp = async () => {
    const r = await act('/goalpilot/plan', { goal: follow, context: { lastRunId: runId } });
    if (r) { dispatch(gp.startRun(r.run._id)); setFollow(''); }
  };

  if (!runId) return null;
  if (!panelOpen) {
    return (
      <button onClick={() => dispatch(gp.openPanel(true))} className="fixed bottom-5 right-5 z-40 flex items-center gap-2 rounded-full bg-ink px-4 py-2.5 text-sm font-semibold text-white shadow-float">
        <Sparkles className="h-4 w-4 text-tag" /> GoalPilot {running ? `· step ${Math.max(curIndex, 0) + 1} of ${steps.length}` : status ? `· ${status.replace('_', ' ')}` : ''}
      </button>
    );
  }

  return (
    <>
      {running && (
        <div className="fixed bottom-5 left-1/2 z-[45] flex -translate-x-1/2 items-center xl:left-[calc(50%-90px)] gap-2 rounded-full bg-ink px-4 py-2 text-sm font-semibold text-white shadow-float" role="status" aria-live="polite">
          <Spinner className="h-4 w-4 text-tag" /> GoalPilot is doing step {Math.max(curIndex, 0) + 1} of {steps.length}
          {progress && <span className="font-normal text-white/70">· {progress.done}/{progress.total}</span>}
        </div>
      )}
      <aside aria-label="GoalPilot" className="fixed inset-x-0 bottom-0 z-40 flex max-h-[80vh] flex-col border-l border-paper-line bg-white shadow-float dark:border-night-line dark:bg-night-card xl:inset-y-0 xl:left-auto xl:right-0 xl:max-h-none xl:w-[420px] rounded-t-2xl xl:rounded-none">
        <div className="flex items-start gap-3 border-b border-paper-line p-4 dark:border-night-line">
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-ink text-tag dark:bg-cobalt-500 dark:text-white"><Sparkles className="h-[18px] w-[18px]" /></span>
          <div className="min-w-0 flex-1">
            <p className="text-xs text-ink-muted">GoalPilot {run?.aiMode ? `· ${plannerLabel(run.aiMode)}` : ''}</p>
            <p className="font-display text-[17px] font-semibold leading-snug">{run?.goalText ?? '…'}</p>
            <div className="mt-1.5 flex flex-wrap items-center gap-1.5">{status && <StatusBadge status={status} />}{run?.intent?.intent && <Badge>{run.intent.intent.replace(/_/g, ' ')}</Badge>}</div>
          </div>
          <Button variant="ghost" size="icon" aria-label="Hide panel" onClick={() => dispatch(gp.openPanel(false))}><ChevronDown className="h-5 w-5 xl:-rotate-90" /></Button>
          <Button variant="ghost" size="icon" aria-label="Close" onClick={() => dispatch(gp.reset())}><X className="h-5 w-5" /></Button>
        </div>

        <div className="scroll-thin flex-1 overflow-y-auto p-4">
          {!data && <div className="grid place-items-center py-16"><Spinner /></div>}

          {!!run?.notes?.length && (
            <div className="mb-4 rounded-field bg-paper p-3 text-sm dark:bg-night">
              {run.notes.map((n: string) => <p key={n} className="text-ink-soft dark:text-white/70">{n}</p>)}
            </div>
          )}

          {status === 'needs_input' && run?.question && (
            <div className="mb-4 rounded-card border-2 border-tag bg-tag/10 p-4">
              <p className="flex items-start gap-2 font-semibold"><MessageCircleQuestion className="mt-0.5 h-5 w-5 shrink-0 text-tag-deep" />{run.question.text}</p>
              <div className="mt-3 flex flex-col gap-2">
                {run.question.options?.map((o: string) => (
                  <Button key={o} variant="outline" className="h-auto justify-start whitespace-normal py-2 text-left" onClick={() => reply(o)} loading={sendState.isLoading}>{o}</Button>
                ))}
              </div>
              <form className="mt-3 flex gap-2" onSubmit={(e) => { e.preventDefault(); if (answer.trim()) reply(answer.trim()); }}>
                <Input value={answer} onChange={(e) => setAnswer(e.target.value)} placeholder="Or type your answer" aria-label="Your answer" />
                <Button type="submit" size="icon" aria-label="Send answer"><Send className="h-4 w-4" /></Button>
              </form>
            </div>
          )}

          {/* Flight plan */}
          {steps.length > 0 && (
            <ol className="relative">
              <span className="absolute bottom-4 left-[13px] top-4 w-0.5 bg-gradient-to-b from-ink/15 to-ink/5 dark:from-white/15" aria-hidden />
              {steps.map((s, i) => {
                const pol = s.permissionResult?.status ?? 'allowed';
                const isRun = running && i === curIndex;
                const live = results[s.index];
                const resultText = live?.text ?? s.resultText;
                const stepLogs = logs.filter((l) => l.index === s.index && l.kind !== 'error');
                const recov = (run?.recoveryLog ?? []).filter((l: any) => l.stepIndex === s.index);
                const editable = status === 'planned' || status === 'blocked';
                const prim = Object.entries(s.input ?? {}).filter(([, v]) => !isRef(v) && ['string', 'number'].includes(typeof v));
                return (
                  <li key={s._id} className="relative flex gap-3 pb-4 last:pb-0">
                    <Waypoint status={live?.status ?? s.status} policy={pol} running={isRun} />
                    <div className={cn('min-w-0 flex-1 rounded-field border p-3 transition', isRun ? 'border-cobalt-400 bg-cobalt-50/60 dark:bg-cobalt-500/10' : 'border-paper-line dark:border-night-line')}>
                      <div className="flex items-start gap-2">
                        <button className="min-w-0 flex-1 text-left" onClick={() => setOpenStep(openStep === i ? null : i)} aria-expanded={openStep === i}>
                          <span className="block text-sm font-semibold leading-snug">{s.title}</span>
                          <span className="text-xs text-ink-muted">{s.action}</span>
                        </button>
                        {s.action !== 'summarize' && <Badge tone={RISK[pol]?.tone ?? 'gray'}>{RISK[pol]?.label ?? pol}</Badge>}
                        {editable && s.action !== 'summarize' && (
                          <button aria-label={`Remove step ${i + 1}`} onClick={() => removeStep(i)} className="rounded p-0.5 text-ink-muted hover:text-rose"><Trash2 className="h-3.5 w-3.5" /></button>
                        )}
                      </div>
                      {pol === 'blocked' && s.permissionResult?.reason && <p className="mt-2 rounded-lg bg-rose-soft px-2.5 py-1.5 text-xs font-medium text-rose dark:bg-rose/15">{s.permissionResult.reason}</p>}
                      {openStep === i && Object.keys(s.input ?? {}).length > 0 && (
                        <dl className="mt-2 grid grid-cols-[auto,1fr] gap-x-3 gap-y-1.5 text-xs">
                          {Object.entries(s.input).map(([k, v]) => (
                            <div key={k} className="contents">
                              <dt className="pt-1.5 text-ink-muted">{k}</dt>
                              <dd>
                                {editable && prim.some(([pk]) => pk === k) ? (
                                  <Input className="h-8 text-xs" defaultValue={String(v)} onChange={(e) => setEdits((ed) => ({ ...ed, [i]: { ...(ed[i] ?? {}), [k]: typeof v === 'number' ? Number(e.target.value) : e.target.value } }))} />
                                ) : <span className="block break-all pt-1.5 font-medium">{show(v)}</span>}
                              </dd>
                            </div>
                          ))}
                        </dl>
                      )}
                      {[...recov.map((r: any) => ({ kind: r.kind, text: r.message })), ...stepLogs.filter((l) => !recov.some((r: any) => r.message === l.text)).map((l) => ({ kind: l.kind, text: l.text }))].map((l, k) => (
                        <p key={k} className={cn('mt-2 flex items-start gap-1.5 text-xs', l.kind === 'stop' ? 'text-rose' : 'text-[#9A6200] dark:text-amber')}>
                          {l.kind === 'replan' ? <Wrench className="mt-0.5 h-3 w-3 shrink-0" /> : <RefreshCw className="mt-0.5 h-3 w-3 shrink-0" />}{l.text}
                        </p>
                      ))}
                      {isRun && progress && <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-ink/10"><div className="h-full bg-cobalt-500 transition-all" style={{ width: `${(progress.done / progress.total) * 100}%` }} /></div>}
                      {resultText && s.action !== 'summarize' && <p className={cn('mt-2 text-xs', (live?.status ?? s.status) === 'failed' ? 'text-rose' : 'text-ink-soft dark:text-white/70')}>{resultText}</p>}
                      {(live?.verify ?? s.verifyResult)?.detail && s.status !== 'pending' && s.verifyResult?.detail !== 'Done' && (
                        <p className="mt-1 flex items-center gap-1 text-xs text-mint"><Check className="h-3 w-3" /> Verified: {(live?.verify ?? s.verifyResult).detail}</p>
                      )}
                    </div>
                  </li>
                );
              })}
            </ol>
          )}

          {dry && (
            <div className="mt-4 rounded-card border border-dashed border-cobalt-400 p-3">
              <p className="mb-2 flex items-center gap-1.5 text-sm font-semibold"><FlaskConical className="h-4 w-4 text-cobalt-500" /> Dry run: nothing was changed</p>
              {dry.map((d) => (
                <div key={d.index} className="border-t border-paper-line py-2 text-xs first:border-0 dark:border-night-line">
                  <p className="font-semibold">{d.index + 1}. {d.title} <Badge tone={d.kind === 'would-change' ? 'amber' : d.kind === 'error' ? 'red' : 'gray'}>{d.kind.replace('-', ' ')}</Badge></p>
                  <pre className="mt-1 max-h-32 overflow-auto whitespace-pre-wrap break-words font-sans text-ink-muted">{typeof d.detail === 'string' ? d.detail : Array.isArray(d.detail) ? d.detail.slice(0, 12).map((x: any) => (typeof x === 'string' ? x : Object.values(x).join(' — '))).join('\n') : Object.entries(d.detail ?? {}).map(([k, v]) => `${k}: ${Array.isArray(v) ? v.join(', ') : v}`).join('\n')}</pre>
                </div>
              ))}
            </div>
          )}

          {charts.map(({ s, chart }) => (
            <div key={s._id} className="mt-4 rounded-card border border-paper-line p-3 dark:border-night-line">
              <p className="mb-2 text-sm font-semibold">{chart.title}</p>
              {chart.type === 'line' ? <Lines data={chart.data} x={chart.xKey} ys={chart.yKeys} height={200} /> : <Bars data={chart.data.slice(0, 12)} x={chart.xKey} ys={chart.yKeys} height={220} moneyAxis={chart.yKeys.includes('revenue')} />}
            </div>
          ))}
          {files.map((s) => (
            <a key={s._id} href={apiUrl(`/goalpilot/runs/${runId}/steps/${s.index}/file?app=admin`)} className="mt-3 flex items-center gap-2 rounded-field border border-paper-line px-3 py-2 text-sm font-semibold text-cobalt-600 hover:bg-cobalt-50 dark:border-night-line">
              <Download className="h-4 w-4" /> Download {s.output?.filename ?? 'file'}
            </a>
          ))}
          {compares.map(({ s, o }) => <CompareCard key={`cmp-${s._id}`} data={o.comparison} highlights={o.highlights} winner={o.winner} tie={o.tie} />)}
          {whys.map(({ s, o }) => <PaymentWhyCard key={`why-${s._id}`} data={o} onAsk={status === 'done' ? askNext : undefined} />)}

          {(status === 'done' || status === 'failed' || status === 'undone' || status === 'cancelled') && run?.summary && (
            <div className={cn('mt-4 rounded-card p-4', status === 'done' ? 'bg-ink text-white dark:bg-cobalt-600' : status === 'failed' ? 'bg-rose-soft text-rose dark:bg-rose/15' : 'bg-paper dark:bg-night')}>
              <p className="text-sm leading-relaxed">{run.summary}</p>
              {status === 'done' && (
                <div className="mt-4 flex items-end justify-between gap-3 border-t border-white/15 pt-3">
                  <div>
                    <p className="font-display text-3xl font-bold tabular-nums text-tag">{run.clicksSaved} clicks <span className="text-white/60">→</span> 1 sentence</p>
                    <p className="mt-0.5 flex items-center gap-1 text-xs text-white/70"><Timer className="h-3 w-3" /> Done in {Math.max(1, Math.round((run.timeTakenMs ?? 0) / 1000))}s{run.approvedBy ? ` · approved by ${run.approvedBy}` : ''}</p>
                  </div>
                  <MousePointerClick className="h-8 w-8 text-white/30" />
                </div>
              )}
            </div>
          )}
          {status === 'awaiting_approval' && (
            <div className="mt-4 flex items-start gap-2 rounded-card bg-amber-soft p-4 text-sm text-[#9A6200] dark:bg-amber/15 dark:text-amber">
              <Hourglass className="mt-0.5 h-4 w-4 shrink-0" />
              <span>Sent for approval{data?.approval?.approverRole ? ` to a ${data.approval.approverRole}` : ''}. It will run as soon as they approve. Managers see it in <Link className="font-semibold underline" to="/admin/goalpilot?tab=approvals">GoalPilot history → Approvals</Link>.</span>
            </div>
          )}
        </div>

        {/* Footer actions */}
        <div className="border-t border-paper-line p-4 dark:border-night-line">
          {status === 'planned' && (
            <div className="space-y-3">
              {risky > 0 && (
                <label className="flex cursor-pointer items-start gap-2 rounded-field bg-amber-soft p-3 text-sm dark:bg-amber/15">
                  <input type="checkbox" className="mt-1" checked={approve} onChange={(e) => setApprove(e.target.checked)} />
                  <span><b>Approve {risky} risky step{risky > 1 ? 's' : ''}.</b> These change money, prices or accounts.</span>
                </label>
              )}
              <div className="flex gap-2">
                <Button variant="outline" onClick={doDry} loading={sendState.isLoading && !dry}><FlaskConical className="h-4 w-4" /> Dry run</Button>
                <Button className="flex-1 justify-center" onClick={execute} disabled={risky > 0 && !approve}><Play className="h-4 w-4" /> {risky ? 'Approve and run' : 'Run plan'}</Button>
              </div>
            </div>
          )}
          {status === 'blocked' && (
            <div className="space-y-2">
              <p className="flex items-center gap-2 text-sm font-semibold text-rose"><Ban className="h-4 w-4" /> {blocked.length} step{blocked.length > 1 ? 's are' : ' is'} blocked for {user?.role}</p>
              <Textarea rows={2} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Note for the approver (optional)" />
              <div className="flex gap-2">
                <Button variant="outline" onClick={doDry}><FlaskConical className="h-4 w-4" /> Dry run</Button>
                <Button className="flex-1 justify-center" onClick={() => act(`/goalpilot/runs/${runId}/request-approval`, { note }, 'Sent for approval')}><Send className="h-4 w-4" /> Send to Manager for approval</Button>
              </div>
            </div>
          )}
          {running && <p className="flex items-center gap-2 text-sm text-ink-muted"><Spinner className="h-4 w-4" /> Working on it. {doneCount}/{steps.length} steps done. You can keep using the page.</p>}
          {['done', 'failed', 'undone', 'cancelled'].includes(status) && (
            <div className="space-y-3">
              {status === 'done' && (
                <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); if (follow.trim().length > 2) followUp(); }}>
                  <Input value={follow} onChange={(e) => setFollow(e.target.value)} placeholder='Next goal, e.g. "now email them a sorry coupon"' aria-label="Follow-up goal" />
                  <Button type="submit" size="icon" aria-label="Plan follow-up"><Send className="h-4 w-4" /></Button>
                </form>
              )}
              <div className="flex flex-wrap gap-2">
                {status === 'done' && undoable && <Button variant="outline" onClick={() => act(`/goalpilot/runs/${runId}/undo`, undefined, 'Undone. Old values are back.')}><Undo2 className="h-4 w-4" /> Undo</Button>}
                <Button variant="outline" onClick={again}><RefreshCw className="h-4 w-4" /> Run again</Button>
                <Button variant="ghost" onClick={() => setSaveOpen(true)}><Save className="h-4 w-4" /> Save goal</Button>
                <Button variant="ghost" onClick={() => { dispatch(gp.reset()); dispatch(gp.openBox(true)); }}><Sparkles className="h-4 w-4" /> New goal</Button>
              </div>
            </div>
          )}
        </div>
      </aside>
      <SaveGoalModal open={saveOpen} onClose={() => setSaveOpen(false)} goal={run?.goalText ?? ''} />
    </>
  );
}

function SaveGoalModal({ open, onClose, goal }: { open: boolean; onClose: () => void; goal: string }) {
  const [name, setName] = useState('');
  const [daily, setDaily] = useState(false);
  const [time, setTime] = useState('09:00');
  const [send, { isLoading }] = useSendMutation();
  useEffect(() => { if (open) setName(goal.slice(0, 40)); }, [open, goal]);
  const save = async () => {
    const [h, m] = time.split(':').map(Number);
    try {
      await send({ path: '/goalpilot/saved', body: { name, goalText: goal, schedule: daily ? { enabled: true, hour: h, minute: m } : undefined } }).unwrap();
      toast.success(daily ? `Saved. It will run every day at ${time}.` : 'Saved as a one-click goal');
      onClose();
    } catch (e) { toast.error(errMsg(e)); }
  };
  return (
    <Modal open={open} onClose={onClose} title="Save this goal" footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button onClick={save} loading={isLoading}>Save goal</Button></>}>
      <div className="space-y-4">
        <p className="rounded-field bg-paper p-3 text-sm dark:bg-night">{goal}</p>
        <label className="block text-sm font-medium">Name<Input className="mt-1.5" value={name} onChange={(e) => setName(e.target.value)} /></label>
        <div className="flex items-center justify-between gap-3">
          <span className="text-sm"><b>Run every day</b><br /><span className="text-ink-muted">Risky plans wait for a human before running.</span></span>
          <Toggle checked={daily} onChange={setDaily} label="Run every day" />
        </div>
        {daily && <label className="block text-sm font-medium">Time<Input type="time" className="mt-1.5 w-40" value={time} onChange={(e) => setTime(e.target.value)} /></label>}
      </div>
    </Modal>
  );
}
