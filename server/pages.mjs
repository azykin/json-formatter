import {quickApi, apiGuide} from "./api-guide.mjs";
import {examples, processJson} from "../public/assets/json-core.mjs";
import {icon, escapeHtml, highlight, lineCount, lineNumbers, metricsHtml} from "../public/assets/presentation.mjs";

const logo = '<svg aria-hidden="true" viewBox="0 0 36 36" width="34" height="34"><rect width="36" height="36" rx="8" fill="#ff702d"/><path d="M14 9h-3v6l-3 3 3 3v6h3m8-18h3v6l3 3-3 3v6h-3" stroke="#1b1b19" stroke-width="2.7" stroke-linecap="square" stroke-linejoin="miter" fill="none"/><rect x="16.5" y="16.5" width="3" height="3" fill="#1b1b19"/></svg>';
function iconButton(id, label, name, extra = "") {
  return '<button type="button" class="icon-btn ' + extra + '" id="' + id + '" title="' + label + '" aria-label="' + label + '">' + icon(name) + '</button>';
}
function nav(current) {
  return '<header class="masthead"><div class="wrap top-inner"><a class="brand" href="/" aria-label="Bracekit, главная">' + logo + '<span>Bracekit</span></a><span class="nav-divider" aria-hidden="true"></span><nav aria-label="Основная навигация"><a href="/" ' + (current === "editor" ? 'aria-current="page"' : '') + '>' + icon("brackets") + '<span>Редактор</span></a><a href="/docs" ' + (current === "docs" ? 'aria-current="page"' : '') + '>' + icon("book") + '<span>Документация API</span></a></nav><div class="head-right"><a href="/healthz" id="health" class="health" title="Открыть ответ /healthz"><i></i><span>Статус API</span></a><span class="right-divider"></span>' + iconButton("theme","Переключить тему","moon") + '</div></div></header>';
}
const art = '<div class="hero-art" aria-hidden="true"><img src="/assets/braces.svg" alt="" width="388" height="142"></div>';
function hero(title, description) {
  return '<section class="hero"><div class="hero-copy"><h1>' + title + '</h1><p>' + description + '</p></div>' + art + '</section>';
}
const sample = examples.orbital.source;
const formatted = processJson(sample).text;
function textEditor(id, label, gutter, mirror, value, placeholder) {
  return `<pre id="${gutter}" class="gutter" aria-hidden="true">${lineNumbers(lineCount(value))}</pre>
    <div class="typing"><pre class="input-mirror" id="${mirror}" aria-hidden="true">${highlight(value)}</pre>
    <textarea id="${id}" aria-label="${label}" placeholder="${placeholder}" spellcheck="false" wrap="off" autocapitalize="off" autocomplete="off">${escapeHtml(value)}</textarea></div>`;
}
function editor() {
  const options = Object.entries(examples).map(([k,v])=>'<option value="' + k + '">' + escapeHtml(v.name) + '</option>').join("");
  return hero('Форматтер JSON','Вставьте JSON для автоформатирования. После ручных правок нажмите «Форматировать».')
  + '<div class="editor-grid"><section class="pane input-pane" id="input-pane" aria-labelledby="input-title"><div class="pane-head"><h2 id="input-title">' + icon("codefile") + 'Исходный JSON</h2><div class="pane-tools"><span class="example-selector"><span>Пример</span>' + icon("chevron") + '<select id="example" aria-label="Загрузить пример"><option value="">Выбрать пример</option>' + options + '</select></span><i class="tool-divider"></i>'
  + iconButton("upload","Открыть JSON-файл","upload") + iconButton("clear","Очистить редактор","trash") + '</div></div><input hidden type="file" id="file" accept=".json,.txt,application/json,text/plain"><div class="input-code" id="input-code">' + textEditor("source","Исходный JSON","in-gutter","mirror",sample,"Вставьте JSON или откройте файл…") + '</div><div class="pane-foot"><span class="metrics" id="in-stats">' + metricsHtml(sample) + '</span><span class="cursor" id="cursor">Стр 1, стлб 1</span></div></section>'
  + '<div class="actionbar" role="group" aria-label="Действия с JSON"><div class="action-group"><button class="btn primary" id="format" type="button">' + icon("format") + '<span>Форматировать</span><kbd id="shortcut">Ctrl ↵</kbd></button><button class="btn" id="minify" type="button">' + icon("compress") + '<span>Сжать</span></button><button class="btn" id="validate" type="button">' + icon("checkCircle") + '<span>Проверить</span></button></div><label class="indent-control"><span>Отступ</span><span class="select-shell"><select id="indent"><option value="2">2 пробела</option><option value="3">3 пробела</option><option value="4">4 пробела</option><option value="tab">Табуляция</option></select>' + icon("chevron") + '</span></label></div>'
  + '<section id="output-pane" class="pane output-pane" aria-labelledby="out-title"><div class="pane-head"><h2 id="out-title">' + icon("brackets") + 'Результат</h2><div class="pane-tools"><div class="switch" role="group" aria-label="Вид результата"><button type="button" id="code-tab" aria-pressed="true">Код</button><button type="button" id="tree-tab" aria-pressed="false">Дерево</button><button type="button" id="jsonl-tab" aria-pressed="false" title="По одному значению JSON на строку">JSONL</button></div><i class="tool-divider"></i>' + iconButton("copy","Скопировать результат","copy") + iconButton("download","Скачать результат","download") + '</div></div>'
  + '<div class="output-body"><div class="result-scroll" id="code-view">' + textEditor("output","JSON результата","out-gutter","out-mirror",formatted,"Введите JSON…") + '</div><div id="tree-view" class="tree-view" role="region" aria-label="Дерево результата" tabindex="0" hidden></div><div class="result-message" id="result-message" aria-live="polite" hidden></div></div>'
  + '<div class="pane-foot"><span class="metrics" id="out-stats">' + metricsHtml(formatted) + '</span><span class="result-state ok" id="result-state" role="status" aria-atomic="true">' + icon("checkCircle") + 'Валидный JSON</span></div></section></div>'
  + quickApi();
}
function docs() {
  return hero("Документация API","Форматирование, сжатие и проверка JSON по HTTP.") + apiGuide();
}
export function page(kind) {
  const isEditor = kind === "editor";
  const title = (isEditor ? "Форматтер JSON" : "Документация API") + " · Bracekit";
  return '<!doctype html><html lang="ru"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="color-scheme" content="light dark"><title>' + title + '</title><meta name="description" content="Форматирование, сжатие и проверка JSON в браузере и через HTTP API."><meta name="theme-color" content="#f8f8f5"><link rel="icon" type="image/svg+xml" href="/favicon.svg"><link rel="stylesheet" href="/assets/style.css"><script src="/assets/theme.js"></script><script type="module" src="/assets/app.mjs"></script></head><body data-page="' + kind + '"><a href="#main" class="skip">К содержимому</a>' + nav(kind) + '<main class="wrap main" id="main">' + (isEditor ? editor() : docs()) + '</main><footer class="wrap footer"><span>' + icon("shield") + (isEditor ? 'Содержимое редактора остаётся в вашем браузере.' : 'Запросы к API обрабатываются в памяти сервера.') + '</span><a href="/openapi.json">' + icon("codefile") + 'OpenAPI 3.1</a></footer><div id="toast" class="toast" role="status" hidden></div></body></html>';
}
