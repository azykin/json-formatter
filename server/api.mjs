import {JsonIssue, MAX_DEPTH, MAX_INPUT, MAX_OUTPUT, processJson} from "../public/assets/json-core.mjs";

export const endpoints = ["format", "minify", "validate"];
const commonHeaders = {"X-Content-Type-Options":"nosniff", "Cache-Control":"no-store"};
function json(data, status = 200, extra = {}) {
  return new Response(JSON.stringify(data), {status, headers:{"Content-Type":"application/json; charset=utf-8", ...commonHeaders, ...extra}});
}
function issue(code, message, status, extra = {}) {
  return json({valid:false, error:{code, message}}, status, extra);
}
const errorSchema = {
  type:"object", required:["valid","error"],
  properties:{valid:{const:false}, error:{type:"object", required:["code","message"], properties:{
    code:{type:"string"}, message:{type:"string"}, line:{type:"integer", minimum:1}, column:{type:"integer", minimum:1}, offset:{type:"integer", minimum:0}
  }}}
};
const response = (description, schema, example) => ({description, content:{"application/json":{schema, example}}});
export function openapi() {
  const paths = {};
  const documentExample = {id:42, active:true};
  const syntaxError = {valid:false, error:{code:"INVALID_JSON", message:"Ожидается значение JSON.", line:1, column:6, offset:5}};
  for (const name of endpoints) {
    const validation = name === "validate";
    paths["/api/v1/" + name] = {post:{
      operationId:name, summary:{format:"Форматировать JSON", minify:"Убрать пробельные символы между токенами", validate:"Проверить синтаксис"}[name],
      description:validation ? "Проверяет синтаксис любого корневого значения JSON. Ошибка синтаксиса возвращает HTTP 400." : "Возвращает сам преобразованный документ, сохраняя исходную запись чисел и порядок полей.",
      parameters:name === "format" ? [{in:"query", name:"indent", description:"Число пробелов или tab для одного символа табуляции.", schema:{type:"string", enum:["2","3","4","tab"], default:"2"}}] : [],
      requestBody:{required:true, description:"Исходный JSON в UTF-8. Поддерживаются также типы application/*+json.", content:{"application/json":{schema:{}, example:documentExample}}},
      responses:{
        "200":response(validation ? "Корректный JSON" : "Преобразованный документ JSON", validation ? {type:"object", properties:{valid:{const:true}}, required:["valid"]} : {}, validation ? {valid:true} : documentExample),
        "400":response("Ошибка синтаксиса, кодировки или параметра. Пример для тела {\"x\":].", errorSchema, syntaxError),
        "413":response("Превышен лимит размера или глубины", errorSchema),
        "415":response("Требуется Content-Type: application/json", errorSchema)
      }
    }};
  }
  paths["/healthz"] = {get:{operationId:"health", summary:"Состояние сервиса", responses:{"200":response("Сервис готов", {type:"object", required:["status","service"], properties:{status:{const:"ok"},service:{const:"bracekit"}}})}}};
  return {openapi:"3.1.0",info:{title:"Bracekit JSON API", version:"1.0.0", description:"Отправляйте исходный JSON как тело запроса в UTF-8. До 1 МиБ входных данных, 4 МиБ результата и 128 уровней вложенности."},servers:[{url:"/"}], paths};
}

async function readInput(request) {
  const limitError = () => new JsonIssue("INPUT_TOO_LARGE","Документ превышает 1 МиБ.","");
  if (Number(request.headers.get("content-length")) > MAX_INPUT) throw limitError();
  if (!request.body) return "";
  const reader = request.body.getReader();
  const decoder = new TextDecoder("utf-8", {fatal:true, ignoreBOM:true});
  const chunks = [];
  let bytes = 0;
  try {
    for (;;) {
      const {done, value} = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > MAX_INPUT) {
        throw limitError();
      }
      chunks.push(decoder.decode(value, {stream:true}));
    }
    chunks.push(decoder.decode());
  } catch (error) {
    if (error instanceof JsonIssue) throw error;
    if (error instanceof TypeError) throw new JsonIssue("INVALID_ENCODING","Тело запроса должно быть в UTF-8.","");
    throw error;
  } finally { reader.releaseLock(); }
  return chunks.join("");
}

export async function api(request) {
  const url = new URL(request.url);
  const path = url.pathname.replace(/\/$/, "");
  const discovery = path === "/api" || path === "/api/v1";
  if (path === "/healthz" || path === "/openapi.json" || discovery) {
    if (!["GET","HEAD"].includes(request.method)) return issue("METHOD_NOT_ALLOWED","Используйте GET или HEAD.",405,{Allow:"GET, HEAD"});
    const result = path === "/healthz" ? {status:"ok",service:"bracekit"} : path === "/openapi.json" ? openapi() : {
      name:"Bracekit JSON API", version:"1.0.0", docs:"/docs", openapi:"/openapi.json", health:"/healthz", endpoints:endpoints.map(name => ({method:"POST", path:"/api/v1/" + name})),
      limits:{inputBytes:MAX_INPUT, outputBytes:MAX_OUTPUT, depth:MAX_DEPTH}
    };
    return request.method === "HEAD" ? new Response(null, {headers:json(result).headers}) : json(result);
  }
  const match = /^\/api\/v1\/(format|minify|validate)$/.exec(path);
  if (!match) return issue("NOT_FOUND","Такого маршрута нет.",404);
  if (request.method !== "POST") return issue("METHOD_NOT_ALLOWED","Используйте POST.",405,{Allow:"POST"});
  if (request.headers.has("content-encoding") && request.headers.get("content-encoding").toLowerCase() !== "identity") return issue("UNSUPPORTED_ENCODING","Требуется тело запроса в UTF-8 без сжатия.",415);
  const media = (request.headers.get("content-type") || "").split(";")[0].trim().toLowerCase();
  if (media !== "application/json" && !/^application\/[a-z0-9!#$&^_.+-]+\+json$/.test(media)) return issue("UNSUPPORTED_MEDIA_TYPE","Требуется Content-Type: application/json.",415);
  try {
    let source = await readInput(request);
    if (source.charCodeAt(0) === 0xfeff) source = source.slice(1);
    const result = processJson(source, match[1], url.searchParams.get("indent") ?? "2");
    if (match[1] === "validate") return json({valid:true});
    return new Response(result.text,{headers:{"Content-Type":"application/json; charset=utf-8", ...commonHeaders}});
  } catch (error) {
    if (!(error instanceof JsonIssue)) throw error;
    const status = ["INPUT_TOO_LARGE", "OUTPUT_TOO_LARGE", "DEPTH_LIMIT"].includes(error.code) ? 413 : 400;
    const detail = {code:error.code, message:error.message};
    if (error.code === "INVALID_JSON" || error.code === "DEPTH_LIMIT") Object.assign(detail, {line:error.line, column:error.column, offset:error.offset});
    return json({valid:false, error:detail},status);
  }
}
