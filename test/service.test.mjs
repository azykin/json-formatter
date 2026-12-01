import test, {before, after} from "node:test";
import assert from "node:assert/strict";
import {once} from "node:events";
import http from "node:http";
import {createServer} from "../server/start.mjs";
import {processJson, MAX_INPUT, MAX_DEPTH} from "../public/assets/json-core.mjs";
import {ResultDocument} from "../public/assets/result-document.mjs";
import {characterCount, metricsHtml} from "../public/assets/presentation.mjs";

let server, origin;
before(async () => {
  server = createServer().listen(0,"127.0.0.1");
  await once(server,"listening");
  origin = "http://127.0.0.1:" + server.address().port;
});
after(async () => {
  const closed = once(server,"close");server.close();server.closeAllConnections();await closed;
});
function post(path, body, type = "application/json") {
  return fetch(origin + "/api/v1/" + path,{method:"POST",headers:{"Content-Type":type},body});
}
test("Root and HEAD serve a real editor with discovery links", async () => {
  const root = await fetch(origin);
  assert.equal(root.status,200);assert.match(root.headers.get("content-type"),/text\/html/);
  const html = await root.text();assert.match(html,/<textarea id="source"/);assert.match(html,/<title>Форматтер JSON/);
  assert.match(html,/<textarea id="output" aria-label="JSON результата"/);
  assert.match(html,/id="jsonl-tab"/);assert.match(html,/https:\/\/my-awesome\.domain\.com\/api\/v1\/format/);
  assert.match(root.headers.get("link"),/service-desc/);
  const head = await fetch(origin,{method:"HEAD"});assert.equal(head.status,200);assert.equal(await head.text(),"");
});
test("Health, API discovery, OpenAPI and documentation are reachable", async () => {
  assert.deepEqual(await (await fetch(origin + "/healthz")).json(),{status:"ok",service:"bracekit"});
  const discovery = await (await fetch(origin + "/api/v1")).json();assert.equal(discovery.endpoints.length,3);
  const spec = await (await fetch(origin + "/openapi.json")).json();assert.equal(spec.openapi,"3.1.0");
  assert.ok(spec.paths["/api/v1/format"].post);assert.ok(spec.paths["/api/v1/validate"].post);
  const docs = await (await fetch(origin + "/docs")).text();
  assert.match(docs,/Пробный запрос/);
  assert.match(docs,/my-awesome\.domain\.com\/api\/v1\/minify/);
});
test("Public assets, self-host archive and real 404 responses",async () => {
  for (const [path, type] of [["/assets/app.mjs","javascript"],["/assets/style.css","css"],["/assets/braces.svg","svg"],["/assets/fonts/inter-cyrillic.woff2","woff2"]]) {
    const res = await fetch(origin + path);assert.equal(res.status,200);assert.ok(res.headers.get("content-type").includes(type));
  }
  const zip = await fetch(origin + "/bracekit-server.zip");assert.equal(zip.status,200);
  assert.equal(Buffer.from(await zip.arrayBuffer()).readUInt32LE(0),0x04034b50);
  for (const path of ["/missing","/api/v1/missing","/server/start.mjs","/assets/..%2fserver/start.mjs"]) assert.equal((await fetch(origin+path)).status,404);
});
test("Format and minify preserve lexemes, order and duplicates",async () => {
  const raw = String.raw`{"b":900719925474099312345,"2":1e+300,"1":-0,"b":"\u0041","mix":[true,null,false]}`;
  const format = await post("format?indent=4",raw);assert.equal(format.status,200);
  const pretty = await format.text();assert.match(pretty,/\n {4}"b": 900719925474099312345,/);
  assert.equal(await (await post("minify",pretty)).text(),raw);
});
test("All indentation options including tabs",async () => {
  for (const [setting, whitespace] of [["2","  "],["3","   "],["4","    "],["tab","\t"]]) {
    assert.equal(await (await post("format?indent="+setting,'{"a":1}')).text(),'{\n'+whitespace+'"a": 1\n}');
  }
  const res = await post("format?indent=8","null");assert.equal(res.status,400);assert.equal((await res.json()).error.code,"INVALID_INDENT");
});
test("All scalar and container roots, escapes and UTF-8",async () => {
  for (const raw of ["null","true","false","0","-0","1.20","2.1e-80","[]","{}",'"привет 🛠"','"a / b"',String.raw`"a\"b\\c"`]) {
    const res = await post("validate",raw);assert.equal(res.status,200,raw);assert.equal((await res.json()).valid,true);
    assert.equal(await (await post("minify",raw)).text(),raw);
  }
  assert.equal(await (await post("minify",Buffer.from("\ufeff \n[ 1 ]"))).text(),"[1]");
});
test("Invalid syntax returns 400 with a precise location including CRLF",async () => {
  const bad = '{\r\n "key": [1,]\r\n}';
  const res = await post("validate",bad);assert.equal(res.status,400);
  const body = await res.json();assert.equal(body.valid,false);assert.equal(body.error.line,2);assert.equal(body.error.column,12);assert.equal(body.error.offset,bad.indexOf("]"));
  for (const invalid of [""," ","{]","[1 2]","1.","01","1e","NaN","null x",'{"a":true,}',String.raw`"\u12G4"`,'"unterminated', '"line\nbreak"']) {
    const result = await post("format",invalid);assert.equal(result.status,400,invalid);
    assert.equal((await result.json()).error.code,"INVALID_JSON",invalid);
  }
});
test("Media type, invalid UTF-8, method and cache headers",async () => {
  assert.equal((await post("validate","{}","text/plain")).status,415);
  assert.equal((await post("validate","{}","application/problem+json; charset=UTF-8")).status,200);
  const invalid = await post("validate",new Uint8Array([0x22,0xc0,0x22]));assert.equal(invalid.status,400);assert.equal((await invalid.json()).error.code,"INVALID_ENCODING");
  const method = await fetch(origin+"/api/v1/minify");assert.equal(method.status,405);assert.equal(method.headers.get("allow"),"POST");
  assert.equal((await post("validate","{}")).headers.get("cache-control"),"no-store");
});
test("Input size is enforced in bytes and at the exact boundary",async () => {
  const exact = '"' + "a".repeat(MAX_INPUT - 2) + '"';
  assert.equal((await post("validate",exact)).status,200);
  const res = await post("minify",exact + " ");assert.equal(res.status,413);assert.equal((await res.json()).error.code,"INPUT_TOO_LARGE");
  const multi = '"' + "я".repeat(MAX_INPUT / 2) + '"';assert.equal((await post("validate",multi)).status,413);
});
test("Oversized chunked request receives a JSON 413",async () => {
  const body = await new Promise((resolve,reject) => {
    const req = http.request(origin+"/api/v1/validate",{method:"POST",headers:{"Content-Type":"application/json","Transfer-Encoding":"chunked"}},response => {
      const chunks=[];response.on("data",c=>chunks.push(c));response.on("end",()=>resolve([response.statusCode,Buffer.concat(chunks).toString()]));
    });
    req.on("error",reject);req.write(" ".repeat(MAX_INPUT));req.end("{}");
  });
  assert.equal(body[0],413);assert.equal(JSON.parse(body[1]).error.code,"INPUT_TOO_LARGE");
});
test("Depth and output amplification are independently bounded",async () => {
  const arrays = n => "[".repeat(n) + "0" + "]".repeat(n);
  assert.equal((await post("validate",arrays(MAX_DEPTH))).status,200);
  assert.equal((await post("validate",arrays(MAX_DEPTH + 1))).status,413);
  const wide = "[".repeat(100) + Array(12000).fill("0").join(",") + "]".repeat(100);
  const format = await post("format?indent=4",wide);assert.equal(format.status,413);assert.equal((await format.json()).error.code,"OUTPUT_TOO_LARGE");
  assert.equal((await post("validate",wide)).status,200);
});
test("A large tree preview is bounded while full output survives",() => {
  const raw = "[" + Array(6000).fill("1").join(",") + "]";
  const result = processJson(raw,"minify","2",true);
  assert.equal(result.treeTruncated,true);assert.equal(result.tree.count,6000);assert.equal(result.tree.children.length,4999);assert.equal(result.text,raw);
});
test("JSONL splits only the root array and preserves JSON lexemes", () => {
  const first = String.raw`{"x":900719925474099312345,"x":"\u0041,\n","nested":[[1,2],3]}`;
  const records = [first, "[true,false]", "null", "-0", "1.20e-09"];
  const json = "[" + records.join(",") + "]";
  const doc = new ResultDocument(processJson(json).text, "format", "2");
  assert.equal(doc.text("jsonl"), records.join("\n"));
  doc.edit("jsonl", records.join("\r\n") + "\r\n");
  assert.equal(processJson(doc.text("code"), "minify").text, json);
  assert.equal(doc.tree().tree.count, records.length);
  for (const [source, lines] of [["[]",""],["[1]","1"],["null","null"],["{}","{}"],["[[1,2]]","[1,2]"]]) {
    const result = new ResultDocument(source,"minify","2");
    assert.equal(result.text("jsonl"), lines);
    result.edit("jsonl",lines);
    assert.equal(result.text("code"),source);
  }
});
test("Alternate views retain exact drafts and invalid JSONL points to the offending record", () => {
  const result = new ResultDocument('{"x":1}', "minify", "2");
  const handEdited = '  { "x" : 42 }\n';
  result.edit("code",handEdited);
  assert.equal(result.text("jsonl"),'{"x":42}');
  assert.equal(result.text("code"),handEdited);
  const invalid = ' {"x":42} \n{]\n';
  result.edit("jsonl",invalid);
  assert.throws(() => result.tree(), {code:"INVALID_JSON",line:2,column:2});
  assert.equal(result.text("jsonl"),invalid);
  result.edit("jsonl",'{"x":42}\n\n');
  assert.throws(() => result.text("code"),{line:2,column:1});
  result.edit("jsonl",' {"x":99} \n');
  assert.equal(result.text("code"),'{"x":99}');
  assert.equal(result.text("jsonl"),' {"x":99} \n');
  result.edit("jsonl",'[1,2]\n');
  assert.equal(result.text("code"),'[[1,2]]');
  result.edit("jsonl",'7\n8');
  assert.equal(result.text("code"),'[7,8]');
  result.edit("code","{");
  assert.throws(() => result.text("jsonl"),{code:"INVALID_JSON"});
  assert.equal(result.text("code"),"{");
});
test("Character and byte counts describe the exact text of each view", () => {
  const compact = '["я","🚀"]';
  const pretty = processJson(compact).text;
  const lines = processJson(compact, "jsonl").text;
  assert.equal(characterCount(compact),9);
  assert.equal(characterCount(pretty),16);
  assert.equal(characterCount(lines),7);
  assert.match(metricsHtml("🚀\n"),/2 строки.*2 символа.*5 Б/);
  assert.match(metricsHtml(""),/0 строк.*0 символов.*0 Б/);
});
test("Formatted output larger than the HTTP input limit stays editable in other views", () => {
  const compact = "[" + "0,".repeat(95000) + "0]";
  const pretty = processJson("[[" + compact + "]]", "format", "4").text;
  assert.ok(pretty.length > MAX_INPUT);
  const doc = new ResultDocument(pretty, "format", "4");
  const line = "[" + compact + "]";
  assert.equal(doc.text("jsonl"),line);
  doc.edit("jsonl",line + "\n");
  assert.equal(doc.text("code"),pretty);
  assert.equal(doc.tree().tree.count,1);
});
test("Browser processing and HTTP produce the same result under concurrent calls",async () => {
  await Promise.all(Array.from({length:12},async (_,i) => {
    const source = JSON.stringify({i,name:"Тест",a:[null,false,1]});
    const result = await post("format",source);assert.equal(await result.text(),processJson(source).text);
  }));
});
