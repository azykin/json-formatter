export const MAX_INPUT = 1024 * 1024;
export const MAX_OUTPUT = 4 * MAX_INPUT;
export const MAX_DEPTH = 128;
export const utf8Size = (text) => new TextEncoder().encode(text).length;

export class JsonIssue extends Error {
  constructor(code, message, source, offset = 0) {
    super(message);
    this.code = code;
    this.offset = offset;
    const prefix = source.slice(0, offset).split(/\r\n|\r|\n/);
    this.line = prefix.length;
    this.column = prefix[prefix.length - 1].length + 1;
  }
}

export function checkSize(source, limit) {
  if (source.length <= limit && (source.length <= limit / 3 || utf8Size(source) <= limit)) return;
  if (limit === MAX_INPUT) throw new JsonIssue("INPUT_TOO_LARGE", "Документ превышает 1 МиБ.", "");
  throw new JsonIssue("OUTPUT_TOO_LARGE", "Текст результата превышает 4 МиБ.", "");
}

// Walk the original lexemes so numbers, escapes, key order and duplicate keys survive.
export function processJson(source, mode = "format", indent = "2", withTree = false, inputLimit = MAX_INPUT) {
  checkSize(source, inputLimit);
  if (!["format", "minify", "validate", "jsonl"].includes(mode)) throw new TypeError("Unknown operation");
  if (mode === "format" && !["2", "3", "4", "tab"].includes(indent)) {
    throw new JsonIssue("INVALID_INDENT", "Допустимый отступ: 2, 3, 4 пробела или tab.", "");
  }
  const pretty = mode === "format";
  const emitting = mode !== "validate";
  const unit = indent === "tab" ? "\t" : " ".repeat(pretty ? Number(indent) : 0);
  const number = /-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?/y;
  const string = /"(?:[^"\\\u0000-\u001f]|\\(?:["\\/bfnrt]|u[0-9a-fA-F]{4}))*"/y;
  const chunks = [];
  let length = 0;
  let index = 0;
  let nodes = 0;
  // Limit the optional visual tree independently of processing the full document.
  const treeLimit = 5000;
  let treeTruncated = false;
  function fail(message, code = "INVALID_JSON", position = index) {
    throw new JsonIssue(code, message, source, position);
  }
  function put(text) {
    if (!emitting) return;
    length += text.length;
    if (length > MAX_OUTPUT) fail("Результат форматирования превышает 4 МиБ.", "OUTPUT_TOO_LARGE");
    chunks.push(text);
  }
  function whitespace() {
    while (index < source.length && (source[index] === " " || source[index] === "\n" || source[index] === "\t" || source[index] === "\r")) index++;
  }
  function newline(depth) {
    if (pretty) put("\n" + unit.repeat(depth));
  }
  function readString() {
    string.lastIndex = index;
    const match = string.exec(source);
    if (!match) {
      // Scan only on the error path to locate the first bad escape or control character.
      let cursor = index + 1;
      while (cursor < source.length) {
        if (source.charCodeAt(cursor) < 32) fail("Управляющий символ внутри строки.", "INVALID_JSON", cursor);
        if (source[cursor] === "\\") {
          cursor++;
          if (cursor >= source.length || !'"\\/bfnrtu'.includes(source[cursor])) fail("Недопустимая escape-последовательность.", "INVALID_JSON", cursor);
          if (source[cursor] === "u") {
            for (let digit = 1; digit <= 4; digit++) {
              if (cursor + digit >= source.length || !/[0-9a-fA-F]/.test(source[cursor + digit])) {
                fail("После \\u нужны четыре шестнадцатеричные цифры.", "INVALID_JSON", cursor + digit);
              }
            }
            cursor += 4;
          }
        }
        cursor++;
      }
      fail("Не найдена закрывающая кавычка.", "INVALID_JSON", source.length);
    }
    index = string.lastIndex;
    return match[0];
  }
  function value(depth) {
    whitespace();
    const start = index;
    const first = source[index];
    const record = withTree && ++nodes <= treeLimit;
    if (withTree && !record) treeTruncated = true;
    if (first === "{" || first === "[") {
      if (depth >= MAX_DEPTH) fail("Максимальная вложенность — 128 уровней.", "DEPTH_LIMIT");
      const object = first === "{";
      const topLevelRecords = mode === "jsonl" && depth === 0 && !object;
      const end = object ? "}" : "]";
      const node = record ? {kind: object ? "object" : "array", children: [], count: 0} : null;
      if (!topLevelRecords) put(first);
      index++;
      whitespace();
      if (source[index] !== end) {
        let count = 0;
        for (;;) {
          newline(depth + 1);
          let key = null;
          if (object) {
            if (source[index] !== '"') fail("Ожидается имя свойства в двойных кавычках.");
            key = readString();
            put(key);
            whitespace();
            if (source[index] !== ":") fail("После имени свойства ожидается двоеточие.");
            index++;
            put(pretty ? ": " : ":");
          }
          const child = value(depth + 1);
          if (node && child) node.children.push({key, value:child, index:count});
          count++;
          whitespace();
          if (source[index] === end) break;
          if (source[index] !== ",") fail("Ожидается запятая или «" + end + "».");
          put(topLevelRecords ? "\n" : ",");
          index++;
          whitespace();
        }
        if (node) node.count = count;
        newline(depth);
      }
      if (!topLevelRecords) put(end);
      index++;
      return node;
    }
    let kind;
    if (first === '"') {
      readString();
      kind = "string";
    } else if (first === "-" || (first >= "0" && first <= "9")) {
      number.lastIndex = index;
      if (!number.test(source)) fail("Некорректная запись числа.");
      index = number.lastIndex;
      kind = "number";
    } else {
      const word = ["true", "false", "null"].find((item) => source.startsWith(item, index));
      if (!word) fail(index >= source.length ? "Ожидается значение JSON, достигнут конец ввода." : "Ожидается значение JSON.");
      kind = word === "null" ? "null" : "boolean";
      index += word.length;
    }
    const token = source.slice(start, index);
    put(token);
    return record ? {kind, token} : null;
  }
  const tree = value(0);
  whitespace();
  if (index !== source.length) fail("Лишний символ после значения JSON.");
  const text = chunks.join("");
  if (length > MAX_OUTPUT / 4 && utf8Size(text) > MAX_OUTPUT) {
    fail("Результат форматирования превышает 4 МиБ.", "OUTPUT_TOO_LARGE");
  }
  return {text, tree, treeTruncated};
}

export const examples = {
  orbital: {name: "Орбитальная станция", source: '{\n  "mission":"Aurora", "id":1042,\n  "active":true,\n  "orbit":{"type":"LEO","altitude_km":408},\n  "modules":["core","lab","relay"]\n}'},
  catalog: {name: "Каталог книг", source: '{"books":[{"title":"Solaris","year":1961},{"title":"Dune","year":1965}],"total":2}'},
  telemetry: {name: "События API", source: '[{"event":"request","status":200,"latency_ms":18},{"event":"request","status":204,"latency_ms":7}]'}
};
