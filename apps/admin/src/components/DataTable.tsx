// Every admin table: search, filters in the URL, sort, pagination, column show/hide, row select, CSV export.
// Rows carry data-gp-id="row-<id>" so GoalPilot can highlight them.
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowDown, ArrowUp, Columns3, Download, Search, SlidersHorizontal, X } from 'lucide-react';
import { Button, Card, Empty, Input, Pagination, Select, Skeleton } from '@shared/ui';
import { cn } from '@shared/cn';
import { useGetQuery } from '../api';
import { apiUrl } from '@shared/api';
import { useAppDispatch } from '../store';
import { gp } from '../goalpilot/gpSlice';

export interface Column<T = any> {
  key: string;
  header: string;
  render?: (row: T) => ReactNode;
  sortable?: boolean;
  className?: string;
  defaultHidden?: boolean;
  csv?: (row: T) => string | number | undefined;
  /** Allow long text to wrap (default: one line) */
  wrap?: boolean;
}
export interface Filter {
  key: string;
  label: string;
  type: 'select' | 'date' | 'number' | 'text';
  options?: { value: string; label: string }[];
  placeholder?: string;
}

interface Props<T> {
  path: string;
  columns: Column<T>[];
  filters?: Filter[];
  searchPlaceholder?: string;
  selectType?: 'order' | 'payment' | 'product' | 'customer' | 'refund';
  rowLink?: (row: T) => string;
  /** Click anywhere on a row (e.g. open a details drawer). */
  onRowClick?: (row: T) => void;
  /** Highlight the row whose drawer is open */
  activeId?: string;
  actions?: (row: T) => ReactNode;
  bulkActions?: (ids: string[], clear: () => void) => ReactNode;
  exportName?: string;
  serverExport?: string; // report name for /admin/reports/export
  fixedParams?: Record<string, unknown>;
  emptyText?: string;
  pageSize?: number;
  headerExtra?: ReactNode;
}


export function DataTable<T extends { _id: string }>(p: Props<T>) {
  const [sp, setSp] = useSearchParams();
  const dispatch = useAppDispatch();
  const navigate = useNavigate();
  const params = useMemo(() => ({ ...Object.fromEntries(sp.entries()), limit: p.pageSize ?? 20, ...(p.fixedParams ?? {}) }), [sp, p.fixedParams, p.pageSize]);
  const { data, isFetching, isError, error } = useGetQuery({ path: p.path, params });
  const [selected, setSelected] = useState<string[]>([]);
  const [hidden, setHidden] = useState<string[]>(p.columns.filter((c) => c.defaultHidden).map((c) => c.key));
  const [showCols, setShowCols] = useState(false);
  const [showFilters, setShowFilters] = useState(() => !!p.filters?.some((f) => sp.get(f.key)));
  const [q, setQ] = useState(sp.get('q') ?? '');
  const qTimer = useRef<number>();

  useEffect(() => { setQ(sp.get('q') ?? ''); }, [sp]);
  useEffect(() => { if (p.filters?.some((f) => sp.get(f.key))) setShowFilters(true); }, [sp, p.filters]);
  // Tell GoalPilot which rows are selected ("refund these")
  useEffect(() => { dispatch(gp.setSelection({ ids: selected, type: p.selectType })); }, [selected, p.selectType, dispatch]);
  useEffect(() => () => { dispatch(gp.setSelection({ ids: [] })); }, [dispatch]);

  const set = (k: string, v?: string) => {
    const n = new URLSearchParams(sp);
    if (v === undefined || v === '') n.delete(k); else n.set(k, v);
    if (k !== 'page') n.delete('page');
    setSp(n, { replace: true });
  };
  const sort = sp.get('sort') ?? '';
  const toggleSort = (k: string) => set('sort', sort === k ? `-${k}` : sort === `-${k}` ? '' : k);
  const rows: T[] = data?.items ?? [];
  const cols = p.columns.filter((c) => !hidden.includes(c.key));
  const allOnPage = rows.length > 0 && rows.every((r) => selected.includes(r._id));
  const activeFilters = (p.filters ?? []).filter((f) => sp.get(f.key));

  const clickable = !!(p.rowLink || p.onRowClick);
  // A click on the row opens it, unless the click was on a checkbox, button, link, select or text being selected.
  const rowClick = (e: React.MouseEvent, r: T) => {
    if (!clickable) return;
    if ((e.target as HTMLElement).closest('a,button,input,select,textarea,label,[data-no-row-click]')) return;
    if (window.getSelection()?.toString()) return;
    if (p.onRowClick) return p.onRowClick(r);
    const to = p.rowLink!(r);
    if (e.ctrlKey || e.metaKey) window.open(to, '_blank'); else navigate(to);
  };

  const exportCsv = () => {
    const header = p.columns.map((c) => c.header);
    const lines = rows.map((r) => p.columns.map((c) => {
      const v = c.csv ? c.csv(r) : (r as any)[c.key];
      const s = v === undefined || v === null ? '' : String(v);
      return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    }).join(','));
    const blob = new Blob([[header.join(','), ...lines].join('\n')], { type: 'text/csv' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `${p.exportName ?? 'export'}.csv`;
    a.click();
  };

  return (
    <Card className="overflow-hidden">
      <div className="flex flex-wrap items-center gap-2 border-b border-paper-line p-3 dark:border-night-line">
        <div className="relative min-w-[200px] flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted" />
          <Input aria-label="Search" value={q} placeholder={p.searchPlaceholder ?? 'Search'} className="pl-9"
            onChange={(e) => { setQ(e.target.value); clearTimeout(qTimer.current); const v = e.target.value; qTimer.current = window.setTimeout(() => set('q', v), 350); }} />
        </div>
        {!!p.filters?.length && (
          <Button variant="outline" size="md" onClick={() => setShowFilters((s) => !s)} aria-expanded={showFilters}>
            <SlidersHorizontal className="h-4 w-4" /> Filters{activeFilters.length ? ` (${activeFilters.length})` : ''}
          </Button>
        )}
        <div className="relative">
          <Button variant="outline" size="icon" aria-label="Show or hide columns" onClick={() => setShowCols((s) => !s)}><Columns3 className="h-4 w-4" /></Button>
          {showCols && (
            <div className="absolute right-0 z-20 mt-2 w-52 rounded-field border border-paper-line bg-white p-2 shadow-pop dark:border-night-line dark:bg-night-card" onMouseLeave={() => setShowCols(false)}>
              {p.columns.map((c) => (
                <label key={c.key} className="flex cursor-pointer items-center gap-2 rounded-lg px-2 py-1.5 text-sm hover:bg-ink/5 dark:hover:bg-white/5">
                  <input type="checkbox" checked={!hidden.includes(c.key)} onChange={() => setHidden((h) => (h.includes(c.key) ? h.filter((x) => x !== c.key) : [...h, c.key]))} />
                  {c.header}
                </label>
              ))}
            </div>
          )}
        </div>
        <Button variant="outline" size="md" onClick={exportCsv} disabled={!rows.length}><Download className="h-4 w-4" /> CSV</Button>
        {p.serverExport && (
          <a className="hidden text-sm font-medium text-cobalt-600 hover:underline sm:inline" href={apiUrl(`/admin/reports/export?app=admin&report=${p.serverExport}&${new URLSearchParams(Object.fromEntries(sp.entries())).toString()}`)}>Export all</a>
        )}
        {p.headerExtra}
      </div>

      {showFilters && !!p.filters?.length && (
        <div className="flex flex-wrap items-end gap-3 border-b border-paper-line bg-paper/60 p-3 dark:border-night-line dark:bg-night/40">
          {p.filters.map((f) => (
            <label key={f.key} className="text-xs font-medium text-ink-muted">
              <span className="mb-1 block">{f.label}</span>
              {f.type === 'select' ? (
                <Select value={sp.get(f.key) ?? ''} onChange={(e) => set(f.key, e.target.value)} className="h-9 min-w-[140px]">
                  <option value="">All</option>
                  {f.options?.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                </Select>
              ) : (
                <Input type={f.type === 'text' ? 'text' : f.type} value={sp.get(f.key) ?? ''} placeholder={f.placeholder} onChange={(e) => set(f.key, e.target.value)} className="h-9 w-[150px]" />
              )}
            </label>
          ))}
          {activeFilters.length > 0 && (
            <Button variant="ghost" size="sm" onClick={() => { const n = new URLSearchParams(sp); for (const f of p.filters!) n.delete(f.key); setSp(n); }}>
              <X className="h-4 w-4" /> Clear filters
            </Button>
          )}
        </div>
      )}

      {selected.length > 0 && (
        <div className="flex flex-wrap items-center gap-3 border-b border-cobalt-100 bg-cobalt-50 px-4 py-2 text-sm dark:border-night-line dark:bg-cobalt-500/10">
          <b>{selected.length} selected</b>
          <span className="text-ink-muted">Tip: press Ctrl+K and type a goal with "these" to act on them.</span>
          <div className="ml-auto flex gap-2">{p.bulkActions?.(selected, () => setSelected([]))}<Button size="sm" variant="ghost" onClick={() => setSelected([])}>Clear</Button></div>
        </div>
      )}

      <div className="scroll-thin overflow-x-auto">
        <table className="w-full min-w-[720px] text-left text-sm">
          <thead className="sticky top-0 z-[1] bg-paper text-xs text-ink-muted dark:bg-night-soft dark:text-white/50">
            <tr>
              {p.selectType && (
                <th className="w-10 px-4 py-2.5">
                  <input type="checkbox" aria-label="Select all on this page" checked={allOnPage} onChange={() => setSelected(allOnPage ? selected.filter((id) => !rows.some((r) => r._id === id)) : [...new Set([...selected, ...rows.map((r) => r._id)])])} />
                </th>
              )}
              {cols.map((c) => (
                <th key={c.key} className={cn('whitespace-nowrap px-4 py-2.5 font-semibold', c.className)}>
                  {c.sortable ? (
                    <button className="inline-flex items-center gap-1 hover:text-ink dark:hover:text-white" onClick={() => toggleSort(c.key)}>
                      {c.header}
                      {sort === c.key ? <ArrowUp className="h-3 w-3" /> : sort === `-${c.key}` ? <ArrowDown className="h-3 w-3" /> : null}
                    </button>
                  ) : c.header}
                </th>
              ))}
              {p.actions && <th className="px-4 py-2.5 text-right font-semibold">Actions</th>}
            </tr>
          </thead>
          <tbody className={cn('divide-y divide-paper-line dark:divide-night-line', isFetching && rows.length > 0 && 'opacity-60 transition-opacity')}>
            {!data && !isError && Array.from({ length: 6 }).map((_, i) => (
              <tr key={i}><td colSpan={cols.length + 2} className="px-4 py-3"><Skeleton className="h-6 w-full" /></td></tr>
            ))}
            {rows.map((r) => (
              <tr key={r._id} data-gp-id={`row-${r._id}`} onClick={(e) => rowClick(e, r)}
                tabIndex={clickable ? 0 : undefined} onKeyDown={(e) => { if (clickable && e.key === 'Enter' && e.target === e.currentTarget) rowClick(e as any, r); }}
                className={cn('transition-colors hover:bg-paper/80 dark:hover:bg-white/[.03]', clickable && 'cursor-pointer focus-visible:bg-cobalt-50/60 focus-visible:outline-none', selected.includes(r._id) && 'bg-cobalt-50/60 dark:bg-cobalt-500/5', p.activeId === r._id && 'bg-cobalt-50 shadow-[inset_3px_0_0_#2F5BFF] dark:bg-cobalt-500/10')}>
                {p.selectType && (
                  <td className="px-4 py-3"><input type="checkbox" aria-label="Select row" checked={selected.includes(r._id)} onChange={() => setSelected((s) => (s.includes(r._id) ? s.filter((x) => x !== r._id) : [...s, r._id]))} /></td>
                )}
                {cols.map((c, i) => (
                  <td key={c.key} className={cn('px-4 py-3 align-middle', c.wrap ? 'whitespace-normal' : 'whitespace-nowrap', c.className)}>
                    {i === 0 && p.rowLink ? <Link className="font-semibold text-ink hover:text-cobalt-600 dark:text-white" to={p.rowLink(r)}>{c.render ? c.render(r) : (r as any)[c.key]}</Link> : c.render ? c.render(r) : String((r as any)[c.key] ?? '—')}
                  </td>
                ))}
                {p.actions && <td className="px-4 py-3 text-right"><div className="flex justify-end gap-1.5">{p.actions(r)}</div></td>}
              </tr>
            ))}
          </tbody>
        </table>
        {isError && <Empty title="Could not load this list" text={(error as any)?.data?.error ?? 'Check that the API is running.'} />}
        {data && !rows.length && <Empty title="Nothing here" text={p.emptyText ?? 'No records match these filters. Clear filters or try another search.'} />}
      </div>
      {data && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-paper-line px-4 py-3 text-sm text-ink-muted dark:border-night-line">
          <span>{data.total?.toLocaleString('en-IN')} total</span>
          <Pagination page={data.page ?? 1} pages={data.pages ?? 1} onPage={(n) => set('page', String(n))} />
        </div>
      )}
    </Card>
  );
}
