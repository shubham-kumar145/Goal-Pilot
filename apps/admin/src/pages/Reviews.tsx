import { useState } from 'react';
import { Eye, EyeOff, Reply } from 'lucide-react';
import { toast } from 'sonner';
import { Badge, Button, Modal, Stars, Textarea } from '@shared/ui';
import { date } from '@shared/format';
import { errMsg } from '@shared/api';
import { useSendMutation } from '../api';
import { DataTable, type Column } from '../components/DataTable';
import { PageHeader } from '../components/Layout';
import { useAuth } from '../lib/auth';

export default function Reviews() {
  const { can } = useAuth();
  const [send, { isLoading }] = useSendMutation();
  const [reply, setReply] = useState<any | null>(null);
  const [text, setText] = useState('');
  const patch = async (id: string, body: any, ok: string) => { try { await send({ path: `/admin/reviews/${id}`, method: 'PATCH', body }).unwrap(); toast.success(ok); return true; } catch (e) { toast.error(errMsg(e)); return false; } };
  const columns: Column[] = [
    { key: 'productName', header: 'Product', sortable: true },
    { key: 'rating', header: 'Rating', sortable: true, render: (r) => <Stars value={r.rating} /> },
    { key: 'text', wrap: true, header: 'Review', render: (r) => <span className="block max-w-md">{r.text}{r.reply && <span className="mt-1 block text-xs text-cobalt-600">Reply: {r.reply}</span>}</span> },
    { key: 'userName', header: 'By' },
    { key: 'hidden', header: 'Shown', render: (r) => (r.hidden ? <Badge tone="red">Hidden</Badge> : <Badge tone="green">Shown</Badge>) },
    { key: 'createdAt', header: 'Date', sortable: true, render: (r) => date(r.createdAt) },
  ];
  return (
    <>
      <PageHeader title="Reviews" text="Hide spam and reply to customers. Hidden reviews do not count in the rating." />
      <DataTable path="/admin/reviews" columns={columns} exportName="reviews" searchPlaceholder="Search review text or product"
        filters={[{ key: 'hidden', label: 'Shown', type: 'select', options: [{ value: 'false', label: 'Shown' }, { value: 'true', label: 'Hidden' }] }, { key: 'maxRating', label: 'Rating at most', type: 'number' }]}
        actions={(r) => can('review.update') ? <>
          <Button size="sm" variant="ghost" onClick={() => patch(r._id, { hidden: !r.hidden }, r.hidden ? 'Review shown' : 'Review hidden')}>{r.hidden ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}{r.hidden ? 'Show' : 'Hide'}</Button>
          <Button size="sm" variant="ghost" onClick={() => { setReply(r); setText(r.reply ?? ''); }}><Reply className="h-3.5 w-3.5" /> Reply</Button>
        </> : null} />
      <Modal open={!!reply} onClose={() => setReply(null)} title="Reply to review" footer={<><Button variant="ghost" onClick={() => setReply(null)}>Cancel</Button><Button loading={isLoading} onClick={async () => { if (await patch(reply._id, { reply: text }, 'Reply posted')) setReply(null); }}>Post reply</Button></>}>
        <p className="mb-3 rounded-field bg-paper p-3 text-sm dark:bg-night">“{reply?.text}” — {reply?.userName}</p>
        <Textarea rows={4} value={text} onChange={(e) => setText(e.target.value)} placeholder="Thanks for your review…" />
      </Modal>
    </>
  );
}
