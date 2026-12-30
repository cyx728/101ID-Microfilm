import {createHash} from 'node:crypto';
import {readFileSync,writeFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';

process.chdir(fileURLToPath(new URL('../',import.meta.url)));
const run=(...args)=>execFileSync(process.env.ESBUILD_BINARY_PATH||'esbuild',[
  ...args,'--bundle','--target=es2022','--minify','--legal-comments=inline','--charset=utf8'
],{stdio:'inherit'});
run('lib/app.mjs','--format=esm','--outfile=assets/web.mjs');
if(!process.argv.includes('--web-only')){
  run('tools/file-entry.mjs','--format=iife','--loader:.woff=binary','--loader:.woff2=dataurl','--loader:.css=text','--loader:.vtt=text',
    '--loader:.docx=binary','--loader:.pdf=binary','--loader:.ics=binary','--loader:.png=binary','--loader:.jpg=binary','--outfile=assets/offline.js');
}
const rev=file=>createHash('sha256').update(readFileSync(file)).digest('hex').slice(0,12);
const next=readFileSync('index.html','utf8')
  .replace(/data-release="[\w-]+"/,'data-release="'+rev('assets/web.mjs')+'"')
  .replace(/start\.js\?v=[\w-]+/,'start.js?v='+rev('lib/start.js'))
  .replace(/styles\/([a-z-]+\.css)(?:\?v=[\w-]+)?/g,(_,file)=>'styles/'+file+'?v='+rev('styles/'+file));
writeFileSync('index.html',next);
