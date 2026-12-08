// Saved goals with a daily time ("Every morning, retry failed payments from last night").
// Runs every minute from index.ts. Risky plans are not auto-run: they wait for a human.
import { SavedGoal, GoalRun } from '../models/System';
import { User } from '../models/User';
import { planGoal, executeGoal } from './service';
import type { Role } from '../lib/rbac';

export async function runScheduledGoals(now = new Date()) {
  const due = await SavedGoal.find({ 'schedule.enabled': true, 'schedule.hour': now.getHours(), 'schedule.minute': { $lte: now.getMinutes() } }).lean();
  for (const g of due) {
    if (g.lastRunAt && new Date(g.lastRunAt).toDateString() === now.toDateString()) continue;
    await SavedGoal.updateOne({ _id: g._id }, { $set: { lastRunAt: now } });
    const u = await User.findById(g.userId).lean();
    if (!u || u.blocked) continue;
    const actor = { id: String(u._id), name: u.name, role: u.role as Role, type: 'human' as const };
    try {
      const view = await planGoal(actor, { goal: g.goalText!, savedGoalId: String(g._id) });
      const risky = view.steps.some((s) => s.permissionResult?.status !== 'allowed');
      if (view.run.status === 'planned' && !risky) await executeGoal(actor, String(view.run._id), {});
      else await GoalRun.updateOne({ _id: view.run._id }, { $push: { notes: 'Scheduled run is waiting for a human because it has risky or blocked steps.' } });
    } catch (e) {
      console.error('scheduled goal failed', g.goalText, (e as Error).message);
    }
  }
}
