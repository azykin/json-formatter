import {checkSize, JsonIssue, MAX_OUTPUT, processJson} from "./json-core.mjs";

function jsonFromLines(text, arrayRoot, mode, indent) {
  checkSize(text, MAX_OUTPUT);
  const records = [];
  let start = 0;
  while (start < text.length) {
    const newline = text.indexOf("\n", start);
    const end = newline === -1 ? text.length : newline;
    try {
      const line = text.slice(start, end);
      records.push(processJson(line, "minify", indent, false, MAX_OUTPUT).text);
    } catch (error) {
      if (!(error instanceof JsonIssue)) throw error;
      throw new JsonIssue(error.code, error.message, text, start + error.offset);
    }
    start = end + 1;
  }
  // Keep singleton arrays and nested array records intact on a round trip.
  const wrap = arrayRoot || records.length !== 1 || records[0].startsWith("[");
  const json = wrap ? "[" + records.join(",") + "]" : records[0];
  return processJson(json, mode, indent, false, MAX_OUTPUT).text;
}

export class ResultDocument {
  constructor(text, mode, indent) {
    this.code = text;
    this.lines = null;
    this.mode = mode;
    this.indent = indent;
    this.arrayRoot = false;
  }

  edit(view, text) {
    if (view === "jsonl") {
      this.lines = text;
      this.code = null;
    } else {
      this.code = text;
      this.lines = null;
    }
  }

  text(view) {
    if (view === "jsonl") {
      if (this.lines === null) {
        this.lines = processJson(this.code, "jsonl", this.indent, false, MAX_OUTPUT).text;
        this.arrayRoot = this.code.trimStart().startsWith("[");
      }
      return this.lines;
    }
    if (this.code === null) this.code = jsonFromLines(this.lines, this.arrayRoot, this.mode, this.indent);
    return this.code;
  }

  tree() {
    return processJson(this.text("code"), "validate", this.indent, true, MAX_OUTPUT);
  }
}
