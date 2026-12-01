import {examples, JsonIssue, MAX_INPUT, processJson, utf8Size} from "./json-core.mjs";
import {icon, escapeHtml, highlight, bytesLabel, lineCount, lineLabel, lineNumbers, PREVIEW_LINES, HIGHLIGHT_LIMIT} from "./presentation.mjs";
import {apiPath, clientCommand, recipeCommand} from "./api-examples.mjs";

const $ = id => document.getElementById(id);
let toastTimer;
function notify(message) {
  $("toast").textContent = message;
  $("toast").hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { $("toast").hidden = true; }, 2800);
}
function displayTheme() {
  const dark = document.documentElement.dataset.theme === "dark";
  $("theme").innerHTML = icon(dark ? "sun" : "moon");
  const label = dark ? "Включить светлую тему" : "Включить тёмную тему";
  $("theme").setAttribute("aria-label", label);
  $("theme").title = label;
}
$("theme").addEventListener("click", () => {
  const theme = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
  document.documentElement.dataset.theme = theme;
  try { localStorage.setItem("bracekit-theme", theme); } catch {}
  displayTheme();
});
displayTheme();
async function health() {
  const badge = $("health");
  try {
    const response = await fetch("/healthz", {cache:"no-store"});
    const body = await response.json();
    if (!response.ok || body.status !== "ok") throw new Error();
    badge.classList.add("online");
    badge.lastElementChild.textContent = "API онлайн";
  } catch {
    badge.classList.add("offline");
    badge.lastElementChild.textContent = "API недоступен";
  }
}
void health();

async function copyText(text) {
  try {
    if (!navigator.clipboard) throw new Error();
    await navigator.clipboard.writeText(text);
  } catch {
    const oldFocus = document.activeElement;
    const field = document.createElement("textarea");
    field.value = text;
    field.className = "copy-helper";
    document.body.append(field);
    field.select();
    const copied = document.execCommand("copy");
    field.remove();
    oldFocus?.focus?.({preventScroll:true});
    if (!copied) {notify("Браузер запретил копирование. Выделите текст вручную.");return;}
  }
  notify("Скопировано в буфер обмена");
}
function stats(node, text) {
  node.innerHTML = "<span>" + lineLabel(lineCount(text)) + "</span><i></i><span>" + bytesLabel(utf8Size(text)) + "</span>";
}
function makeTreeBranch(data, label, level = 0) {
  const box = document.createElement(data.children ? "details" : "div");
  box.className = data.children ? "tree-branch" : "tree-leaf";
  const labelHtml = label === null ? "" : '<span class="tree-label">' + escapeHtml(label) + '</span><span class="tree-colon">: </span>';
  if (!data.children) {
    const token = data.token.length > 200 ? data.token.slice(0,200) + "…" : data.token;
    box.innerHTML = labelHtml + '<span class="tok-' + (["boolean","null"].includes(data.kind) ? "literal" : data.kind) + '">' + escapeHtml(token) + '</span>';
    return box;
  }
  const summary = document.createElement("summary");
  const braces = data.kind === "object" ? ["{","}"] : ["[","]"];
  summary.innerHTML = icon("chevron") + labelHtml + '<span class="tree-type">' + braces[0] + ' ' + data.count + ' ' + braces[1] + '</span>';
  box.append(summary);
  const items = document.createElement("div");
  items.className = "tree-children";
  let offset = 0;
  function addBatch() {
    items.querySelector(":scope > button.tree-more")?.remove();
    const end = Math.min(offset + 60, data.children.length);
    for (; offset < end; offset++) {
      const row = data.children[offset];
      items.append(makeTreeBranch(row.value, row.key === null ? String(row.index) : row.key, level + 1));
    }
    if (offset < data.children.length) {
      const more = document.createElement("button");
      more.className = "tree-more";
      more.textContent = "Показать ещё " + Math.min(60, data.children.length - offset);
      more.addEventListener("click", addBatch);
      items.append(more);
    }
  }
  let loaded = false;
  function populate() {
    if (loaded) return;
    loaded = true;
    addBatch();
    box.append(items);
  }
  box.addEventListener("toggle", () => {if (box.open) populate();});
  if (level === 0) {box.open = true; populate();}
  return box;
}

function editor() {
  const source = $("source"), mirror = $("mirror"), out = $("output");
  const codeView = $("code-view"), treeView = $("tree-view"), message = $("result-message");
  let result = null, view = "code", count = 0, lastMode = "format", fileSequence = 0;
  let starterExample = true, dirty = false, pasteInProgress = false, pasteTimer;
  const lineHeight = () => parseFloat(getComputedStyle(source).lineHeight);
  if (/Mac|iPhone|iPad/.test(navigator.platform)) $("shortcut").textContent = "⌘ ↵";

  function position() {
    const head = source.value.slice(0, source.selectionStart);
    const line = head.split("\n").length;
    $("cursor").textContent = "Стр " + line + ", стлб " + (head.length - head.lastIndexOf("\n"));
  }
  function scrollInput() {
    mirror.style.transform = "translate(" + -source.scrollLeft + "px," + -source.scrollTop + "px)";
    const lh = lineHeight();
    if (!lh) return;
    const first = Math.max(0, Math.floor(source.scrollTop / lh));
    const visible = Math.ceil(source.clientHeight / lh) + 2;
    const n = Math.min(Math.max(0, count - first), visible);
    $("in-gutter").textContent = Array.from({length:n}, (_,i) => String(first + i + 1)).join("\n");
    $("in-gutter").style.transform = "translateY(" + -(source.scrollTop % lh) + "px)";
  }
  function syncSource() {
    const value = source.value;
    count = Math.max(1,lineCount(value));
    const large = value.length > HIGHLIGHT_LIMIT;
    source.classList.toggle("plain",large);
    mirror.innerHTML = large ? "" : highlight(value) + "\n";
    stats($("in-stats"),value);
    scrollInput();position();
    source.removeAttribute("aria-invalid");
  }
  function state(text, cls, glyph) {
    const el = $("result-state");
    el.className = "result-state " + cls;
    el.innerHTML = icon(glyph) + "<span>" + escapeHtml(text) + "</span>";
  }
  function tabs(enabled) {
    for (const id of ["code-tab","tree-tab"]) $(id).disabled = !enabled;
    for (const id of ["copy","download"]) $(id).disabled = !enabled || dirty;
    $("code-tab").setAttribute("aria-pressed", String(view === "code"));
    $("tree-tab").setAttribute("aria-pressed", String(view === "tree"));
  }
  function showMessage(title, detail, glyph = "brackets", cls = "") {
    codeView.hidden = treeView.hidden = true;
    treeView.replaceChildren();
    out.textContent = "";
    $("out-gutter").textContent = "";
    message.hidden = false;
    message.className = "result-message " + cls;
    message.innerHTML = '<div class="state-glyph">' + icon(glyph) + '</div><strong>' + escapeHtml(title) + '</strong><p>' + escapeHtml(detail) + '</p>';
  }
  function setPending() {
    if (source.value && result) {
      if (!dirty) {
        dirty = true;
        tabs(true);
        state("Исходник изменён","stale","cursor");
      }
      return;
    }
    dirty = true;
    result = null;view = "code";tabs(false);
    stats($("out-stats"),"");
    state(source.value ? "Ожидает запуска" : "Ожидание ввода","","end");
    showMessage(source.value ? "Исходный JSON изменён" : "Здесь появится результат", source.value ? "Выберите операцию или нажмите " + $("shortcut").textContent + "." : "Вставьте JSON или выберите готовый пример.");
  }
  function render() {
    if (!result) return;
    message.hidden = true;
    codeView.hidden = view !== "code";treeView.hidden = view !== "tree";
    tabs(true);
    if (view === "code") {
      const preview = result.text.slice(0, HIGHLIGHT_LIMIT);
      const lines = preview.split(/\r\n|\r|\n/);
      const shown = lines.slice(0, PREVIEW_LINES).join("\n");
      const limited = result.text.length > HIGHLIGHT_LIMIT || lines.length > PREVIEW_LINES;
      out.innerHTML = highlight(shown) + (limited ? '<span class="preview-cut">\n… Предпросмотр сокращён. Копирование и скачивание сохраняют весь результат.</span>' : "");
      $("out-gutter").textContent = lineNumbers(lineCount(shown));
      codeView.scrollTop = codeView.scrollLeft = 0;
    } else {
      treeView.replaceChildren(makeTreeBranch(result.tree, null));
      if (result.treeTruncated) {
        const note = document.createElement("p");note.className = "tree-note";
        note.textContent = "Показаны первые 5 000 узлов. Полный документ доступен для скачивания.";
        treeView.append(note);
      }
    }
  }
  function run(mode, announce = true) {
    dirty = false;
    lastMode = mode;
    try {
      const data = processJson(source.value, mode, $("indent").value, mode !== "validate");
      source.removeAttribute("aria-invalid");
      view = "code";
      if (mode === "validate") {
        result = null;tabs(false);
        showMessage("JSON корректен","Документ прошёл синтаксическую проверку.","checkCircle","valid-message");
        stats($("out-stats"),source.value);
        state("Проверено","ok","checkCircle");
      } else {
        result = data;
        stats($("out-stats"),result.text);
        state(mode === "minify" ? "Сжато" : "Валидный JSON","ok","checkCircle");
        render();
      }
      if (announce) notify(mode === "validate" ? "Проверка завершена" : mode === "minify" ? "JSON сжат" : "JSON отформатирован");
    } catch (error) {
      if (!(error instanceof JsonIssue)) throw error;
      result = null;view = "code";tabs(false);
      stats($("out-stats"),"");state("Ошибка","error","alert");
      const hasLocation = ["INVALID_JSON","DEPTH_LIMIT"].includes(error.code);
      if (hasLocation) source.setAttribute("aria-invalid","true");
      showMessage(hasLocation ? "Ошибка в JSON" : "Не удалось обработать документ", error.message,"alert","error-message");
      if (hasLocation) {
        const jump = document.createElement("button");jump.className = "jump";
        jump.textContent = "Строка " + error.line + ", столбец " + error.column;
        jump.addEventListener("click",() => {
          source.focus();source.setSelectionRange(error.offset, Math.min(error.offset + 1, source.value.length));
          source.scrollTop = Math.max(0,(error.line - 3) * lineHeight());position();
        });message.append(jump);
      }
    }
  }

  source.addEventListener("scroll",scrollInput);
  const isPaste = type => type === "insertFromPaste" || type === "insertFromPasteAsQuotation";
  function selectStarter() {
    if (starterExample && source.selectionStart === source.selectionEnd) source.select();
  }
  source.addEventListener("paste", event => {
    if (event.defaultPrevented) return;
    if (event.clipboardData?.types.includes("text/plain")) selectStarter();
    // Some mobile keyboards omit inputType. Only the immediately following edit
    // can belong to this native paste; the browser owns selection and undo.
    pasteInProgress = true;
    clearTimeout(pasteTimer);
    pasteTimer = setTimeout(() => {pasteInProgress = false;}, 0);
  });
  source.addEventListener("beforeinput", event => {
    if (isPaste(event.inputType)) selectStarter();
  });
  source.addEventListener("input", event => {
    const pasted = isPaste(event.inputType) || (pasteInProgress && !event.isComposing && (!event.inputType || event.inputType === "insertText"));
    pasteInProgress = false;
    clearTimeout(pasteTimer);
    starterExample = false;
    fileSequence++;
    syncSource();
    if (pasted && source.value.length) run("format", false);
    else setPending();
  });
  for (const evt of ["keyup","click","select","focus"]) source.addEventListener(evt,position);
  window.addEventListener("resize",scrollInput);
  document.fonts?.ready.then(scrollInput);
  for (const mode of ["format","minify","validate"]) $(mode).addEventListener("click",()=>run(mode));
  $("indent").addEventListener("change",()=>{if(source.value && !dirty) run("format");});
  document.addEventListener("keydown",event => {
    if ((event.ctrlKey || event.metaKey) && event.key === "Enter") {event.preventDefault();run("format");}
  });
  $("example").addEventListener("change",event => {
    const item = examples[event.target.value];
    if (!item) return;
    starterExample = false;
    fileSequence++;source.value = item.source;source.scrollTop = source.scrollLeft = 0;
    source.setSelectionRange(0,0);syncSource();run("format",false);
    event.target.value = "";notify("Загружен пример «" + item.name + "»");
  });
  $("clear").addEventListener("click",()=>{
    starterExample = false;fileSequence++;
    source.value = "";syncSource();setPending();source.focus();
  });
  $("upload").addEventListener("click",()=> $("file").click());
  async function loadFile(file) {
    if (!file) return;
    const seq = ++fileSequence;
    if (file.size > MAX_INPUT) {notify("Файл превышает 1 МиБ.");return;}
    try {
      const text = new TextDecoder("utf-8",{fatal:true}).decode(await file.arrayBuffer());
      if (seq !== fileSequence) return;
      starterExample = false;
      source.value = text;source.setSelectionRange(0,0);source.scrollTop = source.scrollLeft = 0;
      syncSource();run("format",false);notify("Открыт файл «" + file.name + "»");
    } catch { notify("Не удалось прочитать файл. Используйте JSON в UTF-8."); }
  }
  $("file").addEventListener("change",event => {void loadFile(event.target.files[0]);event.target.value = "";});
  const drop = $("input-pane");
  drop.addEventListener("dragover",event => {if(event.dataTransfer.types.includes("Files")) {event.preventDefault();drop.classList.add("dragging");}});
  drop.addEventListener("dragleave",event => {if (!drop.contains(event.relatedTarget)) drop.classList.remove("dragging");});
  drop.addEventListener("drop",event => {event.preventDefault();drop.classList.remove("dragging");void loadFile(event.dataTransfer.files[0]);});
  $("code-tab").addEventListener("click",()=>{view = "code";render();});
  $("tree-tab").addEventListener("click",()=>{view = "tree";render();});
  $("copy").addEventListener("click",()=>{if(result) void copyText(result.text);});
  $("download").addEventListener("click",()=> {
    if (!result) return;
    const url = URL.createObjectURL(new Blob([result.text], {type:"application/json"}));
    const a = document.createElement("a");a.href = url;a.download = lastMode === "minify" ? "minified.json" : "formatted.json";
    document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),2000);
  });
  source.setSelectionRange(0,0);syncSource();run("format",false);
}

function docs() {
  const method = $("try-method"), indent = $("try-indent"), input = $("try-input"), button = $("run-try");
  const clients = document.querySelectorAll("[data-client]");
  const hints = {
    curl: "Команда для Bash, zsh или WSL.",
    powershell: "Сохраните тело запроса в input.json в UTF-8. PowerShell прочитает его из текущей папки.",
    javascript: "Выполните в консоли этой страницы или в ES-модуле Node.js."
  };
  let client = "curl", revision = 0;

  function updateCode() {
    $("try-indent-label").hidden = method.value !== "format";
    $("curl").textContent = clientCommand(client, location.origin, method.value, indent.value, input.value);
    $("client-hint").textContent = hints[client];
    for (const control of clients) control.setAttribute("aria-pressed", String(control.dataset.client === client));
  }
  function changeRequest() {
    revision++;
    $("try-response").hidden = true;
    updateCode();
  }
  method.addEventListener("change",changeRequest);
  indent.addEventListener("change",changeRequest);
  input.addEventListener("input",changeRequest);
  for (const control of clients) {
    control.addEventListener("click", () => {client = control.dataset.client; updateCode();});
  }
  updateCode();

  button.addEventListener("click", async () => {
    const sentRevision = revision;
    button.disabled = true;
    $("try-response").hidden = false;
    $("http-status").textContent = "Отправка…";
    $("http-body").textContent = "";
    try {
      const res = await fetch(apiPath(method.value,indent.value), {
        method:"POST", headers:{"Content-Type":"application/json"}, body:input.value
      });
      const text = await res.text();
      if (sentRevision === revision) {
        $("http-status").textContent = "HTTP " + res.status;
        $("http-body").textContent = text;
      }
    } catch {
      if (sentRevision === revision) $("http-status").textContent = "Сервер недоступен";
    } finally {button.disabled = false;}
  });
}

for (const block of document.querySelectorAll("[data-recipe]")) {
  block.textContent = recipeCommand(block.dataset.recipe, location.origin);
}
for (const button of document.querySelectorAll("[data-copy-id]")) {
  button.addEventListener("click", () => copyText($(button.dataset.copyId).textContent));
}
if (document.body.dataset.page === "editor") editor(); else docs();
