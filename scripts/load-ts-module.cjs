/** 로컬 스크립트·테스트에서 lib/*.ts를 그대로 불러오는 로더 */
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const ts = require("typescript");

const root = path.resolve(__dirname, "..");

function createLoader({ stubs = {}, globals = {}, transform } = {}) {
  const cache = new Map();
  function load(file) {
    if (cache.has(file)) return cache.get(file).exports;
    const mod = { exports: {} };
    cache.set(file, mod);
    let source = fs.readFileSync(file, "utf8");
    if (transform) source = transform(file, source);
    const code = ts.transpileModule(source, {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
    }).outputText;
    const req = (name) => {
      if (Object.hasOwn(stubs, name)) return stubs[name];
      if (name === "server-only") return {};
      if (name.startsWith("@/") || name.startsWith(".")) {
        const target = name.startsWith("@/") ? path.join(root, name.slice(2)) : path.resolve(path.dirname(file), name);
        return load(fs.existsSync(target + ".ts") ? target + ".ts" : path.join(target, "index.ts"));
      }
      return require(name);
    };
    vm.runInNewContext(
      code,
      { module: mod, exports: mod.exports, require: req, process, console, setTimeout, clearTimeout, URL, URLSearchParams, Buffer, fetch, ...globals },
      { filename: file },
    );
    return mod.exports;
  }
  return (relative) => load(path.join(root, relative));
}

module.exports = { createLoader };
