import {
  mkdirSync,
  copyFileSync,
  readFileSync,
  writeFileSync,
  existsSync,
} from "node:fs";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
const dest = "public/runtime/0.29.3/",
  src = "node_modules/pyodide/";
mkdirSync(dest, { recursive: true });
const { packages } = JSON.parse(readFileSync(src + "pyodide-lock.json"));
for (const name of [
  "pyodide.js",
  "pyodide.asm.js",
  "pyodide.asm.wasm",
  "python_stdlib.zip",
  "pyodide-lock.json",
])
  copyFileSync(src + name, dest + name);
for (const k of ["numpy", "mpmath", "sympy"]) {
  const { file_name, sha256 } = packages[k],
    path = dest + file_name;
  const data = existsSync(path)
    ? readFileSync(path)
    : execFileSync(
        "curl",
        [
          "-fsSL",
          "--retry",
          "2",
          "https://cdn.jsdelivr.net/pyodide/v0.29.3/full/" + file_name,
        ],
        { maxBuffer: 30e6 },
      );
  if (createHash("sha256").update(data).digest("hex") !== sha256)
    throw Error("Invalid wheel " + k);
  writeFileSync(path, data);
  console.log(k, data.length);
}
