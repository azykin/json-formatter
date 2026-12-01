import {icon, escapeHtml} from "../public/assets/presentation.mjs";
import {clientCommand, localOrigin, recipeCommand, sampleBody} from "../public/assets/api-examples.mjs";

function copyButton(id, label) {
  return `<button type="button" class="icon-btn" data-copy-id="${id}" aria-label="${label}" title="${label}">${icon("copy")}</button>`;
}

function recipeSnippet(name) {
  const id = "curl-" + name;
  return `<div class="snippet-head"><span>cURL · Bash</span>${copyButton(id, "Скопировать команду cURL")}</div>
    <pre class="snippet" id="${id}" data-recipe="${name}">${escapeHtml(recipeCommand(name))}</pre>`;
}

export function quickApi() {
  return `<section class="api-strip" aria-labelledby="quick-api-title">
    <div class="api-strip-head"><div class="api-strip-title"><span class="terminal-icon">${icon("terminal")}</span>
      <div><h2 id="quick-api-title">HTTP API</h2><p>Отправляйте JSON строкой, из файла или через stdin.</p></div></div>
      <a class="text-link" href="/docs#examples">Все примеры API ${icon("book")}</a></div>
    <details class="quick-example" open><summary><span>Пример cURL</span><code>POST /api/v1/format</code>${icon("chevron")}</summary>
      ${recipeSnippet("format")}</details></section>`;
}

const recipes = [
  ["format", "format", "Отформатировать строку", "JSON передаётся прямо в команде. Параметр <code>indent=4</code> задаёт четыре пробела.",
    "HTTP 200 · тело ответа", '{\n    "id": 42,\n    "active": true\n}'],
  ["file", "minify", "Сжать файл", "Сохраните пример JSON в <code>input.json</code> в текущей папке. cURL прочитает файл и запишет ответ в <code>compact.json</code>.",
    "compact.json для того же документа", sampleBody],
  ["stdin", "validate", "Проверить JSON из stdin", "Аргумент <code>@-</code> читает стандартный ввод. Вместо <code>printf</code> можно подставить команду, которая выводит JSON. С <code>--fail-with-body</code> ошибка HTTP даст ненулевой код выхода и сохранит описание в ответе.",
    "HTTP 200 · тело ответа", '{"valid":true}']
];

function curlRecipes() {
  return recipes.map(([id, operation, title, description, resultTitle, result], i) => `
    <details class="recipe"${i === 0 ? " open" : ""}><summary>
      <span>${title}</span> <code>/api/v1/${operation}</code>${icon("chevron")}
    </summary><div class="recipe-body"><p>${description}</p>${recipeSnippet(id)}
      <div class="example-answer"><span>${resultTitle}</span><pre>${escapeHtml(result)}</pre></div>
    </div></details>`).join("");
}

function playground() {
  return `<div class="try-panel">
    <div class="try-controls"><label>Операция <select id="try-method">
      <option value="format">Форматирование</option><option value="minify">Сжатие</option><option value="validate">Проверка</option>
    </select></label><label id="try-indent-label">Отступ <select id="try-indent">
      <option value="2">2 пробела</option><option value="3">3 пробела</option><option value="4">4 пробела</option><option value="tab">Табуляция</option>
    </select></label></div>
    <label class="try-label" for="try-input">Тело запроса</label>
    <textarea id="try-input" spellcheck="false">${escapeHtml(sampleBody)}</textarea>
    <div class="snippet-head live-code-head"><div class="client-tabs" role="group" aria-label="Клиент для примера">
      <button type="button" data-client="curl" aria-pressed="true">cURL</button>
      <button type="button" data-client="powershell" aria-pressed="false">PowerShell</button>
      <button type="button" data-client="javascript" aria-pressed="false">JavaScript</button>
    </div>${copyButton("curl","Скопировать пример вызова")}</div>
    <pre id="curl" class="snippet">${escapeHtml(clientCommand("curl",localOrigin,"format","2",sampleBody))}</pre>
    <p class="client-hint" id="client-hint">Команда для Bash, zsh или WSL.</p>
    <button class="btn primary" type="button" id="run-try">${icon("terminal")}Отправить из браузера</button>
    <div class="try-response" id="try-response" aria-live="polite" hidden><div id="http-status"></div><pre id="http-body"></pre></div>
  </div>`;
}

export function apiGuide() {
  return `<div class="doc-layout"><aside class="doc-nav"><h2>На странице</h2>
    <a href="#requests">Методы API</a><a href="#examples">Примеры cURL</a><a href="#try">Пробный запрос</a>
    <a href="#errors">Ошибки и ограничения</a><a href="#service">Служебные адреса</a><a href="#hosting">Запуск на сервере</a>
    <a class="spec" href="/openapi.json">${icon("codefile")}OpenAPI 3.1</a></aside>
    <div class="doc-body"><section id="requests"><h2>Методы API</h2>
      <p>Передайте исходный JSON в теле <code>POST</code> в UTF-8. Укажите <code>Content-Type: application/json</code>. Сервис также принимает типы вида <code>application/*+json</code>. Подойдут объект, массив и отдельное значение, включая <code>null</code>.</p>
      <div class="methods">
        <div class="method"><span class="http-badge">POST</span><div><code>/api/v1/format</code><p>Возвращает сам документ с отступами. Параметр <code>indent</code> принимает <code>2</code> (по умолчанию), <code>3</code>, <code>4</code> или <code>tab</code>.</p></div></div>
        <div class="method"><span class="http-badge">POST</span><div><code>/api/v1/minify</code><p>Убирает пробелы и переносы между элементами. Оба преобразования сохраняют порядок полей, большие числа и содержимое строк.</p></div></div>
        <div class="method"><span class="http-badge">POST</span><div><code>/api/v1/validate</code><p>Проверяет синтаксис. Корректный документ даёт <code>200</code> и <code>{"valid":true}</code>. При ошибке синтаксиса приходит <code>400</code> с её координатами.</p></div></div>
      </div></section>
    <section id="examples"><h2>Примеры cURL</h2>
      <p>Готовые команды для Linux, macOS и WSL. В каждой указан адрес этой установки. Выберите способ передачи данных.</p>
      <noscript><p>Для запуска примеров замените <code>http://127.0.0.1:8080</code> на адрес своего сервера.</p></noscript>
      <div class="recipes">${curlRecipes()}</div></section>
    <section id="try"><h2>Пробный запрос</h2><p>Выберите метод и измените тело запроса. Ниже можно скопировать код для своего клиента или отправить содержимое поля на сервер прямо отсюда.</p>
      ${playground()}</section>
    <section id="errors"><h2>Ошибки и ограничения</h2>
      <p>Максимальный размер запроса — 1 МиБ, результата — 4 МиБ, глубина — 128 уровней. Тело запроса передавайте в UTF-8 без HTTP-сжатия.</p>
      <div class="error-list"><div><code>400</code><span>Ошибка синтаксиса, кодировки или значения <code>indent</code></span></div>
        <div><code>405</code><span>Метод маршрута указан в заголовке <code>Allow</code></span></div>
        <div><code>413</code><span>Превышен размер входа, результата или глубина JSON</span></div>
        <div><code>415</code><span>Неподдерживаемый тип или кодирование тела</span></div></div>
      <details class="recipe error-recipe"><summary><span>Пример ответа при ошибке</span><code>HTTP 400</code>${icon("chevron")}</summary>
        <div class="recipe-body"><p>У документа <code>{"x":]</code> после двоеточия отсутствует значение. Опция <code>-i</code> выведет HTTP-заголовки вместе с телом ответа.</p>
        ${recipeSnippet("invalid")}<div class="example-answer"><span>Тело ответа</span><pre>{
  "valid": false,
  "error": {
    "code": "INVALID_JSON",
    "message": "Ожидается значение JSON.",
    "line": 1,
    "column": 6,
    "offset": 5
  }
}</pre></div></div></details>
      <p><code>line</code> и <code>column</code> начинаются с 1. <code>offset</code> отсчитывается с 0 в кодовых единицах UTF-16.</p>
    </section>
    <section id="service"><h2>Служебные адреса</h2>
      <dl class="service-routes"><dt><a href="/healthz"><code>GET /healthz</code></a></dt><dd>Проверка доступности. Возвращает <code>{"status":"ok","service":"bracekit"}</code>.</dd>
        <dt><a href="/api/v1"><code>GET /api/v1</code></a></dt><dd>Методы, ссылки на документацию и действующие лимиты.</dd>
        <dt><a href="/openapi.json"><code>GET /openapi.json</code></a></dt><dd>Контракт OpenAPI 3.1 для импорта в API-клиент.</dd></dl></section>
    <section id="hosting"><h2>Запуск на сервере</h2><p>Архив содержит тот же редактор и HTTP API, Dockerfile, Compose и инструкцию по настройке порта.</p>
      <a class="btn" href="/bracekit-server.zip" download>${icon("download")}Скачать для сервера</a></section></div></div>`;
}
