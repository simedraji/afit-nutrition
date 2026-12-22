import { createServer } from 'node:http';
import { Readable } from 'node:stream';
import { testRuntime } from './test-runtime.mjs';
import worker from '../worker/index.mjs';

const env=await testRuntime();
const portIndex=process.argv.indexOf('--port');
const port=Number(portIndex>=0 ? process.argv[portIndex+1] : process.env.PORT || 4173);
createServer(async (incoming,outgoing)=>{
  const host=incoming.headers.host;
  const origin='http://'+host;
  const headers=new Headers(incoming.headers);
  headers.delete('oai-authenticated-user-id');
  headers.delete('oai-authenticated-user-email');
  if (incoming.url.startsWith('/signin-with-chatgpt')) {
    outgoing.writeHead(302,{'Set-Cookie':'afit-local-owner=1; Path=/; HttpOnly; SameSite=Lax',Location:'/admin/'}).end();
    return;
  }
  if (incoming.url.startsWith('/signout-with-chatgpt')) {
    outgoing.writeHead(302,{'Set-Cookie':'afit-local-owner=; Max-Age=0; Path=/; HttpOnly; SameSite=Lax',Location:'/admin/'}).end();
    return;
  }
  if (headers.get('cookie')?.split(/;\s*/).includes('afit-local-owner=1')) {
    headers.set('oai-authenticated-user-id','local-user');
    headers.set('oai-authenticated-user-email',env.ADMIN_OWNER_EMAIL);
  }
  const options={method:incoming.method,headers};
  if (!['GET','HEAD'].includes(incoming.method)) {options.body=Readable.toWeb(incoming);options.duplex='half';}
  try {
    const response=await worker.fetch(new Request(origin+incoming.url,options),env);
    outgoing.writeHead(response.status,Object.fromEntries(response.headers));
    if (response.body) Readable.fromWeb(response.body).pipe(outgoing);
    else outgoing.end();
  } catch {
    outgoing.writeHead(500).end();
  }
}).listen(port,'0.0.0.0',()=>console.log(`AFIT preview at http://127.0.0.1:${port}`));
