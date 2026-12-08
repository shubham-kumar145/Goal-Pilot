// Stage 3 — Check permissions BEFORE anything runs (and again right before each step runs).
import type { Actor } from '../lib/actor';
import { can, lowestRoleWith, ROLE_LABEL, Role, Permission } from '../lib/rbac';
import { registry } from './registry';
import { refsIn } from './refs';

export type PolicyStatus = 'allowed' | 'needs_approval' | 'blocked';
export interface PolicyResult { status: PolicyStatus; reason?: string; requiredRole?: Role }

export const MAX_BULK = 100;

/** The role whose permissions apply: the approver's role if a Manager/Admin approved this run. */
export const effectiveActor = (a: Actor): Actor => (a.approvedBy && a.approverRole ? { ...a, role: a.approverRole } : a);

export async function checkStep(action: string, input: Record<string, unknown>, actor: Actor, extraApproval: string[] = []): Promise<PolicyResult> {
  const def = registry[action];
  if (!def) return { status: 'blocked', reason: `Unknown action ${action}` };
  const eff = effectiveActor(actor);
  if (def.permission !== 'any' && !can(eff.role, def.permission as Permission)) {
    const need = lowestRoleWith(def.permission as Permission);
    return {
      status: 'blocked',
      reason: `${ROLE_LABEL[eff.role]} cannot "${def.title(input as any)}" (needs ${def.permission}).${need ? ` Ask a ${ROLE_LABEL[need]}.` : ''}`,
      requiredRole: need ?? 'admin',
    };
  }
  // Limits (like the ₹2,000 refund limit) can only be checked when inputs are known.
  if (def.limitCheck && refsIn(input).length === 0) {
    try {
      const r = await def.limitCheck(input as any, eff);
      if (!r.ok) return { status: 'blocked', reason: r.reason, requiredRole: 'manager' };
    } catch (e) {
      return { status: 'blocked', reason: (e as Error).message };
    }
  }
  for (const v of Object.values(input)) {
    if (Array.isArray(v) && v.length > MAX_BULK) return { status: 'blocked', reason: `This touches ${v.length} records; more than ${MAX_BULK} needs extra approval.`, requiredRole: 'admin' };
  }
  if (def.risk === 'high' || extraApproval.includes(action)) {
    return { status: 'needs_approval', reason: 'Risky step: needs your "Approve" click before it runs.' };
  }
  return { status: 'allowed' };
}
