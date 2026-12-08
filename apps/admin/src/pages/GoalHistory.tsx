import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Check, Clock, MousePointerClick, Play, Trash2, X } from 'lucide-react';
import { toast } from 'sonner';
import { Badge, Button, Card, Empty, Pagination, Skeleton, StatusBadge, Tabs, Toggle } from '@shared/ui';
import { dateTime, num, timeAgo } from '@shared/format';
import { errMsg } from '@shared/api';
import { useGetQuery, useSendMutation } from '../api';
import { PageHeader, Stat } from '../components/Layout';
import { useAppDispatch } from '../store';
import { gp } from '../goalpilot/gpSlice';
import { useAuth } from '../lib/auth';

type Tab = 'runs' | 'approvals' | 'saved' | 'actions';

export default function GoalHistory() {
  const [sp, setSp] = useSearchParams();
  const tab = (sp.get('tab') as Tab) || 'runs';
  const [page, setPage] = useState(1);
  const { can } = useAuth();
  const dispatch = useAppDispatch();
  const [send] = useSendMutation();
  const { data: runs } = useGetQuery({ path: '/goalpilot/runs', params: { page } }, { skip: tab !== 'runs' });
  const { data: approvals } = useGetQuery({ path: '/goalpilot/approvals' }, { skip: tab !== 'approvals', pollingInterval: 10000 });
  const { data: saved } = useGetQuery({ path: '/goalpilot/saved' }, { skip: tab !== 'saved' });
  const { data: reg } = useGetQuery({ path: '/goalpilot/registry' }, { skip: tab !== 'actions' });
  const act = async (path: string, body?: any, method = 'POST', ok?: string) => { try { const r = await send({ path, body, method }).unwrap(); if (ok) toast.success(ok); return r; } catch (e) { toast.error(errMsg(e)); } };

  return (
    <>
      <PageHeader title="GoalPilot history" text="Every goal, its plan, each step, who approved it, time taken and clicks saved." />
      <Tabs className="mb-4" value={tab} onChange={(v) => setSp({ tab: v })} tabs={[{ value: 'runs', label: 'Goals' }, { value: 'approvals', label: 'Approvals' }, { value: 'saved', label: 'Saved goals' }, { value: 'actions', label: 'Action registry' }]} />

      {tab === 'runs' && (!runs ? <Skeleton className="h-96" /> : (
        <>
          <div className="mb-4 grid gap-4 sm:grid-cols-3">
            <Stat label="Goals done" value={num(runs.stats.done)} icon={Check} />
            <Stat label="Clicks saved" value={num(runs.stats.clicksSaved)} icon={MousePointerClick} tone="up" sub="vs doing it by hand" />
            <Stat label="Average time" value={`${runs.stats.avgSeconds}s`} icon={Clock} />
          </div>
          <Card>
            {!runs.items.length && <Empty title="No goals yet" text="Press Ctrl+K and type your first goal." action={<Button onClick={() => dispatch(gp.openBox(true))}>Ask GoalPilot</Button>} />}
            <ul className="divide-y divide-paper-line dark:divide-night-line">
              {runs.items.map((r: any) => (
                <li key={r._id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold">{r.goalText}</p>
                    <p className="text-xs text-ink-muted">{r.userName} ({r.role}) · {timeAgo(r.createdAt)} · {r.plan?.length ?? 0} steps{r.approvedBy ? ` · approved by ${r.approvedBy}` : ''}{r.aiMode ? ` · ${r.aiMode}` : ''}</p>
                    {r.summary && <p className="mt-1 line-clamp-2 text-sm text-ink-soft dark:text-white/70">{r.summary}</p>}
                  </div>
                  <StatusBadge status={r.status} />
                  {r.status === 'done' && <Badge tone="yellow">{r.clicksSaved} clicks saved</Badge>}
                  <Button size="sm" variant="outline" onClick={() => dispatch(gp.startRun(r._id))}>Open</Button>
                </li>
              ))}
            </ul>
            <div className="flex justify-end p-3"><Pagination page={runs.page} pages={runs.pages} onPage={setPage} /></div>
          </Card>
        </>
      ))}

      {tab === 'approvals' && (!approvals ? <Skeleton className="h-60" /> : (
        <Card>
          {!approvals.items.length && <Empty title="No approvals" text="When Support asks to do something above their limit, it shows up here for a Manager." />}
          <ul className="divide-y divide-paper-line dark:divide-night-line">
            {approvals.items.map((a: any) => (
              <li key={a._id} className="flex flex-wrap items-start gap-3 px-4 py-4" data-gp-id={`row-${a._id}`}>
                <div className="min-w-0 flex-1">
                  <p className="font-semibold">“{a.goalText}”</p>
                  <p className="text-xs text-ink-muted">Asked by {a.requestedByName} · {dateTime(a.createdAt)} · needs a {a.approverRole}</p>
                  <p className="mt-1 text-sm text-rose">{a.summary}</p>
                  {a.note && <p className="mt-1 text-sm">Note: {a.note}</p>}
                  {a.decidedByName && <p className="mt-1 text-xs text-ink-muted">{a.status} by {a.decidedByName} · {dateTime(a.decidedAt)}</p>}
                </div>
                <StatusBadge status={a.status} />
                <Button size="sm" variant="outline" onClick={() => dispatch(gp.startRun(a.goalRunId))}>View plan</Button>
                {a.status === 'pending' && can('approval.decide') && <>
                  <Button size="sm" variant="success" onClick={async () => { const r = await act(`/goalpilot/approvals/${a._id}`, { decision: 'approve' }, 'POST', 'Approved. GoalPilot is running it now.'); if (r) dispatch(gp.startRun(a.goalRunId)); }}><Check className="h-3.5 w-3.5" /> Approve and run</Button>
                  <Button size="sm" variant="ghost" onClick={() => act(`/goalpilot/approvals/${a._id}`, { decision: 'reject' }, 'POST', 'Rejected')}><X className="h-3.5 w-3.5" /> Reject</Button>
                </>}
              </li>
            ))}
          </ul>
        </Card>
      ))}

      {tab === 'saved' && (!saved ? <Skeleton className="h-60" /> : (
        <Card>
          {!saved.items.length && <Empty title="No saved goals" text="After a goal runs, click “Save goal” to make it a one-click shortcut or a daily schedule." />}
          <ul className="divide-y divide-paper-line dark:divide-night-line">
            {saved.items.map((g: any) => (
              <li key={g._id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                <div className="min-w-0 flex-1"><p className="font-semibold">{g.name}</p><p className="text-sm text-ink-muted">{g.goalText}</p>{g.lastRunAt && <p className="text-xs text-ink-muted">Last run {timeAgo(g.lastRunAt)}</p>}</div>
                <label className="flex items-center gap-2 text-sm">Daily {g.schedule?.enabled ? `at ${String(g.schedule.hour).padStart(2, '0')}:${String(g.schedule.minute).padStart(2, '0')}` : ''}
                  <Toggle checked={!!g.schedule?.enabled} label="Run daily" onChange={(v) => act(`/goalpilot/saved/${g._id}`, { schedule: { enabled: v, hour: g.schedule?.hour ?? 9, minute: g.schedule?.minute ?? 0 } }, 'PATCH')} />
                </label>
                <Button size="sm" onClick={async () => { const r = await act('/goalpilot/plan', { goal: g.goalText }); if (r) dispatch(gp.startRun(r.run._id)); }}><Play className="h-3.5 w-3.5" /> Run now</Button>
                <Button size="sm" variant="ghost" aria-label="Delete saved goal" onClick={() => act(`/goalpilot/saved/${g._id}`, undefined, 'DELETE', 'Deleted')}><Trash2 className="h-3.5 w-3.5" /></Button>
              </li>
            ))}
          </ul>
        </Card>
      ))}

      {tab === 'actions' && (
        <Card className="overflow-x-auto">
          <p className="p-4 text-sm text-ink-muted">GoalPilot can only use these actions. Each one has an input schema, a permission, a risk level, a check after it runs and an undo where possible. Adding a new action = adding one file.</p>
          <table className="w-full text-sm"><thead className="bg-paper/70 text-xs text-ink-muted dark:bg-night/50"><tr><th className="px-4 py-2 text-left">Action</th><th className="px-4 py-2 text-left">What it does</th><th className="px-4 py-2 text-left">Permission</th><th className="px-4 py-2 text-left">Risk</th><th className="px-4 py-2 text-left">Undo</th></tr></thead>
            <tbody className="divide-y divide-paper-line dark:divide-night-line">{reg?.items?.map((a: any) => <tr key={a.name}><td className="px-4 py-2 font-mono text-xs font-semibold">{a.name}</td><td className="px-4 py-2 text-ink-muted">{a.description}</td><td className="px-4 py-2 font-mono text-xs">{a.permission}</td><td className="px-4 py-2"><Badge tone={a.risk === 'high' ? 'red' : a.risk === 'medium' ? 'amber' : 'green'}>{a.risk}</Badge></td><td className="px-4 py-2">{a.undo ? 'Yes' : '—'}</td></tr>)}</tbody></table>
        </Card>
      )}
    </>
  );
}
