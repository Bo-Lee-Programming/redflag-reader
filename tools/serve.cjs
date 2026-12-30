// Tiny static server for local testing: node tools/serve.cjs [port]
const http=require("http"),fs=require("fs"),path=require("path");
const root=path.join(__dirname,"..","app"),port=+process.argv[2]||8765;
const types={".html":"text/html; charset=utf-8",".js":"text/javascript",".css":"text/css",".svg":"image/svg+xml",".png":"image/png",".webmanifest":"application/manifest+json",".json":"application/json"};
http.createServer((q,s)=>{let p=decodeURIComponent(q.url.split("?")[0]);if(p.endsWith("/"))p+="index.html";const f=path.join(root,path.normalize(p));
if(!f.startsWith(root))return s.writeHead(403).end();fs.readFile(f,(e,d)=>{if(e)return s.writeHead(404).end("not found");s.writeHead(200,{"Content-Type":types[path.extname(f)]||"application/octet-stream"});s.end(d);});}).listen(port,"127.0.0.1",()=>console.log("http://127.0.0.1:"+port));
