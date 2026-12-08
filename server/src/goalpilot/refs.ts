// Links between steps: "$1.ids" means "the ids from the output of step 1".
// "$last.customerIds" means "customer ids from the result of the previous goal" (follow-up goals).

const REF = /^\$(\d+|last)(?:\.([\w.[\]]+))?$/;
export const isRef = (v: unknown): v is string => typeof v === 'string' && REF.test(v);

function getPath(obj: any, path?: string) {
  if (!path) return obj;
  return path.split('.').reduce((o, k) => (o == null ? undefined : o[k]), obj);
}

export function resolveRefs(input: Record<string, unknown>, outputs: any[], last?: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(input ?? {})) {
    if (isRef(v)) {
      const [, which, path] = v.match(REF)!;
      out[k] = which === 'last' ? getPath(last ?? {}, path) : getPath(outputs[Number(which) - 1], path);
    } else if (Array.isArray(v)) {
      // allow ["$1.ids"] meaning the same as "$1.ids"
      if (v.length === 1 && isRef(v[0])) out[k] = resolveRefs({ x: v[0] }, outputs, last).x;
      else out[k] = v;
    } else out[k] = v;
  }
  return out;
}

export function refsIn(input: Record<string, unknown>) {
  return Object.values(input ?? {}).filter((v) => isRef(v) || (Array.isArray(v) && v.length === 1 && isRef(v[0])));
}

/** Merge two outputs of the same step (used when retrying only the failed part). */
export function mergeOutputs(a: any, b: any) {
  if (!a) return b;
  if (!b) return a;
  const out: Record<string, unknown> = { ...a };
  for (const [k, v] of Object.entries(b)) {
    const old = (a as any)[k];
    if (Array.isArray(old) && Array.isArray(v)) out[k] = [...old, ...v];
    else if (typeof old === 'number' && typeof v === 'number' && k !== 'total') out[k] = old + v;
    else out[k] = v;
  }
  return out;
}
