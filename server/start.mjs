import http from "node:http";
import {Readable} from "node:stream";
import {readFile, readdir} from "node:fs/promises";
import {fileURLToPath} from "node:url";
import {join, relative, sep, extname} from "node:path";
import {route} from "./routes.mjs";
import {buildRelease} from "../scripts/release.mjs";

const publicDir = fileURLToPath(new URL("../public/",import.meta.url));
const types = {".css":"text/css; charset=utf-8",".mjs":"text/javascript; charset=utf-8",".js":"text/javascript; charset=utf-8",".svg":"image/svg+xml",".woff2":"font/woff2",".txt":"text/plain; charset=utf-8",".zip":"application/zip"};
const assets = new Map();
async function index(dir) {
  for (const file of await readdir(dir,{withFileTypes:true})) {
    const path = join(dir,file.name);
    if (file.isDirectory()) await index(path);
    else if (file.isFile()) assets.set("/" + relative(publicDir,path).split(sep).join("/"),path);
  }
}
await index(publicDir);
let release;
async function asset(request, path) {
  if (request.method !== "GET" && request.method !== "HEAD") return new Response(null,{status:405,headers:{Allow:"GET, HEAD"}});
  const archive = path === "/bracekit-server.zip";
  const headers = {"Content-Type":types[extname(path)] || "application/octet-stream","Cache-Control":"no-cache","X-Content-Type-Options":"nosniff"};
  if (archive) headers["Content-Disposition"] = 'attachment; filename="bracekit-server.zip"';
  if (request.method === "HEAD") return new Response(null,{headers});
  if (archive && !assets.has(path)) {
    release ??= buildRelease().catch(error => {release = undefined;throw error;});
    return new Response(await release,{headers});
  }
  return new Response(await readFile(assets.get(path)),{headers});
}

export function createServer() {
  const server = http.createServer({requestTimeout:20_000,headersTimeout:12_000},async (incoming,outgoing) => {
    try {
      const url = new URL(incoming.url || "/","http://localhost");
      const init = {method:incoming.method,headers:incoming.headers};
      if (!["GET","HEAD"].includes(incoming.method)) {
        init.body = Readable.toWeb(incoming);
        init.duplex = "half";
      }
      const request = new Request(url,init);
      const response = assets.has(url.pathname) || url.pathname === "/bracekit-server.zip" ? await asset(request,url.pathname) : await route(request);
      const headers = Object.fromEntries(response.headers);
      if (init.body && !incoming.readableEnded) {
        // An early rejection can leave body bytes on this socket. Flush the
        // response and close it instead of reusing it for another request.
        headers.connection = "close";
        incoming.resume();
      }
      outgoing.writeHead(response.status,headers);
      if (request.method === "HEAD" || !response.body) outgoing.end();
      else outgoing.end(Buffer.from(await response.arrayBuffer()));
    } catch (error) {
      if (!outgoing.headersSent) outgoing.writeHead(500,{"Content-Type":"application/json","Cache-Control":"no-store"});
      outgoing.end('{"error":{"code":"INTERNAL_ERROR","message":"Internal server error"}}');
    }
  });
  server.keepAliveTimeout = 5_000;
  return server;
}
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const port = Number(process.env.PORT ?? 8080);
  const bind = process.env.HOST ?? "0.0.0.0";
  const server = createServer();
  server.listen(port,bind,()=>console.log("Bracekit is listening on " + bind + ":" + port));
  for (const signal of ["SIGTERM","SIGINT"]) process.once(signal,()=>server.close());
}
