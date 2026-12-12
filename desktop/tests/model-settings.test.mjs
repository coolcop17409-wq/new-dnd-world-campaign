import test from 'node:test';
import assert from 'node:assert/strict';
import { reasoningCapabilities, publicModelEntry, selectedReasoningEffort, modelSelectionStatus } from '../src/model-settings.mjs';

test('documented model settings never confer availability or guess capabilities of new IDs', () => {
  const known = { slug: 'gpt-6.2-sol', display_name: 'Example discovered model' };
  assert.equal(selectedReasoningEffort(known), 'high');
  assert.deepEqual(reasoningCapabilities({ slug: 'gpt-6.2-sol-unverified-alias' }).efforts, []);
  assert.equal(selectedReasoningEffort({ slug: 'unknown' }), null);
  assert.equal(modelSelectionStatus([], known.slug, 'high').available, false);
  assert.equal(modelSelectionStatus([{ slug: 'other' }], known.slug).model, known.slug);
});

test('account capabilities constrain explicit settings, including model restrictions and default choice', () => {
  const row = publicModelEntry({ slug: 'gpt-6.2-sol', display_name: 'Account model', supported_reasoning_efforts: [{ effort: 'low' }, { reasoning_effort: 'medium' }, { effort: 'invented' }], default_reasoning_effort: 'medium', secret: 'not-public' });
  assert.deepEqual(row.reasoningEfforts, ['low', 'medium']);
  assert.equal(selectedReasoningEffort(row), 'medium');
  assert.equal(Object.hasOwn(row, 'secret'), false);
  assert.throws(() => selectedReasoningEffort(row, 'high'), { code: 'unsupported_reasoning_effort' });
  assert.equal(selectedReasoningEffort(row, null), null);
  assert.equal(modelSelectionStatus([row], row.slug, 'high').error.code, 'unsupported_reasoning_effort');
  assert.deepEqual(reasoningCapabilities({ ...row, reasoningEfforts: [] }).efforts, []);
});
