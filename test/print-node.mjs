// Use the bundled PDF engine and the same print assets for the test suite.
import { readFileSync } from 'node:fs';
import { runInThisContext } from 'node:vm';
import { setLocalPrintAssets } from '../lib/print.mjs';

const asset = name => readFileSync(new URL('../assets/'+name,import.meta.url));
runInThisContext(asset('pdf/engine.js').toString(),{filename:'pdf/engine.js'});
setLocalPrintAssets('data:font/woff;base64,'+asset('pdf/registration.woff').toString('base64'),
  asset('resources/school-dark.png'),asset);
