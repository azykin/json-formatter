import {readFile, readdir, writeFile} from "node:fs/promises";
import {deflateRawSync, crc32} from "node:zlib";
import {fileURLToPath} from "node:url";
import {join} from "node:path";

const root = fileURLToPath(new URL("../",import.meta.url));
const filename = "bracekit-server.zip";
async function walk(dir) {
  const paths = [];
  for (const item of await readdir(join(root,dir),{withFileTypes:true})) {
    const path = dir + "/" + item.name;
    if (item.isDirectory()) paths.push(...await walk(path));
    else if (item.isFile() && item.name !== filename) paths.push(path);
  }
  return paths;
}
// A portable release contains only the dependency-free Node service and its assets.
// Use a fixed ZIP date to make archives reproducible on both hosting targets.
export async function buildRelease() {
  const files = [...await walk("public"), ...await walk("server"), "scripts/release.mjs","Dockerfile","compose.yaml",".dockerignore","README.md","test/service.test.mjs"].sort();
  const local = [], central = [];
  let offset = 0, centralSize = 0;
  for (const file of files) {
    const name = Buffer.from("bracekit/" + file);
    const original = await readFile(join(root,file));
    const data = deflateRawSync(original);
    const head = Buffer.alloc(30);
    head.writeUInt32LE(0x04034b50,0);head.writeUInt16LE(20,4);head.writeUInt16LE(8,8);
    head.writeUInt16LE(33,12);head.writeUInt32LE(crc32(original),14);head.writeUInt32LE(data.length,18);
    head.writeUInt32LE(original.length,22);head.writeUInt16LE(name.length,26);
    local.push(head,name,data);
    const entry = Buffer.alloc(46);
    entry.writeUInt32LE(0x02014b50,0);entry.writeUInt16LE(20,4);
    head.copy(entry,6,4,30);entry.writeUInt32LE(offset,42);
    central.push(entry,name);
    centralSize += entry.length + name.length;
    offset += head.length + name.length + data.length;
  }
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50,0);end.writeUInt16LE(files.length,8);end.writeUInt16LE(files.length,10);
  end.writeUInt32LE(centralSize,12);end.writeUInt32LE(offset,16);
  return Buffer.concat([...local,...central,end]);
}
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const archive = await buildRelease();
  await writeFile(join(root,"public",filename),archive);
  console.log(filename + " (" + archive.length + " bytes)");
}
