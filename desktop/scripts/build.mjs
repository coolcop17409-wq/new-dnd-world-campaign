import './compile-shared.mjs';
import './prepare-whisper.mjs';
import { build } from 'esbuild';
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile, cp } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
await mkdir(path.join(root, 'dist'), {recursive:true});
// Reuse only the reviewed public base plate. No private pins or remote requests.
const plateHash='5e69f78a7a403d94ad54784609ad45cc126956c5d8fe4e0dee833f8dead03767';
const plate=await readFile(path.join(root,'content','visual-repository.'+plateHash+'.png'));
if(createHash('sha256').update(plate).digest('hex')!==plateHash)throw Error('World plate changed. Check the introduction before updating its pin.');
await writeFile(path.join(root,'dist','world.png'),plate);
await build({entryPoints:[path.join(root,'src/renderer/index.tsx')],bundle:true,outfile:path.join(root,'dist/app.js'),platform:'browser',target:'chrome140',jsx:'automatic',minify:true,sourcemap:false,define:{'process.env.NODE_ENV':'"production"'},loader:{'.svg':'dataurl'},legalComments:'eof'});
let html = await readFile(path.join(root,'src/renderer/index.html'),'utf8');
html = html.replace(/<script\b[^>]*src=["'][^"']+["'][^>]*><\/script>/g,'<script type="module" src="./app.js"></script>');
if (!html.includes('./app.js')) html = html.replace('</body>','<script type="module" src="./app.js"></script></body>');
html = html.replace(/href=["']\.\/?styles\.css["']/g,'href="./app.css"');
if (!html.includes('./app.css')) html = html.replace('</head>','<link rel="stylesheet" href="./app.css"></head>');
// Main serves an HTTP-equivalent response CSP as well; renderer cannot fetch remote scripts.
await writeFile(path.join(root,'dist/index.html'), html);
await cp(path.join(root,'src/renderer/audio-capture.js'),path.join(root,'dist/audio-capture.js'));
await import('./pack-references.mjs');
console.log('Built local renderer');
