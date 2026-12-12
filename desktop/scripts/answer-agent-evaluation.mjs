// Test-only stdin reply helper for the unscripted evaluation queue.
import { answerEvaluationRequest } from './agent-evaluation-provider.mjs';
const chunks = [];
for await (const chunk of process.stdin) chunks.push(chunk);
const answer = JSON.parse(Buffer.concat(chunks).toString('utf8'));
const saved = await answerEvaluationRequest(process.argv[2], answer);
process.stdout.write(`${JSON.stringify(saved)}\n`);
