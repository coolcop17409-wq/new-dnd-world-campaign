// Test-only adapter: a separate model agent answers each real runtime request.
// This is not a signed-in Responses API transport and is never packaged.
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { resolve, join } from 'node:path';
import { randomUUID, createHash } from 'node:crypto';

const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
const hash = value => createHash('sha256').update(JSON.stringify(value)).digest('hex');
const copy = value => structuredClone(value);

async function atomicJSON(path, value) {
  const temp = `${path}.${randomUUID()}.tmp`;
  await writeFile(temp, `${JSON.stringify(value, null, 2)}\n`, { flag: 'wx', mode: 0o600 });
  await rename(temp, path);
}

export class AgentEvaluationProvider {
  constructor({ directory, timeoutMs = 15 * 60 * 1000 } = {}) {
    if (!directory || !Number.isSafeInteger(timeoutMs) || timeoutMs < 1000) throw new Error('An isolated evaluation directory and timeout are required.');
    this.directory = resolve(directory);
    this.timeoutMs = timeoutMs;
    this.sequence = 0;
    this.calls = [];
    this.runId = randomUUID();
  }

  async respond({ model, reasoning, reasoningEffort, input, instructions, tools = [], signal, onDelta = () => {} }) {
    if (signal?.aborted) throw signal.reason || new Error('Evaluation cancelled');
    await mkdir(this.directory, { recursive: true, mode: 0o700 });
    const sequence = ++this.sequence;
    const key = String(sequence).padStart(4, '0');
    const request = {
      adapter: 'unscripted-agent-evaluation', runId: this.runId, sequence, model,
      ...(reasoning === undefined ? {} : { reasoning: copy(reasoning) }),
      ...(reasoningEffort === undefined ? {} : { reasoningEffort }),
      instructions, input: copy(input), tools: copy(tools),
      limits: 'Agent-driven runtime evaluation; not a signed-in ChatGPT account or Responses transport test.'
    };
    const requestPath = join(this.directory, `${key}.request.json`);
    const responsePath = join(this.directory, `${key}.response.json`);
    await atomicJSON(requestPath, request);
    await atomicJSON(join(this.directory, 'pending.json'), { runId: this.runId, sequence, request: `${key}.request.json`, response: `${key}.response.json` });
    const start = Date.now();
    let answer;
    while (Date.now() - start < this.timeoutMs) {
      if (signal?.aborted) throw signal.reason || new Error('Evaluation cancelled');
      try { answer = JSON.parse(await readFile(responsePath, 'utf8')); break; }
      catch (error) { if (error.code !== 'ENOENT') throw error; }
      await wait(100);
    }
    if (!answer) throw Object.assign(new Error(`Evaluator did not answer request ${key} before timeout.`), { code: 'EVALUATION_TIMEOUT' });
    if (answer.runId !== this.runId || answer.sequence !== sequence) throw new Error('Evaluation reply does not match its request.');
    if (typeof answer.text !== 'string' || !Array.isArray(answer.toolCalls)) throw new Error('Evaluation reply needs text and toolCalls.');
    const calls = answer.toolCalls.map((call, index) => {
      if (!call || typeof call.name !== 'string' || !call.name || !call.arguments || typeof call.arguments !== 'object' || Array.isArray(call.arguments)) throw new Error('Malformed evaluator tool call.');
      return { id: call.id || `agent-${this.runId}-${key}-${index + 1}`, namespace: call.namespace || 'game', name: call.name, arguments: copy(call.arguments) };
    });
    if (new Set(calls.map(call => call.id)).size !== calls.length) throw new Error('Evaluation tool call identities collide.');
    const output = calls.map(call => ({ type: 'function_call', call_id: call.id, namespace: call.namespace, name: call.name, arguments: JSON.stringify(call.arguments) }));
    if (answer.text) output.push({ type: 'message', role: 'assistant', status: 'completed', content: [{ type: 'output_text', text: answer.text, annotations: [] }] });
    const result = { id: `agent-eval-${this.runId}-${key}`, text: answer.text, toolCalls: calls, output };
    this.calls.push({ sequence, requestHash: hash(request), responseHash: hash(answer), toolNames: calls.map(call => call.name), textLength: answer.text.length, model, elapsedMs: Date.now()-start, requestBytes:Buffer.byteLength(JSON.stringify({input,instructions,tools})), exposedTools:tools.length, tokenUsage:null });
    // The evaluator supplies a completed answer through a file. This callback
    // exercises provisional UI handling, not actual network token timing.
    if (answer.text) onDelta(answer.text);
    await atomicJSON(join(this.directory, 'progress.json'), { runId: this.runId, completedCalls: this.calls });
    return result;
  }
}

export async function answerEvaluationRequest(directory, answer) {
  const root = resolve(directory), pending = JSON.parse(await readFile(join(root, 'pending.json'), 'utf8'));
  if (!/^\d{4}\.response\.json$/.test(pending.response)) throw new Error('Unexpected response path.');
  const body = { ...answer, runId: pending.runId, sequence: pending.sequence };
  const destination = join(root, pending.response);
  try { await readFile(destination); throw new Error('This evaluation request already has an answer.'); }
  catch (error) { if (error.code !== 'ENOENT') throw error; }
  await atomicJSON(destination, body);
  return { sequence: pending.sequence, path: destination };
}
