import {utf8Size} from "./json-core.mjs";

export function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
}

const paths = {
  brackets:'<path d="m8 6-5 6 5 6m8-12 5 6-5 6"/>',
  book:'<path d="M3 5.5c2.8-1 5.7-.7 9 1.1 3.3-1.8 6.2-2.1 9-1.1v13c-3-1-5.8-.6-9 1.1-3.2-1.7-6-2.1-9-1.1zM12 7v12"/>',
  layers:'<path d="m12 3 9 5-9 5-9-5zM3 12l9 5 9-5M3 16l9 5 9-5"/>',
  file:'<path d="M14 3H6a1 1 0 0 0-1 1v16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V8zM14 3v6h5M8.5 13h7M8.5 16.5h5"/>',
  upload:'<path d="M12 15V3m-4 4 4-4 4 4M4 14v5a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-5"/>',
  download:'<path d="M12 3v12m-4-4 4 4 4-4M4 15v4a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-4"/>',
  copy:'<rect x="8" y="8" width="12" height="13" rx="2"/><path d="M15.5 8V5a2 2 0 0 0-2-2h-9a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2H8"/>',
  trash:'<path d="M4 6.5h16M9 6.5v-2h6v2M6.5 6.5l.8 13h9.4l.8-13M10 10v6m4-6v6"/>',
  tree:'<rect x="3" y="3" width="5" height="5" rx="1"/><rect x="15" y="10" width="5" height="5" rx="1"/><rect x="15" y="17" width="5" height="5" rx="1"/><path d="M5.5 8v10a1.5 1.5 0 0 0 1.5 1.5h8M5.5 12.5H15"/>',
  check:'<path d="m5 12.5 4 4L19 6.5"/>',
  checkCircle:'<circle cx="12" cy="12" r="8.5"/><path d="m8 12 2.5 2.5L16 9"/>',
  alert:'<path d="M12 8v5m0 3h.01"/><path d="m10.5 4-8 14a1.5 1.5 0 0 0 1.3 2.3h16.4a1.5 1.5 0 0 0 1.3-2.3l-8-14a1.75 1.75 0 0 0-3 0Z"/>',
  format:'<path d="M9 5h11M9 10h7M9 15h11M9 20h7M3.3 5.5 6 8l-2.7 2.5"/>',
  compress:'<path d="M3 9h6V3m0 6L3.5 3.5M21 15h-6v6m0-6 5.5 5.5"/>',
  chevron:'<path d="m6 9 6 6 6-6"/>',
  indent:'<path d="M4 5h16M10 10h10M10 15h10M4 20h16m-12-9 2 2.5L4 16"/>',
  terminal:'<path d="m4 6 6 6-6 6m8 0h8"/>',
  moon:'<path d="M20.5 14.2A8.8 8.8 0 0 1 9.8 3.5a8.8 8.8 0 1 0 10.7 10.7Z"/>',
  sun:'<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M4.9 4.9l1.5 1.5m11.2 11.2 1.5 1.5m0-14.2-1.5 1.5M6.4 17.6l-1.5 1.5"/>',
  shield:'<path d="m12 3 7 3v5c0 4.5-2.5 7.5-7 10-4.5-2.5-7-5.5-7-10V6z"/><path d="m8.8 12 2 2 4.5-4.5"/>',
  external:'<path d="M7 17 17 7M7 7h10v10"/>',
  codefile:'<path d="M13.5 3H5v18h14V8.5zM13 3v6h6m-9 2-2 2 2 2m4-4 2 2-2 2"/>',
  cursor:'<path d="M11 4v16m-3-16h6m-6 16h6"/>',
  expand:'<path d="M8 3H3v5m13-5h5v5M3 16v5h5m8 0h5v-5"/>',
  erase:'<path d="m14 3 7 7-9 10H7l-4-4zM7 12l7 7m-2 1h9"/>',
  end:'<path d="M5 5v8a3 3 0 0 0 3 3h11m-4-4 4 4-4 4"/>'
};
export function icon(name, cls = "") {
  return '<svg class="icon ' + cls + '" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (paths[name] || "") + '</svg>';
}
export function lineCount(text) { return text ? text.split(/\r\n|\r|\n/).length : 0; }
export function bytesLabel(n) {
  return n < 1024 ? n + " Б" : n < 1048576 ? (n / 1024).toLocaleString("ru-RU",{maximumFractionDigits:1}) + " КиБ" : (n / 1048576).toLocaleString("ru-RU",{maximumFractionDigits:1}) + " МиБ";
}
function quantity(n, one, few, many) {
  const end = n % 10, tens = n % 100;
  const noun = end === 1 && tens !== 11 ? one : end >= 2 && end <= 4 && (tens < 12 || tens > 14) ? few : many;
  return n + " " + noun;
}
export function characterCount(text) {
  let count = 0;
  for (let i = 0; i < text.length; i++) {
    if (text.codePointAt(i) > 0xffff) i++;
    count++;
  }
  return count;
}
export function metricsHtml(text, lines = lineCount(text)) {
  return "<span>" + quantity(lines, "строка", "строки", "строк") + "</span><i></i><span>" +
    quantity(characterCount(text), "символ", "символа", "символов") + "</span><i></i><span>" + bytesLabel(utf8Size(text)) + "</span>";
}
// Large documents use the native textarea without a syntax-highlight overlay.
export const HIGHLIGHT_LIMIT = 48_000;
export function highlight(text) {
  if (text.length > HIGHLIGHT_LIMIT) return escapeHtml(text);
  const tokens = /"(?:\\.|[^"\\\n\r])*"(?=\s*:)|"(?:\\.|[^"\\\n\r])*"|\b(?:true|false|null)\b|-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?/g;
  let html = "", last = 0;
  for (const match of text.matchAll(tokens)) {
    const raw = match[0], end = match.index + raw.length;
    const type = raw[0] === '"' ? (/^\s*:/.test(text.slice(end, end + 64)) ? "key" : "string") : /^[-\d]/.test(raw) ? "number" : "literal";
    html += escapeHtml(text.slice(last,match.index)) + '<span class="tok-' + type + '">' + escapeHtml(raw) + '</span>';
    last = end;
  }
  return html + escapeHtml(text.slice(last));
}
export function lineNumbers(count) {
  return Array.from({length:Math.min(count, 400)}, (_, k) => String(k + 1)).join("\n");
}
