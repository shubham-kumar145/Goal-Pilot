// Pick, drop or paste pictures; they are uploaded (Cloudinary) and the URLs handed back.
// The first picture is the cover shown in the store. Drag order with the arrows.
import { useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, ImagePlus, Link2, Loader2, Star, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { cn } from './cn';
import { imgSrc, uploadImage } from './api';

interface Props {
  value: string[];
  onChange: (urls: string[]) => void;
  app: 'admin' | 'store';
  folder?: 'products' | 'refunds';
  max?: number;
  accent?: 'cobalt' | 'emerald';
  allowUrl?: boolean;
  compact?: boolean;
}

export function ImageUploader({ value, onChange, app, folder = 'products', max = 6, accent = 'cobalt', allowUrl = true, compact }: Props) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(0);
  const [drag, setDrag] = useState(false);
  const [url, setUrl] = useState('');
  const left = max - value.length;

  const add = async (files: FileList | File[]) => {
    const list = Array.from(files).filter((f) => f.type.startsWith('image/')).slice(0, left);
    if (!list.length) { if (left <= 0) toast.error(`Up to ${max} pictures`); return; }
    setBusy((b) => b + list.length);
    const out: string[] = [];
    for (const f of list) {
      try { out.push(await uploadImage(app, f, folder)); } catch (e) { toast.error((e as Error).message); } finally { setBusy((b) => b - 1); }
    }
    if (out.length) onChange([...value, ...out]);
  };
  const move = (i: number, d: -1 | 1) => { const n = [...value]; [n[i], n[i + d]] = [n[i + d], n[i]]; onChange(n); };
  const ring = accent === 'emerald' ? 'border-emerald-500 bg-emerald-50/60 dark:bg-emerald-500/10' : 'border-cobalt-500 bg-cobalt-50/60 dark:bg-cobalt-500/10';

  return (
    <div onPaste={(e) => { if (e.clipboardData.files.length) { e.preventDefault(); add(e.clipboardData.files); } }}>
      <div className={cn('grid gap-3', compact ? 'grid-cols-4' : 'grid-cols-3 sm:grid-cols-4')}>
        {value.map((src, i) => (
          <figure key={src + i} className="group relative aspect-square overflow-hidden rounded-xl border border-paper-line bg-paper dark:border-night-line dark:bg-night">
            <img src={imgSrc(src)} alt={`Picture ${i + 1}`} className="h-full w-full object-cover" />
            {i === 0 && folder === 'products' && <span className="absolute left-1.5 top-1.5 inline-flex items-center gap-1 rounded-full bg-tag px-2 py-0.5 text-[10px] font-bold text-ink"><Star className="h-3 w-3" /> Cover</span>}
            <div className="absolute inset-x-0 bottom-0 flex justify-between bg-gradient-to-t from-black/60 to-transparent p-1.5 opacity-100 transition sm:opacity-0 sm:group-hover:opacity-100">
              <span className="flex gap-1">
                {i > 0 && <button type="button" aria-label="Move left" onClick={() => move(i, -1)} className="rounded-md bg-white/90 p-1 text-ink"><ArrowLeft className="h-3.5 w-3.5" /></button>}
                {i < value.length - 1 && <button type="button" aria-label="Move right" onClick={() => move(i, 1)} className="rounded-md bg-white/90 p-1 text-ink"><ArrowRight className="h-3.5 w-3.5" /></button>}
              </span>
              <button type="button" aria-label={`Remove picture ${i + 1}`} onClick={() => onChange(value.filter((_, j) => j !== i))} className="rounded-md bg-white/90 p-1 text-rose"><Trash2 className="h-3.5 w-3.5" /></button>
            </div>
          </figure>
        ))}
        {Array.from({ length: busy }).map((_, i) => (
          <div key={`b${i}`} className="grid aspect-square place-items-center rounded-xl border border-dashed border-paper-line bg-paper dark:border-night-line dark:bg-night"><Loader2 className="h-6 w-6 animate-spin text-ink-muted" /></div>
        ))}
        {left - busy > 0 && (
          <button type="button" onClick={() => input.current?.click()}
            onDragOver={(e) => { e.preventDefault(); setDrag(true); }} onDragLeave={() => setDrag(false)}
            onDrop={(e) => { e.preventDefault(); setDrag(false); add(e.dataTransfer.files); }}
            className={cn('flex aspect-square flex-col items-center justify-center gap-1.5 rounded-xl border-2 border-dashed p-2 text-center text-xs font-medium text-ink-muted transition hover:text-ink dark:hover:text-white', drag ? ring : 'border-paper-line hover:border-ink/30 dark:border-night-line')}>
            <ImagePlus className="h-6 w-6" />
            {value.length ? 'Add more' : 'Add pictures'}
            <span className="text-[10px] font-normal opacity-70">drop, paste or click</span>
          </button>
        )}
      </div>
      <input ref={input} type="file" accept="image/png,image/jpeg,image/webp,image/gif" multiple hidden onChange={(e) => { if (e.target.files) add(e.target.files); e.target.value = ''; }} />
      {allowUrl && left > 0 && (
        <div className="mt-2 flex gap-2">
          <div className="relative flex-1">
            <Link2 className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-muted" />
            <input value={url} onChange={(e) => setUrl(e.target.value)} placeholder="…or paste an image link (https://)" aria-label="Image link"
              className="h-9 w-full rounded-field border border-paper-line bg-white pl-8 pr-2 text-xs text-ink outline-none focus:border-cobalt-500 dark:border-night-line dark:bg-night dark:text-white" />
          </div>
          <button type="button" disabled={!/^https:\/\/\S+$/.test(url)} onClick={() => { onChange([...value, url.trim()]); setUrl(''); }}
            className="h-9 rounded-field border border-paper-line px-3 text-xs font-semibold disabled:opacity-40 dark:border-night-line">Add link</button>
        </div>
      )}
    </div>
  );
}
