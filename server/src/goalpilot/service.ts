// GoalPilot orchestration: goal -> understand -> plan -> policy -> preview; then execute / answer / approve / undo.
import { GoalRun, GoalStep, Approval, getSettings } from '../models/System';
import type { Actor } from '../lib/actor';
import { audit } from '../lib/actor';
import { badRequest, forbidden, HttpError, notFound } from '../lib/errors';
import { rateLimit } from '../lib/redis';
import { can, ROLE_LABEL, Role, ADMIN_ROLES } from '../lib/rbac';
import { ymd } from '../lib/format';
import { emitToAdmins } from '../lib/socket';
import { understand } from './intent';
import { buildPlan, validateStep } from './planner';
import { checkStep } from './policy';
import { registry } from './registry';
import { enqueueRun } from './queue';
import { undoRun, dryRun as doDryRun } from './executor';
import type { GoalContext, Intent, PlannedStep } from './types';

// "Refund order #$1.ids.0" -> "Refund order from step 1"
const prettyTitle = (t: string) => t.replace(/#?\$(\d+)[\w.]*/g, 'from step $1').replace(/#?\$last[\w.]*/g, 'from the last goal');

const ROLE_RANK: Record<string, number> = { viewer: 1, support: 2, manager: 3, admin: 4 };

export interface GoalInput {
  goal: string;
  context?: { page?: string; selected?: string[]; selectedType?: GoalContext['selectedType']; lastRunId?: string };
  savedGoalId?: string;
}

export async function getRunView(runId: string) {
  const run = await GoalRun.findById(runId).lean();
  if (!run) throw notFound('Goal run');
  const steps = await GoalStep.find({ goalRunId: runId }).sort('index').lean();
  const approval = await Approval.findOne({ goalRunId: runId }).sort('-createdAt').lean();
  // Do not send big CSV text in the run view
  const light = steps.map((s) => ({ ...s, output: s.output?.csv ? { ...s.output, csv: undefined } : s.output, undoable: !!registry[s.action!]?.undo }));
  return { run, steps: light, approval, clicksTotal: run.clicksSaved };
}

async function buildContext(user: Actor, input: GoalInput): Promise<GoalContext> {
  const ctx: GoalContext = { today: ymd(new Date()), role: user.role, page: input.context?.page, selected: input.context?.selected?.slice(0, 100), selectedType: input.context?.selectedType };
  if (input.context?.lastRunId) {
    const last = await GoalRun.findOne({ _id: input.context.lastRunId, userId: user.id }).lean();
    if (last?.resultRefs) { ctx.lastRunId = String(last._id); ctx.lastResult = last.resultRefs as any; }
  }
  return ctx;
}

async function savePlan(run: InstanceType<typeof GoalRun>, steps: PlannedStep[], user: Actor) {
  const settings = await getSettings();
  await GoalStep.deleteMany({ goalRunId: String(run._id) });
  let blocked = false;
  const docs = [];
  for (let i = 0; i < steps.length; i++) {
    const s = steps[i];
    const def = registry[s.action];
    const pol = await checkStep(s.action, s.input, user, settings.ai?.extraApprovalActions ?? []);
    if (pol.status === 'blocked') blocked = true;
    docs.push({
      goalRunId: String(run._id), index: i, action: s.action, title: prettyTitle(def.title(s.input as any)), input: s.input,
      risk: def.risk, permissionResult: pol, status: 'pending',
    });
  }
  await GoalStep.insertMany(docs);
  run.plan = docs.map((d) => ({ action: d.action, title: d.title, risk: d.risk, policy: d.permissionResult.status }));
  run.status = blocked ? 'blocked' : 'planned';
  run.question = undefined as any;
}

/** Stages 1–4: understand, plan, check permissions, and return a preview. Nothing changes yet. */
export async function planGoal(user: Actor, input: GoalInput) {
  const goal = input.goal.trim().slice(0, 500);
  if (goal.length < 3) throw badRequest('Please type a goal');
  if ((await rateLimit(`gp:rate:${user.id}`, 20, 3600)) < 0) throw new HttpError(429, 'Limit reached: 20 goals per hour. Please wait a bit.');
  const ctx = await buildContext(user, input);
  const run = await GoalRun.create({
    userId: user.id, userName: user.name, goalText: goal, role: user.role, context: ctx, status: 'planned',
    parentRunId: ctx.lastRunId, savedGoalId: input.savedGoalId, recoveryLog: [], answers: [],
  });
  await planInto(run, user, goal, ctx);
  return getRunView(String(run._id));
}

async function planInto(run: InstanceType<typeof GoalRun>, user: Actor, goal: string, ctx: GoalContext, preset?: Partial<Intent['entities']>) {
  const settings = await getSettings();
  if (settings.ai?.enabled === false) throw badRequest('GoalPilot is turned off in Settings');
  const u = await understand(goal, ctx);
  if (preset) Object.assign(u.intent.entities, preset);
  run.intent = u.intent;
  run.aiMode = u.aiMode;
  run.notes = u.notes;
  if (u.question && !(preset && u.question.field === 'customerId' && preset.customerId)) {
    run.status = 'needs_input';
    run.question = { ...u.question, phase: 'plan' } as any;
    await run.save();
    return;
  }
  const p = await buildPlan(goal, u.intent, ctx, u.aiMode, settings.ai?.maxSteps ?? 15);
  run.aiMode = p.aiMode;
  run.notes = [...u.notes, ...p.notes];
  if (p.question) {
    run.status = 'needs_input';
    run.question = { ...p.question, values: [], phase: 'plan' } as any;
    await run.save();
    return;
  }
  await savePlan(run, p.steps, user);
  await run.save();
}

/** Reply to a GoalPilot question ("Which Rahul?" or a question during the run). */
export async function answerRun(user: Actor, runId: string, answer: string) {
  const run = await GoalRun.findById(runId);
  if (!run) throw notFound('Goal run');
  if (run.userId !== user.id) throw forbidden('Only the person who typed this goal can answer');
  if (run.status !== 'needs_input' || !run.question) throw badRequest('This goal is not waiting for an answer');
  const q = run.question as any;
  run.answers.push(answer);
  if (q.phase === 'run') {
    const step = await GoalStep.findOne({ goalRunId: runId, index: q.stepIndex });
    if (step) { step.output = { answer }; step.markModified('output'); await step.save(); }
    run.status = 'running';
    run.question = undefined as any;
    await run.save();
    await enqueueRun(runId, user);
    return getRunView(runId);
  }
  const ctx = run.context as GoalContext;
  const prev = (run.intent as Intent | undefined)?.entities ?? {};
  if (q.field === 'customerId') {
    const idx = q.options.indexOf(answer);
    const id = idx >= 0 ? q.values[idx] : q.values.includes(answer) ? answer : null;
    if (!id) throw badRequest('Please pick one of the options');
    await planInto(run, user, run.goalText!, ctx, { ...prev, customerId: id, customerName: q.options[idx >= 0 ? idx : 0]?.split(' · ')[0] });
  } else if (q.field === 'orderNo') {
    const n = Number(answer.replace(/\D/g, ''));
    if (!n) throw badRequest('Please type an order number');
    run.goalText = run.goalText!.replace(/#?\d{3,6}/, String(n)).includes(String(n)) ? run.goalText!.replace(/#?\d{3,6}/, `#${n}`) : `${run.goalText} #${n}`;
    await planInto(run, user, run.goalText!, ctx);
  } else {
    // Clarify: an option is a full new goal; free text is added to the goal.
    const isFullGoal = (q.options ?? []).includes(answer) && answer.split(' ').length > 3;
    run.goalText = isFullGoal ? answer : `${run.goalText} ${answer}`;
    await planInto(run, user, run.goalText!, ctx);
  }
  return getRunView(runId);
}

/** User edits in the preview: change inputs or remove steps. */
export async function editPlan(user: Actor, runId: string, edits: { remove?: number[]; inputs?: Record<string, Record<string, unknown>> }) {
  const run = await GoalRun.findById(runId);
  if (!run || run.userId !== user.id) throw notFound('Goal run');
  if (!['planned', 'blocked'].includes(run.status)) throw badRequest('Only a plan that has not run yet can be edited');
  const steps = await GoalStep.find({ goalRunId: runId }).sort('index').lean();
  const kept: PlannedStep[] = [];
  steps.forEach((s, i) => {
    if (edits.remove?.includes(i)) return;
    const input = { ...(s.input ?? {}), ...(edits.inputs?.[String(i)] ?? {}) };
    kept.push({ action: s.action!, input });
  });
  for (let i = 0; i < kept.length; i++) {
    const v = validateStep(kept[i], i);
    if (!v.ok) throw badRequest(v.error);
    kept[i].input = v.input;
  }
  await savePlan(run, kept, user);
  await run.save();
  return getRunView(runId);
}

/** Stage 5 starts: run the plan. Risky steps need confirm=true (the "Approve" click). */
export async function executeGoal(user: Actor, runId: string, opts: { confirm?: boolean }) {
  const run = await GoalRun.findById(runId);
  if (!run) throw notFound('Goal run');
  if (run.userId !== user.id) throw forbidden('Only the person who typed this goal can run it');
  if (run.status === 'blocked') throw badRequest('Some steps are blocked for your role. Send the plan for approval instead.');
  if (run.status !== 'planned') throw badRequest(`This goal is ${run.status}`);
  const steps = await GoalStep.find({ goalRunId: runId }).lean();
  const risky = steps.filter((s) => s.permissionResult?.status === 'needs_approval');
  if (risky.length && !opts.confirm) throw badRequest(`Please approve ${risky.length} risky step(s) before running`);
  run.status = 'running';
  if (risky.length) run.approvedBy = user.name;
  await run.save();
  await audit({ ...user, type: 'goalpilot', goalRunId: runId }, { action: 'goalpilot.run', targetType: 'goal', targetId: runId, targetLabel: run.goalText!, after: { steps: steps.length, approvedRiskySteps: risky.length } });
  await enqueueRun(runId, user);
  return getRunView(runId);
}

export const dryRunGoal = async (user: Actor, runId: string) => {
  const run = await GoalRun.findById(runId).lean();
  if (!run || run.userId !== user.id) throw notFound('Goal run');
  return { results: await doDryRun(runId, user) };
};

export async function undoGoal(user: Actor, runId: string) {
  const run = await GoalRun.findById(runId).lean();
  if (!run) throw notFound('Goal run');
  if (run.userId !== user.id && !can(user.role, 'approval.decide')) throw forbidden('Only the owner or a Manager can undo this goal');
  if (run.status !== 'done') throw badRequest('Only finished goals can be undone');
  try {
    const r = await undoRun(runId, user);
    await audit({ ...user, type: 'goalpilot', goalRunId: runId }, { action: 'goalpilot.undo', targetType: 'goal', targetId: runId, targetLabel: run.goalText!, after: r });
    return { ...r, view: await getRunView(runId) };
  } catch (e) {
    throw badRequest((e as Error).message);
  }
}

/** Blocked step -> "Send to Manager for approval". */
export async function requestApproval(user: Actor, runId: string, note?: string) {
  const run = await GoalRun.findById(runId);
  if (!run || run.userId !== user.id) throw notFound('Goal run');
  if (run.status !== 'blocked') throw badRequest('Only blocked plans need approval');
  const steps = await GoalStep.find({ goalRunId: runId }).sort('index').lean();
  const blocked = steps.filter((s) => s.permissionResult?.status === 'blocked');
  const need = blocked.reduce<Role>((r, s) => ((ROLE_RANK[s.permissionResult?.requiredRole ?? 'manager'] ?? 3) > ROLE_RANK[r] ? (s.permissionResult!.requiredRole as Role) : r), 'manager');
  const a = await Approval.create({
    goalRunId: runId, stepIndex: blocked[0]?.index ?? 0, goalText: run.goalText, requestedBy: user.id, requestedByName: user.name,
    approverRole: need, status: 'pending', note, summary: blocked.map((s) => `${s.title}: ${s.permissionResult?.reason}`).join(' | '),
  });
  run.status = 'awaiting_approval';
  await run.save();
  emitToAdmins('gp:approval', { approvalId: String(a._id), goalText: run.goalText, requestedBy: user.name, approverRole: need });
  return getRunView(runId);
}

export async function listApprovals(user: Actor) {
  const rank = ROLE_RANK[user.role] ?? 0;
  const roles = ADMIN_ROLES.filter((r) => (ROLE_RANK[r] ?? 0) <= rank);
  const items = await Approval.find({ $or: [{ approverRole: { $in: roles }, status: 'pending' }, { requestedBy: user.id }] }).sort('-createdAt').limit(50).lean();
  return { items };
}

/** Manager/Admin approves or rejects. Approve = the run executes with the approver's authority. */
export async function decideApproval(approver: Actor, approvalId: string, decision: 'approve' | 'reject', note?: string) {
  const a = await Approval.findById(approvalId);
  if (!a) throw notFound('Approval');
  if (a.status !== 'pending') throw badRequest(`Already ${a.status}`);
  if (!can(approver.role, 'approval.decide') || (ROLE_RANK[approver.role] ?? 0) < (ROLE_RANK[a.approverRole ?? 'manager'] ?? 3)) {
    throw forbidden(`Needs a ${ROLE_LABEL[a.approverRole as Role] ?? 'Manager'} or higher to decide`);
  }
  if (a.requestedBy === approver.id) throw forbidden('You cannot approve your own request');
  const run = await GoalRun.findById(a.goalRunId);
  if (!run) throw notFound('Goal run');
  a.status = decision === 'approve' ? 'approved' : 'rejected';
  a.decidedBy = approver.id;
  a.decidedByName = approver.name;
  a.decidedAt = new Date();
  a.note = note ?? a.note;
  await a.save();
  await audit(approver, { action: `goalpilot.approval.${decision}`, targetType: 'goal', targetId: String(run._id), targetLabel: run.goalText!, after: { approver: approver.name } });
  if (decision === 'reject') {
    run.status = 'cancelled';
    run.summary = `Rejected by ${approver.name}${note ? `: ${note}` : ''}`;
    await run.save();
    return getRunView(String(run._id));
  }
  // Re-check every step with the approver's authority, then run.
  const requester: Actor = { id: run.userId!, name: run.userName!, role: run.role as Role, type: 'goalpilot', approvedBy: approver.name, approverRole: approver.role };
  const steps = await GoalStep.find({ goalRunId: String(run._id) });
  for (const s of steps) {
    const pol = await checkStep(s.action!, s.input ?? {}, requester);
    s.permissionResult = { ...pol, status: pol.status === 'blocked' ? 'blocked' : 'allowed', reason: pol.status === 'blocked' ? pol.reason : `Approved by ${approver.name}` } as any;
    await s.save();
  }
  if (steps.some((s) => s.permissionResult?.status === 'blocked')) throw badRequest('Even with your approval some steps are not allowed');
  run.status = 'running';
  run.approvedBy = approver.name;
  await run.save();
  await enqueueRun(String(run._id), requester, approver.id);
  return getRunView(String(run._id));
}

export async function listRuns(user: Actor, q: { page?: number; status?: string; mine?: string }) {
  const f: Record<string, unknown> = {};
  if (q.mine === 'true' || !can(user.role, 'approval.decide')) f.userId = user.id;
  if (q.status) f.status = q.status;
  const page = Math.max(1, Number(q.page) || 1);
  const [items, total] = await Promise.all([GoalRun.find(f).sort('-createdAt').skip((page - 1) * 20).limit(20).lean(), GoalRun.countDocuments(f)]);
  const agg = await GoalRun.find({ ...f, status: 'done' }).select('clicksSaved timeTakenMs').lean();
  return {
    items, total, page, pages: Math.max(1, Math.ceil(total / 20)),
    stats: { done: agg.length, clicksSaved: agg.reduce((s, r) => s + (r.clicksSaved ?? 0), 0), avgSeconds: agg.length ? Math.round(agg.reduce((s, r) => s + (r.timeTakenMs ?? 0), 0) / agg.length / 1000) : 0 },
  };
}

export async function runAgain(user: Actor, runId: string) {
  const run = await GoalRun.findById(runId).lean();
  if (!run) throw notFound('Goal run');
  return planGoal(user, { goal: run.goalText!, context: { page: (run.context as any)?.page } });
}
