import { useState } from 'react';
import { Undo2 } from 'lucide-react';
import { toast } from 'sonner';
import { Badge, Button, Modal } from '@shared/ui';
import { dateTime } from '@shared/format';
import { errMsg } from '@shared/api';
import { useSendMutation } from '../api';
import { DataTable, type Column } from '../components/DataTable';
import { PageHeader } from '../components/Layout';
import { useAppDispatch } from '../store';
import { gp } from '../goalpilot/gpSlice';

const fmt = (v: unknown) => (v === undefined ? '—' : JSON.stringify(v, null, 2));

export default function Audit() {
  const [send] = useSendMutation();
  const [diff, setDiff] = useState<any | null>(null);
  const dispatch = useAppDispatch();
  const undo = async (id: string) => { try { await send({ path: `/admin/audit/${id}/undo` }).unwrap(); toast.success('Undone'); } catch (e) { toast.error(errMsg(e)); } };
  const columns: Column[] = [
    { key: 'time', header: 'When', sortable: true, render: (e) => <span className="whitespace-nowrap text-ink-muted">{dateTime(e.time)}</span> },
    { key: 'actorName', header: 'Who', render: (e) => <span>{e.actorName}<span className="block text-xs text-ink-muted">{e.actorRole}</span></span> },
    { key: 'actorType', header: 'By', render: (e) => <Badge tone={e.actorType === 'goalpilot' ? 'yellow' : 'gray'}>{e.actorType === 'goalpilot' ? 'GoalPilot' : e.actorType}</Badge> },
    { key: 'action', header: 'What', render: (e) => <span className="font-mono text-xs">{e.action}</span> },
    { key: 'targetLabel', header: 'On', render: (e) => <span className="line-clamp-1 max-w-[220px]">{e.targetLabel}</span> },
    { key: 'change', header: 'Before → after', render: (e) => (e.before || e.after ? <button className="text-sm font-medium text-cobalt-600 hover:underline" onClick={() => setDiff(e)}>View change</button> : '—'), csv: (e) => JSON.stringify(e.after ?? '') },
  ];
  return (
    <>
      <PageHeader title="Audit log" text="Every change by a person or by GoalPilot, with before and after values. Safe changes can be undone for 10 minutes." />
      <DataTable path="/admin/audit" columns={columns} exportName="audit-log" serverExport="audit" searchPlaceholder="Search who or what"
        filters={[{ key: 'actorType', label: 'By', type: 'select', options: [{ value: 'human', label: 'People' }, { value: 'goalpilot', label: 'GoalPilot' }] }, { key: 'action', label: 'Action', type: 'text', placeholder: 'e.g. refund' }, { key: 'from', label: 'From', type: 'date' }, { key: 'to', label: 'To', type: 'date' }]}
        actions={(e) => <>
          {e.goalRunId && <Button size="sm" variant="ghost" onClick={() => dispatch(gp.startRun(e.goalRunId))}>Goal</Button>}
          {e.undoable && !e.undoneAt && Date.now() - new Date(e.time).getTime() < 600000 && <Button size="sm" variant="outline" onClick={() => undo(e._id)}><Undo2 className="h-3.5 w-3.5" /> Undo</Button>}
          {e.undoneAt && <Badge>Undone</Badge>}
        </>} />
      <Modal open={!!diff} onClose={() => setDiff(null)} title={`${diff?.action} · ${diff?.targetLabel ?? ''}`} wide>
        <div className="grid gap-3 sm:grid-cols-2">
          <div><p className="mb-1 text-sm font-semibold text-rose">Before</p><pre className="max-h-96 overflow-auto rounded-field bg-rose-soft/50 p-3 text-xs dark:bg-rose/10">{fmt(diff?.before)}</pre></div>
          <div><p className="mb-1 text-sm font-semibold text-mint">After</p><pre className="max-h-96 overflow-auto rounded-field bg-mint-soft/60 p-3 text-xs dark:bg-mint/10">{fmt(diff?.after)}</pre></div>
        </div>
      </Modal>
    </>
  );
}
