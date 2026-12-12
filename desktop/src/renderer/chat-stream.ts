export type DraftStream = { text: string; phase: string };
const phases = new Set(['responding', 'reading', 'searching', 'resolving', 'saving']);

// Renderer-only presentation. A stream is provisional until the accepted view
// arrives. Late events from a previous request must never replace current chat.
export function applyDraftDelta(current: DraftStream, event: Record<string, any>, activeIds: readonly string[], busy: boolean): DraftStream {
  if (!busy || (event.requestId && !activeIds.includes(event.requestId))) return current;
  const delta = typeof event.text === 'string' ? event.text : typeof event.delta === 'string' ? event.delta : '';
  return {
    text: event.reset === true ? delta : current.text + delta,
    phase: phases.has(event.phase) ? event.phase : current.phase,
  };
}
