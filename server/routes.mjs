import {api} from "./api.mjs";
import {page} from "./pages.mjs";

const pages = new Map([["/","editor"],["/docs","docs"],["/docs/","docs"]]);
const cachedHtml = new Map();
const htmlHeaders = {
  "Content-Type":"text/html; charset=utf-8", "Cache-Control":"no-cache", "X-Content-Type-Options":"nosniff", "Referrer-Policy":"same-origin",
  "Content-Security-Policy":"default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; font-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'none'; form-action 'none'",
  "Link":'</docs>; rel="service-doc"; type="text/html", </openapi.json>; rel="service-desc"; type="application/json"'
};

export async function route(request) {
  const path = new URL(request.url).pathname;
  if (pages.has(path)) {
    if (!["GET","HEAD"].includes(request.method)) return new Response(null,{status:405,headers:{Allow:"GET, HEAD"}});
    if (request.method === "HEAD") return new Response(null,{headers:htmlHeaders});
    if (!cachedHtml.has(path)) cachedHtml.set(path,page(pages.get(path)));
    return new Response(cachedHtml.get(path),{headers:htmlHeaders});
  }
  if (path === "/favicon.ico") return new Response(null,{status:302,headers:{Location:"/favicon.svg"}});
  return api(request);
}
