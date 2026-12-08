import { Router } from 'express';
import { z } from 'zod';
import { ah, notFound } from '../lib/errors';
import { parse } from '../lib/validate';
import { actorOf, requirePerm } from '../middleware/auth';
import { GoalStep, SavedGoal } from '../models/System';
import { env } from '../config/env';
import * as gp from './service';
import { suggestions } from './suggestions';
import { registryInfo } from './registry';

export const goalpilotRouter = Router();
goalpilotRouter.use(requirePerm('goalpilot.use'));

const contextSchema = z.object({
  page: z.string().max(300).optional(),
  selected: z.array(z.string()).max(200).optional(),
  selectedType: z.enum(['order', 'payment', 'product', 'customer', 'refund']).optional(),
  lastRunId: z.string().optional(),
}).optional();

// Stages 1-4: goal -> plan (nothing changes)
goalpilotRouter.post('/plan', ah(async (req, res) => {
  const b = parse(z.object({ goal: z.string().min(3).max(500), context: contextSchema }), req.body);
  res.status(201).json(await gp.planGoal(actorOf(req), b));
}));

goalpilotRouter.get('/runs', ah(async (req, res) => res.json(await gp.listRuns(actorOf(req), req.query as any))));
goalpilotRouter.get('/runs/:id', ah(async (req, res) => res.json(await gp.getRunView(req.params.id))));
goalpilotRouter.patch('/runs/:id/plan', ah(async (req, res) => {
  const b = parse(z.object({ remove: z.array(z.number().int()).optional(), inputs: z.record(z.record(z.any())).optional() }), req.body);
  res.json(await gp.editPlan(actorOf(req), req.params.id, b));
}));
goalpilotRouter.post('/runs/:id/dry-run', ah(async (req, res) => res.json(await gp.dryRunGoal(actorOf(req), req.params.id))));
goalpilotRouter.post('/runs/:id/execute', ah(async (req, res) => {
  const b = parse(z.object({ confirm: z.boolean().optional() }), req.body ?? {});
  res.status(202).json(await gp.executeGoal(actorOf(req), req.params.id, b));
}));
goalpilotRouter.post('/runs/:id/answer', ah(async (req, res) => {
  const b = parse(z.object({ answer: z.string().min(1).max(300) }), req.body);
  res.json(await gp.answerRun(actorOf(req), req.params.id, b.answer));
}));
goalpilotRouter.post('/runs/:id/undo', ah(async (req, res) => res.json(await gp.undoGoal(actorOf(req), req.params.id))));
goalpilotRouter.post('/runs/:id/again', ah(async (req, res) => res.status(201).json(await gp.runAgain(actorOf(req), req.params.id))));
goalpilotRouter.post('/runs/:id/request-approval', ah(async (req, res) => {
  const b = parse(z.object({ note: z.string().max(300).optional() }), req.body ?? {});
  res.json(await gp.requestApproval(actorOf(req), req.params.id, b.note));
}));
goalpilotRouter.get('/runs/:id/steps/:index/file', ah(async (req, res) => {
  const s = await GoalStep.findOne({ goalRunId: req.params.id, index: Number(req.params.index) }).lean();
  if (!s?.output?.csv) throw notFound('File');
  res.setHeader('Content-Type', 'text/csv');
  res.setHeader('Content-Disposition', `attachment; filename=${s.output.filename ?? 'export.csv'}`);
  res.send(s.output.csv);
}));

goalpilotRouter.get('/approvals', ah(async (req, res) => res.json(await gp.listApprovals(actorOf(req)))));
goalpilotRouter.post('/approvals/:id', ah(async (req, res) => {
  const b = parse(z.object({ decision: z.enum(['approve', 'reject']), note: z.string().max(300).optional() }), req.body);
  res.json(await gp.decideApproval(actorOf(req), req.params.id, b.decision, b.note));
}));

goalpilotRouter.get('/suggestions', ah(async (req, res) => res.json({ items: await suggestions(req.user!.role), aiMode: env.aiMode, aiBackup: env.GEMINI_API_KEY && env.GROQ_API_KEY ? 'groq' : null })));
goalpilotRouter.get('/registry', (_req, res) => res.json({ items: registryInfo() }));

// Saved goals (one-click shortcuts + daily schedule)
goalpilotRouter.get('/saved', ah(async (req, res) => res.json({ items: await SavedGoal.find({ userId: req.user!.id }).sort('-createdAt').lean() })));
goalpilotRouter.post('/saved', ah(async (req, res) => {
  const b = parse(z.object({ name: z.string().min(2).max(60), goalText: z.string().min(3).max(500), schedule: z.object({ enabled: z.boolean(), hour: z.number().int().min(0).max(23), minute: z.number().int().min(0).max(59) }).optional() }), req.body);
  res.status(201).json(await SavedGoal.create({ ...b, userId: req.user!.id }));
}));
goalpilotRouter.patch('/saved/:id', ah(async (req, res) => {
  const b = parse(z.object({ name: z.string().optional(), schedule: z.object({ enabled: z.boolean(), hour: z.number().int().min(0).max(23), minute: z.number().int().min(0).max(59) }).optional() }), req.body);
  const g = await SavedGoal.findOneAndUpdate({ _id: req.params.id, userId: req.user!.id }, { $set: b }, { new: true });
  if (!g) throw notFound('Saved goal');
  res.json(g);
}));
goalpilotRouter.delete('/saved/:id', ah(async (req, res) => {
  await SavedGoal.deleteOne({ _id: req.params.id, userId: req.user!.id });
  res.json({ ok: true });
}));
