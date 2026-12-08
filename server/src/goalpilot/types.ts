import type { z } from 'zod';
import type { Actor } from '../lib/actor';
import type { Permission } from '../lib/rbac';

export type Risk = 'safe' | 'medium' | 'high';

export interface Ctx {
  actor: Actor;
  runId: string;
  stepIndex: number;
  dryRun: boolean;
  emit: (event: string, payload: Record<string, unknown>) => void;
}

/** One action GoalPilot can use. Same shape for all ~25 actions (one file each). */
export interface ActionDef<S extends z.ZodObject<any> = z.ZodObject<any>> {
  name: string;
  /** Shown to Gemini so it knows when to use this action */
  description: string;
  inputSchema: S;
  permission: Permission | 'any';
  risk: Risk;
  /** Clicks a human would need to do this by hand (fixed table). */
  clicksSaved: number | ((input: z.infer<S>, output: any) => number);
  /** Short human title for the plan card */
  title: (input: z.infer<S>) => string;
  /** Admin page this action works on (GoalPilot moves the screen there). */
  page?: (input: z.infer<S>) => string | undefined;
  /** Extra checks beyond the permission, e.g. refund money limit. */
  limitCheck?: (input: z.infer<S>, actor: Actor) => Promise<{ ok: boolean; reason?: string }>;
  /** Dry run: say what would change, without changing anything. */
  preview?: (input: z.infer<S>, ctx: Ctx) => Promise<unknown>;
  run: (input: z.infer<S>, ctx: Ctx) => Promise<any>;
  /** Re-read the data and check the change really happened. */
  verify?: (input: z.infer<S>, output: any, ctx: Ctx) => Promise<{ ok: boolean; detail: string }>;
  /** Data needed to undo, built from input/output. */
  undoData?: (input: z.infer<S>, output: any) => unknown;
  undo?: (data: any, ctx: Ctx) => Promise<void>;
  /** One line result for the summary */
  describe?: (output: any, input: z.infer<S>) => string;
}

export interface PlannedStep {
  action: string;
  input: Record<string, unknown>;
  title?: string;
}

export interface Entities {
  customerName?: string;
  customerId?: string;
  orderNo?: number;
  orderStatus?: string;
  paymentStatus?: string;
  from?: string;
  to?: string;
  minAmount?: number;
  maxAmount?: number;
  percent?: number;
  until?: string;
  category?: string;
  brands?: string[];
  productName?: string;
  /** Products named in a compare goal: "compare A, B and C" */
  productNames?: string[];
  couponCode?: string;
  stockValue?: number;
  days?: number;
  method?: string;
  amount?: number;
  minCancelled?: number;
  export?: boolean;
}

export interface Intent {
  intent: string;
  entities: Entities;
  confidence: number;
  usesSelection?: boolean;
  usesLastResult?: boolean;
}

export interface GoalContext {
  page?: string;
  selected?: string[];
  selectedType?: 'order' | 'payment' | 'product' | 'customer' | 'refund';
  lastRunId?: string;
  today: string;
  role: string;
  lastResult?: Record<string, string[]>;
}

/** Error thrown by an action. transient = worth retrying; remainingInput = retry only what is left. */
export class StepError extends Error {
  constructor(message: string, public opts: { transient?: boolean; partialOutput?: any; remainingInput?: Record<string, unknown> } = {}) {
    super(message);
  }
}
