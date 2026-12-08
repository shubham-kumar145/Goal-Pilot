// AuditLog, GoalPilot models (GoalRun, GoalStep, Approval, SavedGoal) and Settings.
import { Schema, model } from 'mongoose';

const auditSchema = new Schema({
  actorId: String,
  actorName: String,
  actorRole: String,
  actorType: { type: String, enum: ['human', 'goalpilot', 'system'], default: 'human' },
  action: { type: String, index: true },
  targetType: String,
  targetId: String,
  targetLabel: String,
  before: Schema.Types.Mixed,
  after: Schema.Types.Mixed,
  goalRunId: { type: String, index: true },
  undoable: { type: Boolean, default: false },
  undoneAt: Date,
  time: { type: Date, default: Date.now, index: true },
});
export const AuditLog = model('AuditLog', auditSchema);

const goalRunSchema = new Schema(
  {
    userId: { type: String, index: true },
    userName: String,
    goalText: String,
    role: String,
    context: Schema.Types.Mixed,
    intent: Schema.Types.Mixed,
    plan: [Schema.Types.Mixed],
    status: {
      type: String,
      enum: ['planned', 'needs_input', 'running', 'done', 'failed', 'blocked', 'awaiting_approval', 'cancelled', 'undone'],
      default: 'planned',
      index: true,
    },
    question: { text: String, options: [String], values: [String], field: String, phase: String, stepIndex: Number },
    notes: [String],
    resultRefs: Schema.Types.Mixed,
    resumeIndex: Number,
    answers: [String],
    summary: String,
    clicksSaved: { type: Number, default: 0 },
    timeTakenMs: Number,
    aiMode: String,
    parentRunId: String,
    savedGoalId: String,
    recoveryLog: [{ at: Date, stepIndex: Number, kind: String, message: String, _id: false }],
    dryRun: Schema.Types.Mixed,
    approvedBy: String,
    finishedAt: Date,
  },
  { timestamps: true },
);
export const GoalRun = model('GoalRun', goalRunSchema);

const goalStepSchema = new Schema(
  {
    goalRunId: { type: String, index: true },
    index: Number,
    action: String,
    title: String,
    input: Schema.Types.Mixed,
    output: Schema.Types.Mixed,
    risk: String,
    permissionResult: { status: String, reason: String, requiredRole: String },
    verifyResult: { ok: Boolean, detail: String },
    attempts: { type: Number, default: 0 },
    status: {
      type: String,
      enum: ['pending', 'running', 'done', 'failed', 'skipped', 'rolled_back', 'undone'],
      default: 'pending',
    },
    error: String,
    resultText: String,
    undoData: Schema.Types.Mixed,
    clicksSaved: { type: Number, default: 0 },
    startedAt: Date,
    finishedAt: Date,
  },
  { timestamps: true, minimize: false },
);
export const GoalStep = model('GoalStep', goalStepSchema);

const approvalSchema = new Schema(
  {
    goalRunId: { type: String, index: true },
    stepIndex: Number,
    goalText: String,
    summary: String,
    requestedBy: String,
    requestedByName: String,
    approverRole: String,
    status: { type: String, enum: ['pending', 'approved', 'rejected'], default: 'pending', index: true },
    decidedBy: String,
    decidedByName: String,
    decidedAt: Date,
    note: String,
  },
  { timestamps: true },
);
export const Approval = model('Approval', approvalSchema);

const savedGoalSchema = new Schema(
  {
    userId: { type: String, index: true },
    name: String,
    goalText: String,
    schedule: { enabled: { type: Boolean, default: false }, hour: Number, minute: Number },
    lastRunAt: Date,
  },
  { timestamps: true },
);
export const SavedGoal = model('SavedGoal', savedGoalSchema);

const settingSchema = new Schema({
  _id: { type: String, default: 'main' },
  store: { name: String, email: String, phone: String, address: String },
  ai: {
    enabled: { type: Boolean, default: true },
    model: String,
    maxSteps: { type: Number, default: 15 },
    extraApprovalActions: [String],
  },
});
export const Setting = model('Setting', settingSchema);

export async function getSettings() {
  let s = await Setting.findById('main').lean();
  if (!s) {
    await Setting.create({
      _id: 'main',
      store: { name: 'GoalPilot Gadgets', email: 'support@goalpilot.dev', phone: '+91 98765 43210', address: 'Ranchi, Jharkhand' },
      ai: { enabled: true, model: '', maxSteps: 15, extraApprovalActions: [] },
    });
    s = await Setting.findById('main').lean();
  }
  return s!;
}
