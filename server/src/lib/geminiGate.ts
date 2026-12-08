// One gate per AI provider (Gemini, Groq). GoalPilot and the store chatbot share the same Gemini key and quota.
// When a provider says its quota is used up, stop calling it until it resets, so goals move on to the next
// provider (or the built-in planner) at once instead of waiting and failing again. Errors become one short sentence.

export class GeminiUnavailable extends Error {}
/** Same error type for any provider; the old name is kept because the chatbot and tests use it. */
export const AiUnavailable = GeminiUnavailable;

const human = (secs: number) => {
  if (secs >= 3600) return `${Math.round(secs / 3600)} h`;
  if (secs >= 60) return `${Math.round(secs / 60)} min`;
  return `${Math.max(1, Math.round(secs))} s`;
};

export function createAiGate(label: string) {
  let closedUntil = 0;
  let closedReason = '';

  const pause = (secs: number, reason: string) => {
    closedUntil = Date.now() + Math.min(secs, 24 * 3600) * 1000;
    closedReason = reason;
  };

  return {
    /** Throws at once while the provider is paused after a quota error. */
    assertOpen() {
      if (Date.now() < closedUntil) throw new GeminiUnavailable(closedReason);
    },
    /** Why the provider is paused right now, or null. */
    pausedReason: () => (Date.now() < closedUntil ? closedReason : null),
    /** Turn any error into a short message; on a quota error, pause the provider until it resets. */
    toError(e: unknown): GeminiUnavailable {
      if (e instanceof GeminiUnavailable) return e;
      const raw = String((e as any)?.message ?? e);
      const status = Number((e as any)?.status ?? (/"code":\s*(\d{3})/.exec(raw)?.[1] ?? 0));

      if (status === 429 || /RESOURCE_EXHAUSTED|exceeded your current quota|rate limit reached/i.test(raw)) {
        const daily = /per ?day|PerDay|\(RPD\)|\(TPD\)|tokens per day|requests per day/i.test(raw);
        const hint =
          /retry in (?:(\d+)h)?(?:(\d+)m)?([\d.]+)s/i.exec(raw) ?? /try again in (?:(\d+)h)?(?:(\d+)m)?([\d.]+)s/i.exec(raw);
        let secs = daily ? 3600 : 60;
        if (hint) secs = Number(hint[1] ?? 0) * 3600 + Number(hint[2] ?? 0) * 60 + Math.ceil(Number(hint[3]));
        else if ((e as any)?.retryAfter) secs = Number((e as any).retryAfter) || secs;
        const reason = daily
          ? `${label}'s free daily limit is used up; it resets in about ${human(secs)}`
          : `${label}'s per-minute limit was reached; it is available again in about ${human(secs)}`;
        pause(secs, reason);
        return new GeminiUnavailable(reason);
      }
      if (/timed out|aborted/i.test(raw)) return new GeminiUnavailable(`${label} took too long to answer`);
      if (status === 401 || status === 403 || /API key not valid|PERMISSION_DENIED|invalid api key/i.test(raw)) return new GeminiUnavailable(`the ${label} API key was refused`);
      if (status === 404) return new GeminiUnavailable(`the ${label} model name was not found`);
      if (status >= 500) return new GeminiUnavailable(`${label} is having problems right now`);
      return new GeminiUnavailable(raw.length > 140 ? `${raw.slice(0, 140)}…` : raw);
    },
    /** For tests. */
    reset() {
      closedUntil = 0;
      closedReason = '';
    },
  };
}

export const geminiGate = createAiGate('Gemini');
export const groqGate = createAiGate('Groq');

// Gemini shortcuts used across the code
export const assertGeminiOpen = () => geminiGate.assertOpen();
export const geminiPausedReason = () => geminiGate.pausedReason();
export const geminiError = (e: unknown) => geminiGate.toError(e);
export const resetGeminiGate = () => geminiGate.reset();
