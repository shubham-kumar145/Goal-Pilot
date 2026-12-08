import { Role } from './rbac';
import { AuditLog } from '../models/System';

// "Who is doing this?" Passed into every service so humans and GoalPilot follow the same rules.
export interface Actor {
  id: string;
  name: string;
  role: Role;
  type: 'human' | 'goalpilot' | 'system';
  goalRunId?: string;
  approvedBy?: string; // set when a Manager/Admin approved a blocked GoalPilot step
  approverRole?: Role;
}

export const systemActor: Actor = { id: 'system', name: 'System', role: 'admin', type: 'system' };

export async function audit(
  actor: Actor,
  entry: {
    action: string;
    targetType: string;
    targetId: string;
    targetLabel?: string;
    before?: unknown;
    after?: unknown;
    undoable?: boolean;
  },
) {
  return AuditLog.create({
    actorId: actor.id,
    actorName: actor.type === 'goalpilot' ? `GoalPilot (for ${actor.name})` : actor.name,
    actorRole: actor.role,
    actorType: actor.type,
    goalRunId: actor.goalRunId,
    ...entry,
    time: new Date(),
  });
}
