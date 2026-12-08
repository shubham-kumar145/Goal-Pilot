import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Button, Card, Field, Input, Skeleton, Toggle } from '@shared/ui';
import { errMsg } from '@shared/api';
import { useGetQuery, useSendMutation } from '../api';
import { PageHeader } from '../components/Layout';
import { useAuth } from '../lib/auth';

export default function Settings() {
  const { data } = useGetQuery({ path: '/admin/settings' });
  const { data: reg } = useGetQuery({ path: '/goalpilot/registry' });
  const { can } = useAuth();
  const [send, { isLoading }] = useSendMutation();
  const [s, setS] = useState<any>(null);
  useEffect(() => { if (data) setS(structuredClone(data)); }, [data]);
  if (!s) return <Skeleton className="h-96" />;
  const edit = can('settings.update');
  const save = async () => { try { await send({ path: '/admin/settings', method: 'PATCH', body: { store: s.store, ai: s.ai } }).unwrap(); toast.success('Settings saved'); } catch (e) { toast.error(errMsg(e)); } };
  const extra: string[] = s.ai?.extraApprovalActions ?? [];
  return (
    <>
      <PageHeader title="Settings" text={edit ? 'Store details and GoalPilot rules.' : 'Only an Admin can change settings.'} actions={edit ? <Button onClick={save} loading={isLoading}>Save settings</Button> : null} />
      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="space-y-4 p-5">
          <h2 className="font-semibold">Store</h2>
          {(['name', 'email', 'phone', 'address'] as const).map((k) => (
            <Field key={k} label={k[0].toUpperCase() + k.slice(1)}><Input disabled={!edit} value={s.store?.[k] ?? ''} onChange={(e) => setS({ ...s, store: { ...s.store, [k]: e.target.value } })} /></Field>
          ))}
        </Card>
        <Card className="space-y-4 p-5">
          <h2 className="font-semibold">GoalPilot</h2>
          <div className="flex items-center justify-between"><span className="text-sm"><b>GoalPilot is on</b><br /><span className="text-ink-muted">Turn off to stop all goals.</span></span><Toggle checked={!!s.ai?.enabled} label="GoalPilot on" onChange={(v) => edit && setS({ ...s, ai: { ...s.ai, enabled: v } })} /></div>
          <Field label="Max steps per goal" hint="1 to 15"><Input type="number" min={1} max={15} disabled={!edit} value={s.ai?.maxSteps ?? 15} onChange={(e) => setS({ ...s, ai: { ...s.ai, maxSteps: Number(e.target.value) } })} /></Field>
          <Field label="AI model" hint="Set GEMINI_API_KEY and GEMINI_MODEL on the server. Optional backup: GROQ_API_KEY, used when Gemini is out of quota or down. Without any key, the built-in planner is used."><Input disabled value={s.ai?.model || 'From server .env (gemini-3.5-flash)'} /></Field>
          <div>
            <p className="mb-2 text-sm font-medium">Also ask for approval before</p>
            <p className="mb-2 text-xs text-ink-muted">High-risk actions (refunds, cancel, block, bulk price) always need approval. Add more here.</p>
            <div className="flex flex-wrap gap-2">
              {reg?.items?.filter((a: any) => a.risk === 'medium').map((a: any) => (
                <label key={a.name} className="flex items-center gap-1.5 rounded-full border border-paper-line px-3 py-1 text-xs dark:border-night-line">
                  <input type="checkbox" disabled={!edit} checked={extra.includes(a.name)} onChange={() => setS({ ...s, ai: { ...s.ai, extraApprovalActions: extra.includes(a.name) ? extra.filter((x) => x !== a.name) : [...extra, a.name] } })} />{a.name}
                </label>
              ))}
            </div>
          </div>
        </Card>
      </div>
    </>
  );
}
