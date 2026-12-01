export const exampleOrigin = "https://my-awesome.domain.com";
export const sampleBody = '{"id":42,"active":true}';

export function apiPath(operation, indent = "2") {
  const path = "/api/v1/" + operation;
  return operation === "format" ? path + "?indent=" + encodeURIComponent(indent) : path;
}

function shellQuote(value) {
  return "'" + value.replaceAll("'", "'\\''") + "'";
}

function curlPost(url, data, options = {}) {
  const flags = options.showHeaders ? "-sS -i" : "-sS --fail-with-body";
  const args = [
    "curl " + flags + " " + shellQuote(url),
    "  -H 'Content-Type: application/json'",
    "  --data-binary " + shellQuote(data)
  ];
  if (options.output) args.push("  --output " + shellQuote(options.output));
  return args.join(" \\\n");
}

export function recipeCommand(name, origin = exampleOrigin) {
  switch (name) {
    case "format":
      return curlPost(origin + apiPath("format", "4"), sampleBody);
    case "file":
      return curlPost(origin + apiPath("minify"), "@input.json", {output:"compact.json"});
    case "stdin":
      return "printf '%s' " + shellQuote(sampleBody) + " | \\\n  " + curlPost(origin + apiPath("validate"), "@-").replaceAll("\n  ", "\n    ");
    case "invalid":
      return curlPost(origin + apiPath("validate"), '{"x":]', {showHeaders:true});
    default:
      throw new Error("Unknown request example: " + name);
  }
}

export function clientCommand(client, origin, operation, indent, body) {
  const url = origin + apiPath(operation, indent);
  if (client === "powershell") {
    return [
      "$request = @{",
      "  Uri = '" + url.replaceAll("'", "''") + "'",
      "  Method = 'Post'",
      "  ContentType = 'application/json; charset=utf-8'",
      "  InFile = '.\\input.json'",
      "}",
      "(Invoke-WebRequest -UseBasicParsing @request).Content"
    ].join("\n");
  }
  if (client === "javascript") {
    return [
      "const response = await fetch(" + JSON.stringify(url) + ", {",
      '  method: "POST",',
      '  headers: { "Content-Type": "application/json" },',
      "  body: " + JSON.stringify(body),
      "});",
      "console.log(response.status, await response.text());"
    ].join("\n");
  }
  // curl treats a leading @ as a local filename; send literal input through stdin.
  if (body.startsWith("@")) {
    return "printf '%s' " + shellQuote(body) + " | \\\n  " + curlPost(url, "@-").replaceAll("\n  ", "\n    ");
  }
  return curlPost(url, body);
}
