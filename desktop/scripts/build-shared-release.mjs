import {writeFileSync} from 'node:fs';
import {describeRelease,validateRelease} from '../src/shared-release.mjs';
const release=validateRelease(describeRelease(Number(process.argv[2])));
writeFileSync(new URL('../content/shared-release.json',import.meta.url),JSON.stringify(release,null,2)+'\n');
