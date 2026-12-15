export type DraftStream = { text: string; phase: string };
const phases = new Set(['responding', 'reading', 'searching', 'resolving', 'composing', 'saving']);

// Only the verified response is released as a single complete message.
// Unsettled tool rounds and malformed or late IPC can never expose a draft.
export function applyDraftDelta(current: DraftStream, event: Record<string, any>, activeIds: readonly string[], busy: boolean): DraftStream {
  if (!busy || !activeIds.includes(event.requestId) || current.phase === 'saved') return current;
  if (event.phase === 'saved' && event.reset === true && typeof event.text === 'string' && event.text.trim()) {
    return { text: event.text, phase: 'saved' };
  }
  return phases.has(event.phase) ? {text: '', phase: event.phase} : current;
}
