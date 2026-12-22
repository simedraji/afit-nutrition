import { cpSync, mkdirSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
process.chdir(root);
const manifest = JSON.parse(readFileSync('.openai/hosting.json','utf8'));
rmSync('dist', {recursive:true,force:true});
mkdirSync('dist/.openai',{recursive:true});
cpSync('public','dist/client',{recursive:true});
cpSync('worker','dist/server',{recursive:true});
cpSync('worker/index.mjs','dist/server/index.js');
rmSync('dist/server/index.mjs');
cpSync('.openai/hosting.json','dist/.openai/hosting.json');
cpSync('drizzle','dist/.openai/drizzle',{recursive:true});
const config = {
  name:'afit-nutrition', main:'index.js', compatibility_date:'2026-05-15',
  assets:{directory:'../client',binding:'ASSETS',html_handling:'none',not_found_handling:'none'},
  d1_databases:[{binding:manifest.d1,database_name:'afit-store',database_id:'00000000-0000-4000-8000-000000000000'}],
  r2_buckets:[{binding:manifest.r2,bucket_name:'afit-media'}]
};
writeFileSync('dist/server/wrangler.json',JSON.stringify(config,null,2)+'\n');
const { default: entry } = await import('../dist/server/index.js');
if (typeof entry?.fetch !== 'function') throw new Error('Worker fetch handler missing.');
