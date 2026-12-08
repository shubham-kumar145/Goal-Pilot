/**
 * Stages 5–8: Run the steps, Verify each result, Handle failures, Log everything.
 *  - Each step calls the same service functions the admin buttons use (no direct DB writes from the AI).
 *  - After each step we re-read the data; a mismatch counts as a failure even if the call said OK.
 *  - Temporary errors: retry with backoff. Other errors: re-plan a different path. Missing info: ask the user.
 *  - At most 3 tries per step, then roll back earlier steps where possible and stop with a clear summary.
 */
import { GoalRun, GoalStep, getSettings } from '../models/System';
import type { Actor } from '../lib/actor';
import { emitToUser } from '../lib/socket';
import { env } from '../config/env';
import { registry } from './registry';
import { resolveRefs, mergeOutputs } from './refs';
import { checkStep } from './policy';
import { StepError, type Ctx, type GoalContext, type PlannedStep } from './types';
import { offlineRepair } from './ai/offline';
import { aiRepair, aiSummarize } from './ai/llm';
import { ymd } from '../lib/format';

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const MAX_TRIES = 3;
const ID_ARRAYS = ['paymentIds', 'productIds', 'customerIds', 'ids'];

function stripNulls(o: Record<string, unknown>) {
  return Object.fromEntries(Object.entries(o).filter(([, v]) => v !== null && v !== undefined));
}

export function clicksFor(action: string, input: any, output: any) {
  const def = registry[action];
  try {
    return typeof def.clicksSaved === 'function' ? def.clicksSaved(input, output) : def.clicksSaved;
  } catch {
    return 0;
  }
}

export function describeStep(action: string, output: any, input: any) {
  try {
    return registry[action].describe?.(output, input) ?? registry[action].title(input);
  } catch {
    return action;
  }
}

/** Collect ids from all outputs so a follow-up goal can say "them". */
function collectRefs(steps: { action: string; output?: any }[]) {
  const refs: Record<string, string[]> = { customerIds: [], orderIds: [], productIds: [], paymentIds: [] };
  const key: Record<string, string> = { searchOrders: 'orderIds', getOrder: 'orderIds', searchPayments: 'paymentIds', searchProducts: 'productIds', searchCustomers: 'customerIds', bulkUpdatePrice: 'productIds', bulkUpdateStock: 'productIds', blockCustomer: 'customerIds' };
  for (const s of steps) {
    const o = s.output;
    if (!o) continue;
    if (Array.isArray(o.ids) && key[s.action]) refs[key[s.action]].push(...o.ids);
    if (Array.isArray(o.customerIds)) refs.customerIds.push(...o.customerIds);
    if (Array.isArray(o.orderIds)) refs.orderIds.push(...o.orderIds);
  }
  for (const k of Object.keys(refs)) refs[k] = [...new Set(refs[k])];
  return refs;
}

async function repair(goal: string, step: PlannedStep, error: string, ctx: GoalContext, aiMode?: string) {
  if (env.aiEnabled) {
    try {
      const r = (await aiRepair(goal, step, error, ctx, aiMode)).value;
      if (r) return r;
    } catch {
      /* fall through to the built-in repair rules */
    }
  }
  return offlineRepair(step, error);
}

export async function executeRun(runId: string, actor: Actor, watcherId?: string) {
  const run = await GoalRun.findById(runId);
  if (!run) return;
  const steps = await GoalStep.find({ goalRunId: runId }).sort('index');
  const settings = await getSettings();
  const watchers = new Set([run.userId!, actor.id, ...(watcherId ? [watcherId] : [])]);
  const emit = (event: string, payload: Record<string, unknown>) => { for (const w of watchers) emitToUser(w, event, { runId, ...payload }); };
  const fullActor: Actor = { ...actor, type: 'goalpilot', goalRunId: runId };
  const parent = run.parentRunId ? await GoalRun.findById(run.parentRunId).lean() : null;
  const last = parent?.resultRefs as Record<string, unknown> | undefined;
  const aiCtx: GoalContext = { today: ymd(new Date()), role: actor.role, ...(run.context ?? {}) };
  const outputs: any[] = steps.map((s) => (s.status === 'done' || s.status === 'skipped' ? s.output : undefined));
  const started = Date.now() - (run.timeTakenMs ?? 0);
  let lastPage = '';

  run.status = 'running';
  await run.save();
  emit('gp:run-start', { total: steps.length });

  const log = async (stepIndex: number, kind: string, message: string) => {
    run.recoveryLog.push({ at: new Date(), stepIndex, kind, message });
    emit('gp:recover', { index: stepIndex, kind, message });
  };

  for (let i = run.resumeIndex ?? 0; i < steps.length; i++) {
    const step = steps[i];
    if (['done', 'skipped', 'undone'].includes(step.status)) continue;
    const ctx: Ctx = { actor: fullActor, runId, stepIndex: i, dryRun: false, emit };
    step.status = 'running';
    step.startedAt = new Date();
    await step.save();
    emit('gp:step-start', { index: i, title: step.title, total: steps.length });

    // ---- special steps ----
    if (step.action === 'askUser') {
      if (step.output?.answer === undefined) {
        const inp = resolveRefs(step.input ?? {}, outputs, last) as any;
        run.status = 'needs_input';
        run.question = { text: inp.question, options: inp.options ?? [], values: [], field: 'step', phase: 'run', stepIndex: i } as any;
        run.resumeIndex = i;
        run.timeTakenMs = Date.now() - started;
        await run.save();
        emit('gp:ask', { index: i, question: run.question });
        return;
      }
      outputs[i] = step.output;
      step.status = 'done';
      step.finishedAt = new Date();
      await step.save();
      step.resultText = `Answer: ${step.output.answer}`;
      await step.save();
      emit('gp:step-done', { index: i, title: step.title, result: step.resultText });
      continue;
    }
    if (step.action === 'summarize' || step.action === 'requestApproval') continue; // handled at the end / by approvals

    // ---- normal steps: run -> verify -> recover ----
    let action = step.action!;
    let rawInput: Record<string, unknown> = step.input ?? {};
    let output: any;
    let partial: any;
    let lastErr = '';
    let ok = false;
    let skipped = false;
    let attempt = 0;
    let resolved: Record<string, unknown> = {};
    while (attempt < MAX_TRIES) {
      attempt++;
      step.attempts = attempt;
      const def = registry[action];
      try {
        resolved = stripNulls(resolveRefs(rawInput, outputs, last));
        // An earlier search found nothing -> nothing to do here.
        const emptyKey = ID_ARRAYS.find((k) => k in rawInput && (!Array.isArray(resolved[k]) || (resolved[k] as unknown[]).length === 0));
        const missingRef = Object.entries(rawInput).find(([k, v]) => typeof v === 'string' && v.startsWith('$') && resolved[k] === undefined);
        if (emptyKey || missingRef) {
          skipped = true;
          output = { skipped: true, reason: 'Nothing to do: the earlier step found no matching records' };
          ok = true;
          break;
        }
        const parsed = def.inputSchema.safeParse(resolved);
        if (!parsed.success) throw new StepError(`Input not valid: ${parsed.error.issues.map((x: { path: (string | number)[]; message: string }) => `${x.path.join('.')} ${x.message}`).join('; ')}`);
        const input = parsed.data;
        // Policy check again right before running (data may have changed since planning)
        const pol = await checkStep(action, input, actor, settings.ai?.extraApprovalActions ?? []);
        if (pol.status === 'blocked') {
          step.permissionResult = pol as any;
          step.status = 'pending';
          await step.save();
          run.status = 'blocked';
          run.resumeIndex = i;
          run.summary = `Stopped before step ${i + 1}: ${pol.reason}`;
          run.timeTakenMs = Date.now() - started;
          await run.save();
          emit('gp:blocked', { index: i, reason: pol.reason });
          emit('gp:done', { status: 'blocked', summary: run.summary });
          return;
        }
        // Move the screen to the page this step works on
        // Move the screen only if this step works on a different page (keep the filtered view if already there)
        const page = def.page?.(input);
        const base = (u: string) => u.split('?')[0];
        if (page && action !== 'navigate' && base(page) !== base(lastPage)) {
          emit('gp:navigate', { path: page });
          lastPage = page;
          await sleep(500);
        }
        const out = await def.run(input, ctx);
        if (action === 'navigate' && out?.path) lastPage = out.path;
        output = mergeOutputs(partial, out);
        const ver = def.verify ? await def.verify(input, output, ctx) : { ok: true, detail: 'Done' };
        step.verifyResult = ver;
        if (!ver.ok) throw new StepError(`Check after the step failed: ${ver.detail}`);
        resolved = input;
        ok = true;
        break;
      } catch (e: any) {
        lastErr = e.message ?? String(e);
        if (e instanceof StepError && e.opts.partialOutput) partial = mergeOutputs(partial, e.opts.partialOutput);
        if (e instanceof StepError && e.opts.remainingInput) rawInput = e.opts.remainingInput;
        const transient = !!(e.transient || (e instanceof StepError && e.opts.transient));
        if (e.status === 403) { await log(i, 'stop', `Not allowed: ${lastErr}`); break; }
        if (attempt >= MAX_TRIES) { await log(i, 'stop', `Try ${attempt} failed: ${lastErr}`); break; }
        if (transient && attempt === 1) {
          const wait = 800 * 2 ** (attempt - 1);
          await log(i, 'retry', `Temporary error: ${lastErr}. Retrying in ${(wait / 1000).toFixed(1)}s…`);
          await sleep(wait);
          continue;
        }
        const fix = await repair(run.goalText!, { action, input: rawInput }, lastErr, aiCtx, run.aiMode ?? undefined);
        if (fix?.step && registry[fix.step.action]) {
          if (fix.step.action === 'askUser') {
            const q = fix.step.input as any;
            run.status = 'needs_input';
            run.question = { text: q.question, options: q.options ?? [], values: [], field: 'step', phase: 'run', stepIndex: i } as any;
            run.resumeIndex = i;
            await run.save();
            await step.save();
            emit('gp:ask', { index: i, question: run.question });
            return;
          }
          await log(i, 'replan', fix.note);
          const sameAction = fix.step.action === action;
          action = fix.step.action;
          rawInput = fix.step.input;
          step.action = action;
          step.input = rawInput;
          // Same action on the leftover items (e.g. 4 of 11 payments on the backup gateway): keep the
          // original title so it still describes the whole step, and add what changed.
          const newTitle = registry[action].title(rawInput as any);
          step.title = sameAction ? `${step.title}, then ${newTitle.charAt(0).toLowerCase()}${newTitle.slice(1)}` : newTitle;
          continue;
        }
        if (transient) {
          await log(i, 'retry', `Still failing (${lastErr}). Retrying once more…`);
          await sleep(1600);
          continue;
        }
        await log(i, 'stop', `No other way found: ${lastErr}`);
        break;
      }
    }

    if (!ok) {
      step.status = 'failed';
      step.error = lastErr;
      step.output = partial;
      step.resultText = lastErr;
      step.finishedAt = new Date();
      await step.save();
      emit('gp:step-failed', { index: i, title: step.title, error: lastErr });
      // Roll back earlier steps where possible
      const rolled: string[] = [];
      for (let j = i - 1; j >= 0; j--) {
        const s = steps[j];
        const d = registry[s.action!];
        if (s.status === 'done' && d.undo && s.undoData) {
          try {
            await d.undo(s.undoData, { ...ctx, stepIndex: j });
            s.status = 'rolled_back';
            await s.save();
            rolled.push(s.title ?? s.action!);
            emit('gp:rollback', { index: j, title: s.title });
          } catch (e) {
            await log(j, 'rollback-failed', (e as Error).message);
          }
        }
      }
      const done = steps.filter((s) => s.status === 'done').map((s) => describeStep(s.action!, s.output, s.input));
      run.status = 'failed';
      run.summary = `Stopped at step ${i + 1} ("${step.title}") after ${attempt} tries: ${lastErr}.` +
        (partial ? ` Partly done: ${describeStep(action, partial, resolved)}.` : '') +
        (done.length ? ` Finished before that: ${done.join('; ')}.` : '') +
        (rolled.length ? ` Rolled back: ${rolled.join('; ')}.` : '') + ' Nothing else was changed.';
      run.timeTakenMs = Date.now() - started;
      run.finishedAt = new Date();
      await run.save();
      emit('gp:done', { status: 'failed', summary: run.summary });
      return;
    }

    const def = registry[action];
    step.output = output;
    step.resultText = skipped ? output.reason : describeStep(action, output, resolved);
    step.status = skipped ? 'skipped' : 'done';
    step.clicksSaved = skipped ? 0 : clicksFor(action, resolved, output);
    if (!skipped && def.undoData) step.undoData = def.undoData(resolved as any, output);
    step.finishedAt = new Date();
    step.markModified('output');
    await step.save();
    outputs[i] = output;
    emit('gp:step-done', {
      index: i, title: step.title, status: step.status,
      result: skipped ? output.reason : describeStep(action, output, resolved), verify: step.verifyResult,
      chart: output?.chart, download: output?.download ? { filename: output.filename } : undefined,
    });
    await sleep(250);
  }

  // ---- final summary ----
  const lines = steps.filter((s) => s.status === 'done' && !['navigate', 'highlight', 'summarize'].includes(s.action!)).map((s) => describeStep(s.action!, s.output, s.input));
  const skippedLines = steps.filter((s) => s.status === 'skipped').map((s) => `${s.title}: skipped (nothing found)`);
  let summary = [...lines, ...skippedLines].join('. ') || 'Done.';
  if (run.recoveryLog.length) summary += `. Recovered from ${run.recoveryLog.filter((r) => r.kind !== 'stop').length} problem(s) on the way`;
  if (env.aiEnabled && run.aiMode !== 'offline-fallback') {
    try { summary = (await aiSummarize(run.goalText!, [...lines, ...skippedLines, ...run.recoveryLog.map((r) => `${r.kind}: ${r.message}`)], run.aiMode ?? undefined)).value || summary; } catch { /* keep template summary */ }
  }
  const sumStep = steps.find((s) => s.action === 'summarize');
  if (sumStep) {
    sumStep.status = 'done';
    sumStep.output = { summary };
    sumStep.resultText = summary;
    sumStep.finishedAt = new Date();
    await sumStep.save();
    emit('gp:step-done', { index: sumStep.index, title: sumStep.title, result: summary });
  }
  const totalClicks = steps.reduce((s, x) => s + (x.clicksSaved ?? 0), 0);
  run.status = 'done';
  run.summary = summary;
  run.clicksSaved = totalClicks;
  run.resultRefs = collectRefs(steps.map((s) => ({ action: s.action!, output: s.output })));
  run.timeTakenMs = Date.now() - started;
  run.finishedAt = new Date();
  run.resumeIndex = undefined;
  await run.save();
  emit('gp:done', { status: 'done', summary, clicksSaved: totalClicks, timeTakenMs: run.timeTakenMs });
}

/** Undo a finished run: reverse every step that has an undo, newest first. */
export async function undoRun(runId: string, actor: Actor) {
  const run = await GoalRun.findById(runId);
  if (!run) throw new Error('Run not found');
  const steps = await GoalStep.find({ goalRunId: runId }).sort('-index');
  const undone: string[] = [];
  const notPossible: string[] = [];
  for (const s of steps) {
    const d = registry[s.action!];
    if (s.status !== 'done' || ['navigate', 'highlight', 'summarize'].includes(s.action!) || d.risk === 'safe') continue;
    if (d.undo && s.undoData) {
      await d.undo(s.undoData, { actor: { ...actor, type: 'goalpilot', goalRunId: runId }, runId, stepIndex: s.index!, dryRun: false, emit: () => {} });
      s.status = 'undone';
      await s.save();
      undone.push(s.title ?? s.action!);
    } else notPossible.push(s.title ?? s.action!);
  }
  if (!undone.length) throw new Error(notPossible.length ? `These steps cannot be undone: ${notPossible.join('; ')}` : 'Nothing to undo');
  run.status = 'undone';
  run.summary = `Undone: ${undone.join('; ')}.${notPossible.length ? ` Could not undo: ${notPossible.join('; ')}.` : ''} (was: ${run.summary})`;
  await run.save();
  return { undone, notPossible };
}

/** Dry run: read-only steps run for real, write steps only show what WOULD change. */
export async function dryRun(runId: string, actor: Actor) {
  const run = await GoalRun.findById(runId).lean();
  if (!run) throw new Error('Run not found');
  const steps = await GoalStep.find({ goalRunId: runId }).sort('index').lean();
  const parent = run.parentRunId ? await GoalRun.findById(run.parentRunId).lean() : null;
  const outputs: any[] = [];
  const results: { index: number; title: string; kind: string; detail: unknown }[] = [];
  const ctx: Ctx = { actor: { ...actor, type: 'goalpilot', goalRunId: runId }, runId, stepIndex: 0, dryRun: true, emit: () => {} };
  for (const s of steps) {
    const def = registry[s.action!];
    if (['navigate', 'highlight', 'summarize', 'askUser', 'requestApproval'].includes(s.action!)) {
      results.push({ index: s.index!, title: s.title!, kind: 'ui', detail: 'Screen step (no data change)' });
      continue;
    }
    const input = stripNulls(resolveRefs(s.input ?? {}, outputs, parent?.resultRefs as any));
    const emptyKey = ID_ARRAYS.find((k) => k in input && (!Array.isArray(input[k]) || (input[k] as unknown[]).length === 0));
    if (emptyKey) { results.push({ index: s.index!, title: s.title!, kind: 'skip', detail: 'Nothing to do (no records found)' }); continue; }
    const parsed = def.inputSchema.safeParse(input);
    if (!parsed.success) { results.push({ index: s.index!, title: s.title!, kind: 'error', detail: parsed.error.issues.map((x: { path: (string | number)[]; message: string }) => x.message).join('; ') }); continue; }
    if (def.risk === 'safe') {
      try {
        const out = await def.run(parsed.data, ctx);
        outputs[s.index!] = out;
        results.push({ index: s.index!, title: s.title!, kind: 'read', detail: describeStep(s.action!, out, parsed.data) });
      } catch (e) {
        results.push({ index: s.index!, title: s.title!, kind: 'error', detail: (e as Error).message });
      }
    } else {
      const detail = def.preview ? await def.preview(parsed.data, ctx).catch((e) => (e as Error).message) : `Would run: ${def.title(parsed.data)}`;
      results.push({ index: s.index!, title: s.title!, kind: 'would-change', detail });
    }
  }
  await GoalRun.updateOne({ _id: runId }, { $set: { dryRun: { at: new Date(), results } } });
  return results;
}
