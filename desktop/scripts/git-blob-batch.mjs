import {execFileSync} from 'node:child_process';
import {encodeSourceFile} from '../src/campaign-import.mjs';

// Binary bodies may contain LF or NUL. Only the header and trailing LF are
// delimiters. Verify order, framing and Git identity before sealing any file.
export function decodeBlobs(rows, output) {
  let offset = 0;
  const files = rows.map(({path, gitBlob}) => {
    const end = output.indexOf(10, offset);
    if (end < 0) throw Error('Incomplete Git object header');
    const header = output.toString('utf8', offset, end).match(/^([a-f0-9]{40}) blob (0|[1-9][0-9]*)$/);
    if (!header || header[1] !== gitBlob) throw Error(`Unexpected Git object for ${path}`);
    const start = end + 1;
    const stop = start + Number(header[2]);
    if (stop >= output.length || output[stop] !== 10) throw Error(`Incomplete Git object for ${path}`);
    offset = stop + 1;
    return encodeSourceFile(path, output.subarray(start, stop), gitBlob);
  });
  if (offset !== output.length) throw Error('Unexpected trailing Git data');
  return files;
}

export function encodeGitFiles(cwd, rows) {
  const files = [];
  // Bound the number of records held in memory while avoiding one Windows
  // process per source. The existing per-file and archive limits still apply.
  for (let i = 0; i < rows.length; i += 128) {
    const chunk = rows.slice(i, i + 128);
    const input = chunk.map(({gitBlob}) => {
      if (!/^[a-f0-9]{40}$/.test(gitBlob)) throw Error('Invalid source object ID');
      return gitBlob + '\n';
    }).join('');
    const bytes = execFileSync('git', ['cat-file', '--batch'], {
      cwd, input, windowsHide:true, maxBuffer:150 * 1024 * 1024
    });
    files.push(...decodeBlobs(chunk, bytes));
  }
  return files;
}
