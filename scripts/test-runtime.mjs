import { DatabaseSync } from 'node:sqlite';
import { readFile, stat } from 'node:fs/promises';
import { resolve, extname, sep } from 'node:path';

const root=resolve(import.meta.dirname,'../public');
const types={'.js':'application/javascript;charset=UTF-8','.css':'text/css;charset=UTF-8','.svg':'image/svg+xml','.webp':'image/webp','.jpg':'image/jpeg','.png':'image/png','.woff2':'font/woff2','.otf':'font/otf','.mp4':'video/mp4','.txt':'text/plain;charset=UTF-8'};

export async function testRuntime() {
  const raw=new DatabaseSync(':memory:');
  const {entries}=JSON.parse(await readFile(new URL('../drizzle/meta/_journal.json',import.meta.url),'utf8'));
  for (const {tag} of entries) raw.exec(await readFile(new URL(`../drizzle/${tag}.sql`,import.meta.url),'utf8'));
  const statements=new WeakMap();
  const DB={
    prepare(sql) {
      return {
        bind(...args) {
          const handle={
            async first(){ return raw.prepare(sql).get(...args) || null; },
            async all(){ return {results:raw.prepare(sql).all(...args)}; },
            async run(){ return execute(); }
          };
          function execute() {
            const value=raw.prepare(sql).run(...args);
            return {success:true,meta:{changes:Number(value.changes)}};
          }
          statements.set(handle, execute);
          return handle;
        }
      };
    },
    async batch(list) {
      raw.exec('BEGIN IMMEDIATE');
      try {const result=list.map(statement=>statements.get(statement)());raw.exec('COMMIT');return result;}
      catch(error){raw.exec('ROLLBACK');throw error;}
    }
  };
  const media=new Map();
  const BUCKET={
    async put(key,bytes,{httpMetadata:{contentType}}) {media.set(key,{bytes,contentType});},
    async get(key) {
      const data=media.get(key);
      return data && {body:data.bytes,size:data.bytes.length,httpEtag:'"local"',writeHttpMetadata(headers){headers.set('Content-Type',data.contentType);}};
    }
  };
  const ASSETS={
    async fetch(request) {
      const file=resolve(root,'.'+new URL(request.url).pathname);
      if (!file.startsWith(root+sep)) return new Response(null,{status:404});
      try {
        const info=await stat(file);
        if (!info.isFile()) return new Response(null,{status:404});
        const type=types[extname(file)] || 'application/octet-stream';
        const headers={'Content-Type':type,'Accept-Ranges':'bytes','Content-Length':String(info.size)};
        if (request.method==='HEAD') return new Response(null,{headers});
        const bytes=await readFile(file);
        const range=request.headers.get('range')?.match(/^bytes=(\d+)-(\d*)$/);
        if (range) {
          const start=Number(range[1]);
          const end=range[2]?Math.min(Number(range[2]),info.size-1):info.size-1;
          if (start>end) return new Response(null,{status:416,headers:{'Content-Range':`bytes */${info.size}`}});
          return new Response(bytes.subarray(start,end+1),{status:206,headers:{...headers,'Content-Length':String(end-start+1),'Content-Range':`bytes ${start}-${end}/${info.size}`}});
        }
        return new Response(bytes,{headers});
      } catch {return new Response(null,{status:404});}
    }
  };
  return {DB,BUCKET,ASSETS,ADMIN_OWNER_EMAIL:'owner@example.test'};
}
