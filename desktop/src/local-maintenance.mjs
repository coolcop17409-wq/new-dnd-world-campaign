import { createHash } from 'node:crypto';

const TASKS = ['player-view', 'campaign-journal'];
const fail = (code, message) => { throw Object.assign(new Error(message), { code }); };

function viewDigest(view) {
  // Personal notes, viewport preferences and pending inputs have their own
  // revisions. Coverage here concerns only projections of accepted play.
  const fields = ['id','revision','clock','pendingDecision','character','party','known','scene','combat','actions','journal','content'];
  const projection = Object.fromEntries(fields.filter(key => Object.hasOwn(view, key)).map(key => [key, view[key]]));
  return createHash('sha256').update(JSON.stringify(projection)).digest('hex');
}

/**
 * Rebuild current player-facing projections and acknowledge queued coverage.
 * This performs no simulation, provider request, clock advance or gameplay write.
 * Projection write failures are separate from an already accepted turn.
 */
export function refreshPlayerView({ store, service, campaignId, completedView }) {
  if (!store?.load || !store?.queuedRevisions || !store?.completeProjection || !service?.view) fail('MAINTENANCE_CONFIGURATION', 'A local store and player-view service are required.');
  // submit/retry have just produced the same projection. Still check its
  // identity, current revision and coverage before acknowledging it.
  const view = completedView ?? service.view(campaignId);
  if (view?.then) fail('MAINTENANCE_CONFIGURATION', 'Player-view reconstruction must complete synchronously.');
  const head = store.load(campaignId);
  if (!view || view.id !== campaignId || view.revision !== head.revision) fail('VIEW_STALE', 'The player view does not match the accepted campaign revision. Refresh it before continuing.');
  if (!Array.isArray(view.journal)) fail('VIEW_INCOMPLETE', 'The accepted campaign journal was not reconstructed.');

  const digest = viewDigest(view);
  const queued = store.queuedRevisions(campaignId).filter(row => row.revision <= head.revision);
  let completed = 0;
  let failure = null;
  for (const row of queued) {
    try {
      store.completeProjection(campaignId, row.revision, {
        schemaVersion: 1,
        kind: 'derived-player-coverage',
        tasks: TASKS,
        coveredRevision: row.revision,
        reconstructedAtRevision: head.revision,
        projectionSha256: digest,
        basis: 'Current accepted player projection and source-linked journal reconstructed successfully; no fictional time or events added.'
      });
      completed++;
    } catch (error) {
      failure = { code: typeof error?.code === 'string' ? error.code : 'PROJECTION_WRITE_FAILED',
        message: 'Your accepted campaign is preserved and its view was rebuilt, but local view/journal coverage could not be recorded. It remains queued for the next refresh.' };
      break;
    }
  }
  const latest = store.load(campaignId);
  if (latest.revision !== head.revision) fail('VIEW_STALE', 'The campaign advanced while its view was refreshed. Reload the current accepted revision.');
  let pendingCount;
  try { pendingCount = store.queuedRevisions(campaignId).length; }
  catch { pendingCount = queued.length - completed; failure ||= { code: 'PROJECTION_READBACK_FAILED', message: 'The accepted campaign is preserved, but local projection coverage could not be verified.' }; }
  return {
    view,
    maintenance: {
      status: failure || pendingCount ? 'pending' : 'complete',
      reconstructedRevision: head.revision,
      tasks: [...TASKS],
      completedCount: completed,
      pendingCount,
      projectionSha256: digest,
      ...(failure ? { error: failure } : {})
    }
  };
}
