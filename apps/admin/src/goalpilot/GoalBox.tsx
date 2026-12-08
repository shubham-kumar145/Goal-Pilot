// Ctrl+K goal box: type (or say) a goal in plain English or Hinglish.
import { useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { CornerDownLeft, Mic, MicOff, Sparkles, Zap, Bookmark, Link2 } from 'lucide-react';
import { toast } from 'sonner';
import { Badge, Spinner } from '@shared/ui';
import { cn } from '@shared/cn';
import { errMsg } from '@shared/api';
import { useGetQuery, useSendMutation } from '../api';
import { useAppDispatch, useAppSelector } from '../store';
import { gp } from './gpSlice';

const EXAMPLES = [
  'Retry all failed payments from yesterday above ₹2,000',
  'Refund order #1042 fully',
  'Put 10% off on all headphones till Sunday',
  'Which products will run out this week?',
  'Compare sales of boAt vs JBL last 30 days and export',
  'Block customers with 3+ cancelled orders this month',
  'kal ke failed UPI payments retry karo',
];

export function GoalBox() {
  const open = useAppSelector((s) => s.gp.boxOpen);
  const selection = useAppSelector((s) => s.gp.selection);
  const lastDone = useAppSelector((s) => s.gp.lastDoneRunId);
  const dispatch = useAppDispatch();
  const loc = useLocation();
  const [goal, setGoal] = useState('');
  const [followUp, setFollowUp] = useState(true);
  const [listening, setListening] = useState(false);
  const [send, { isLoading }] = useSendMutation();
  const input = useRef<HTMLTextAreaElement>(null);
  const rec = useRef<any>(null);
  const { data: sugg } = useGetQuery({ path: '/goalpilot/suggestions' }, { skip: !open });
  const { data: saved } = useGetQuery({ path: '/goalpilot/saved' }, { skip: !open });

  useEffect(() => { if (open) setTimeout(() => input.current?.focus(), 30); }, [open]);
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') dispatch(gp.openBox(false)); };
    if (open) window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [open, dispatch]);

  const submit = async (text = goal) => {
    if (text.trim().length < 3) return;
    try {
      const view = await send({
        path: '/goalpilot/plan',
        body: {
          goal: text.trim(),
          context: {
            page: loc.pathname + loc.search,
            selected: selection.ids.length ? selection.ids : undefined,
            selectedType: selection.ids.length ? selection.type : undefined,
            lastRunId: followUp && lastDone ? lastDone : undefined,
          },
        },
      }).unwrap();
      dispatch(gp.startRun(view.run._id));
      setGoal('');
    } catch (e) {
      toast.error(errMsg(e));
    }
  };

  const voice = () => {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) return toast.error('Voice input is not supported in this browser. Try Chrome.');
    if (listening) { rec.current?.stop(); return; }
    const r = new SR();
    r.lang = 'en-IN'; // understands English and Hinglish well
    r.interimResults = true;
    r.onresult = (e: any) => setGoal(Array.from(e.results).map((x: any) => x[0].transcript).join(' '));
    r.onend = () => setListening(false);
    r.onerror = (e: any) => {
      setListening(false);
      const why: Record<string, string> = {
        'not-allowed': 'Microphone is blocked. Click the lock icon in the address bar, allow the microphone, and try again.',
        'service-not-allowed': 'Microphone is blocked. Click the lock icon in the address bar, allow the microphone, and try again.',
        'audio-capture': 'No microphone found. Plug one in or check Windows sound settings.',
        'no-speech': 'I did not hear anything. Speak after the button turns red.',
        network: 'Voice input needs Google speech servers, which this browser cannot reach (Brave blocks them). Use Chrome or Edge, or type your goal.',
      };
      toast.error(why[e?.error] ?? `Voice input failed (${e?.error ?? 'unknown'}). Try Chrome or Edge, or type your goal.`);
    };
    rec.current = r;
    try { r.start(); setListening(true); } catch { toast.error('Could not start the microphone. Try again.'); }
  };

  if (!open) return null;
  return (
    <div className="fixed inset-0 z-[55] flex items-start justify-center bg-ink/45 px-3 pt-[10vh] backdrop-blur-[3px]" onMouseDown={() => dispatch(gp.openBox(false))}>
      <div role="dialog" aria-label="Ask GoalPilot" onMouseDown={(e) => e.stopPropagation()} className="w-full max-w-2xl overflow-hidden rounded-2xl bg-white shadow-float animate-rise dark:bg-night-card">
        <div className="flex items-start gap-3 p-4">
          <Sparkles className="mt-2.5 h-5 w-5 shrink-0 text-cobalt-500" />
          <textarea
            ref={input} rows={2} value={goal} onChange={(e) => setGoal(e.target.value)} aria-label="Your goal"
            onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); submit(); } }}
            placeholder="What should GoalPilot do? e.g. Retry all failed payments from yesterday above ₹2,000"
            className="min-h-[56px] flex-1 resize-none bg-transparent py-2 font-display text-lg leading-snug outline-none placeholder:text-ink-muted/60"
          />
          <button onClick={voice} aria-label={listening ? 'Stop voice input' : 'Speak your goal'} className={cn('mt-1 grid h-10 w-10 place-items-center rounded-full transition', listening ? 'animate-pulse bg-rose text-white' : 'bg-ink/5 hover:bg-ink/10 dark:bg-white/10')}>
            {listening ? <MicOff className="h-[18px] w-[18px]" /> : <Mic className="h-[18px] w-[18px]" />}
          </button>
          <button onClick={() => submit()} disabled={isLoading || goal.trim().length < 3} aria-label="Plan this goal" className="mt-1 grid h-10 w-10 place-items-center rounded-full bg-cobalt-500 text-white disabled:opacity-40">
            {isLoading ? <Spinner className="h-[18px] w-[18px] text-white" /> : <CornerDownLeft className="h-[18px] w-[18px]" />}
          </button>
        </div>

        <div className="flex flex-wrap gap-2 px-4 pb-3 text-xs">
          {selection.ids.length > 0 && <Badge tone="blue">Using {selection.ids.length} selected {selection.type}s — say "these"</Badge>}
          {lastDone && (
            <button onClick={() => setFollowUp((f) => !f)} className={cn('inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 font-semibold', followUp ? 'bg-tag text-ink' : 'bg-ink/5 text-ink-muted dark:bg-white/10')}>
              <Link2 className="h-3 w-3" /> {followUp ? 'Follow-up on last goal (say "them")' : 'Not linked to last goal'}
            </button>
          )}
          <span className="ml-auto text-ink-muted">{sugg?.aiMode === 'gemini' ? `Planner: Google Gemini${sugg?.aiBackup ? ' · backup: Groq' : ''}` : sugg?.aiMode === 'groq' ? 'Planner: Groq' : 'Planner: built-in (no API key)'} · Enter to plan</span>
        </div>

        <div className="scroll-thin max-h-[46vh] overflow-y-auto border-t border-paper-line bg-paper/60 p-2 dark:border-night-line dark:bg-night/40">
          {!!sugg?.items?.length && (
            <Section title="From your live data" icon={<Zap className="h-3.5 w-3.5 text-tag-deep" />}>
              {sugg.items.map((s: any) => <Row key={s.text} onClick={() => submit(s.goal)} main={s.text} sub={s.goal} />)}
            </Section>
          )}
          {!!saved?.items?.length && (
            <Section title="Saved goals" icon={<Bookmark className="h-3.5 w-3.5 text-cobalt-500" />}>
              {saved.items.map((s: any) => <Row key={s._id} onClick={() => submit(s.goalText)} main={s.name} sub={`${s.goalText}${s.schedule?.enabled ? ` · daily at ${String(s.schedule.hour).padStart(2, '0')}:${String(s.schedule.minute).padStart(2, '0')}` : ''}`} />)}
            </Section>
          )}
          <Section title="Try these">
            {EXAMPLES.map((g) => <Row key={g} onClick={() => setGoal(g)} main={g} />)}
          </Section>
        </div>
      </div>
    </div>
  );
}

const Section = ({ title, icon, children }: { title: string; icon?: React.ReactNode; children: React.ReactNode }) => (
  <div className="mb-1">
    <p className="flex items-center gap-1.5 px-3 pb-1 pt-2 text-xs font-semibold text-ink-muted">{icon}{title}</p>
    {children}
  </div>
);
const Row = ({ main, sub, onClick }: { main: string; sub?: string; onClick: () => void }) => (
  <button onClick={onClick} className="block w-full rounded-field px-3 py-2 text-left hover:bg-white dark:hover:bg-night-card">
    <span className="block text-sm font-medium">{main}</span>
    {sub && sub !== main && <span className="block truncate text-xs text-ink-muted">{sub}</span>}
  </button>
);
