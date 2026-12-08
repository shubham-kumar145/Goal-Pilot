// Makes rows/buttons glow and moves the "ghost cursor" to them, so people can watch GoalPilot work.
const pending = new Map<string, number>();

export function highlight(ids: string[], ms = 2600) {
  for (const id of ids.slice(0, 100)) {
    const started = Date.now();
    const tryFind = () => {
      const el = document.querySelector<HTMLElement>(`[data-gp-id="${CSS.escape(id)}"]`);
      if (el) {
        el.classList.add('gp-glow');
        clearTimeout(pending.get(id));
        pending.set(id, window.setTimeout(() => el.classList.remove('gp-glow'), ms));
      } else if (Date.now() - started < 2500) setTimeout(tryFind, 150); // page may still be loading
    };
    tryFind();
  }
}

let cursor: HTMLDivElement | null = null;
export function ghostTo(id?: string) {
  if (!id || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const started = Date.now();
  const go = () => {
    const el = document.querySelector<HTMLElement>(`[data-gp-id="${CSS.escape(id)}"]`);
    if (!el) { if (Date.now() - started < 2500) setTimeout(go, 150); return; }
    el.scrollIntoView({ block: 'center', behavior: 'smooth' });
    if (!cursor) {
      cursor = document.createElement('div');
      cursor.setAttribute('aria-hidden', 'true');
      cursor.className = 'pointer-events-none fixed z-[70] transition-all duration-700 ease-out';
      cursor.innerHTML = '<svg width="26" height="26" viewBox="0 0 24 24"><path d="M3 2l7 19 2.5-7.5L20 11z" fill="#2F5BFF" stroke="#fff" stroke-width="1.5"/></svg><span style="margin-left:14px;margin-top:-4px;display:inline-block;background:#14162B;color:#fff;font:600 11px Instrument Sans,sans-serif;padding:3px 7px;border-radius:999px">GoalPilot</span>';
      cursor.style.left = `${window.innerWidth - 80}px`;
      cursor.style.top = `${window.innerHeight - 80}px`;
      document.body.appendChild(cursor);
    }
    setTimeout(() => {
      const r = el.getBoundingClientRect();
      cursor!.style.left = `${r.left + Math.min(r.width / 2, 120)}px`;
      cursor!.style.top = `${r.top + r.height / 2}px`;
      cursor!.style.opacity = '1';
      clearTimeout((cursor as any)._t);
      (cursor as any)._t = setTimeout(() => { if (cursor) cursor.style.opacity = '0'; }, 3200);
    }, 350);
  };
  go();
}
