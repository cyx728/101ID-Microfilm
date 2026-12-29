// Front-end launcher. Serve only browser assets. No access to a database or roster.
import http from 'node:http';
import { readFileSync, createReadStream, statSync } from 'node:fs';
import { resolve, extname, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawn } from 'node:child_process';
import { pipeline } from 'node:stream/promises';

const root=fileURLToPath(new URL('../',import.meta.url));
const host='127.0.0.1';
const port=Number(process.env.FESTIVAL_FRONT_PORT||3028);
const backend=Number(process.env.FESTIVAL_PORT||3027);
if (![port,backend].every(n=>Number.isInteger(n)&&n>0&&n<65536)||port===backend) throw new Error('请选择两个不同的有效端口。');
const origin='http://'+host+':'+port;
const mime={'.html':'text/html; charset=utf-8','.css':'text/css','.js':'text/javascript','.mjs':'text/javascript',
  '.jpg':'image/jpeg','.webp':'image/webp','.gif':'image/gif','.png':'image/png','.woff':'font/woff','.woff2':'font/woff2','.svg':'image/svg+xml',
  '.mp3':'audio/mpeg','.mp4':'video/mp4','.vtt':'text/vtt','.ics':'text/calendar; charset=utf-8','.txt':'text/plain',
  '.docx':'application/vnd.openxmlformats-officedocument.wordprocessingml.document'};
function error(res,status,message) {
  if (res.headersSent) return res.destroy();
  res.writeHead(status,{'Content-Type':'application/json; charset=utf-8'});
  res.end(JSON.stringify({error:message}));
}
function proxy(req,res,path) {
  const read=['GET','HEAD'].includes(req.method);
  if ((req.headers.origin && req.headers.origin!==origin) || (!read && (req.headers.origin!==origin || req.headers['x-festival-request']!=='1')) ||
    ['cross-site','same-site'].includes(req.headers['sec-fetch-site'])) return error(res,403,'请从本机网页进入。');
  // Fixed loopback destination. Do not forward arbitrary client headers, URLs, or redirects.
  const headers={origin:'http://'+host+':'+backend,'sec-fetch-site':'same-origin'};
  for(const name of ['cookie','x-festival-request','x-festival-share','x-form-revision','x-file-name','content-length','content-type','range']) {
    if(req.headers[name]!==undefined) headers[name]=req.headers[name];
  }
  const up=http.request({hostname:host,port:backend,path,method:req.method,headers},reply=>{
    const out={};
    for(const key of ['content-type','content-length','set-cookie','content-disposition','content-range','accept-ranges']) {
      if(reply.headers[key]!==undefined) out[key]=reply.headers[key];
    }
    res.writeHead(reply.statusCode,out);
    pipeline(reply,res).catch(()=>res.destroy());
  });
  up.setTimeout(read && path==='/api/state' ? 3500 : 120000,()=>up.destroy());
  up.on('error',()=>{
    if (res.destroyed) return;
    if (!res.headersSent && req.method==='GET' && path==='/api/state') {
      res.writeHead(200,{'Content-Type':'application/json'});
      return res.end('{"offline":true}');
    }
    error(res,502,'本机收件服务未连接。');
  });
  req.once('aborted',()=>up.destroy());
  res.once('close',()=>{ if (!res.writableFinished) up.destroy(); });
  req.pipe(up);
}
async function serve(req,res) {
  res.setHeader('X-Frame-Options','DENY');
  res.setHeader('Cache-Control','no-store');
  res.setHeader('X-Content-Type-Options','nosniff');
  res.setHeader('Cross-Origin-Resource-Policy','same-origin');
  res.setHeader('Referrer-Policy','same-origin');
  if(req.headers.host!==host+':'+port) return error(res,403,'仅允许本机访问。');
  const path=req.url.split('?')[0];
  if(/^\/api\/[a-z0-9/-]+$/.test(path)) return proxy(req,res,path);
  if(!['GET','HEAD'].includes(req.method)) return error(res,405,'不支持的请求方法。');
  if(['/', '/index.html'].includes(path)) {
    const text=readFileSync(resolve(root,'index.html'),'utf8').replace('name="festival-service" content="static"','name="festival-service" content="preview"');
    res.writeHead(200,{'Content-Type':mime['.html'],'Content-Length':Buffer.byteLength(text)});
    return res.end(req.method==='HEAD'?undefined:text);
  }
  const type=mime[extname(path)],file=resolve(root,path.slice(1));
  if(!type||!/^\/(lib|styles|assets)\/[a-z0-9A-Z_/-]+\.[a-z0-9]+$/.test(path)||!file.startsWith(root.endsWith(sep)?root:root+sep))
    return error(res,404,'页面不存在。');
  const {size}=statSync(file);
  const range=req.headers.range?.match(/^bytes=(\d+)-(\d*)$/);
  const start=range?Number(range[1]):0,end=range?.[2]?Math.min(Number(range[2]),size-1):size-1;
  if(start>end) return error(res,416,'无效范围。');
  if(range) res.setHeader('Content-Range',`bytes ${start}-${end}/${size}`);
  res.writeHead(range?206:200,{'Content-Type':type,'Content-Length':end-start+1,'Accept-Ranges':'bytes','Cache-Control':'no-cache'});
  if(req.method==='HEAD') return res.end();
  await pipeline(createReadStream(file,{start,end}),res);
}
const server=http.createServer({requestTimeout:2*3600000},(req,res)=>serve(req,res).catch(()=>error(res,404,'未找到资源。')));
server.on('error',e=>{console.error(e.code==='EADDRINUSE'?'端口已占用，请查看已打开的前端窗口。':'前端启动失败。');process.exitCode=1;});
server.listen(port,host,()=>{
  console.log('\n  下一帧 – 网站前端   '+origin+'/');
  console.log('  后端未启动时仅可浏览公开内容。启动后端后，刷新本页即可连接。');
  console.log('  请保留此窗口，按 Ctrl+C 停止前端。\n');
  if(process.platform==='win32' && process.argv.includes('--open') && process.env.FESTIVAL_NO_OPEN!=='1'){
    const browser=spawn('rundll32.exe',['url.dll,FileProtocolHandler',origin+'/'],{windowsHide:true,detached:true,stdio:'ignore'});
    browser.on('error',()=>console.warn('请手动打开上方网址。'));browser.unref();
  }
});
