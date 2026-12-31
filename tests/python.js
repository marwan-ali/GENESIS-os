// Real Chromium: isolation, limits and repeated runs of agent programs.
import assert from "node:assert/strict";
import { build } from "vite";
import { site } from "./serve.js";
const s = await site();
try {
  // Bundle the host alone so it can be driven without the interface.
  const out = await build({
    configFile: false,
    publicDir: false,
    logLevel: "error",
    build: {
      write: false,
      lib: { entry: "app/src/python.js", formats: ["iife"], name: "Host" },
    },
  });
  const page = await s.browser.newPage();
  await page.route("**/blank.html", (r) =>
    r.fulfill({ contentType: "text/html", body: "<body></body>" }),
  );
  await page.goto(s.url + "blank.html");
  await page.addScriptTag({ content: out[0].output[0].code });
  await page.evaluate(() => (window.py = new Host.Python()));
  const run = (code, input = {}, rules = {}) =>
    page.evaluate(
      ([c, i, r]) => py.run({ ramMB: 256, timeoutSeconds: 20, ...r }, c, i),
      [code, input, rules],
    );
  const ok = async (code, expected, ...rest) => {
    const r = await run(code, ...rest);
    assert.equal(r.error, "", code);
    assert.equal(r.text.trim(), expected);
    return r;
  };
  let t = Date.now();
  await ok("print(1)", "1");
  console.log("first run", Date.now() - t, "ms");
  await ok(
    "import sys, json\nd = json.load(sys.stdin)\nprint(d['data'], d['question'])",
    "hi None",
    { data: "hi", question: null },
  );
  await ok("import numpy as np\nprint(np.arange(4).sum())", "6");
  await ok(
    "from sympy import factor, Symbol\nx=Symbol('x')\nprint(factor(x**2-144))",
    "(x - 12)*(x + 12)",
  );

  // Nothing survives from one program to the next.
  await ok(
    "import builtins, os\nbuiltins.leak = 1\nopen('/tmp/x','w').write('1')\nprint(2)",
    "2",
  );
  await ok(
    "import builtins, os\nprint(hasattr(builtins,'leak'), os.path.exists('/tmp/x'))",
    "False False",
  );

  // Even through raw JavaScript, a program reaches neither network nor storage.
  const probe = `
import pyodide_js
run_js = lambda c: pyodide_js.constructor.constructor('return ' + c)()
print(run_js("""(() => {
  const t = (f) => { try { f(); return "OPEN"; } catch (e) { return "blocked"; } };
  return JSON.stringify({
    origin: self.origin,
    xhr: t(() => { const x = new XMLHttpRequest(); x.open("GET", "URL", false); x.send(); }),
    scripts: t(() => importScripts("URL")),
    idb: t(() => indexedDB.open("x")),
    parent: typeof parent, document: typeof document, local: typeof localStorage,
  });
})()"""))`.replaceAll("URL", s.url + "index.html");
  const raw = await run(probe);
  assert.equal(raw.error, "");
  const seen = JSON.parse(raw.text);
  assert.deepEqual(seen, {
    origin: "null",
    xhr: "blocked",
    scripts: "blocked",
    idb: "blocked",
    parent: "undefined",
    document: "undefined",
    local: "undefined",
  });
  // fetch, WebSocket and nested workers answer asynchronously: ask the server what arrived.
  const leaks = () => s.hits.filter((u) => u.includes("leak")).length;
  await page.evaluate((u) => fetch(u).catch(() => {}), s.url + "leak");
  assert.equal(leaks(), 1); // The detector itself works.
  const escape = await run(`
import pyodide_js
run_js = lambda c: pyodide_js.constructor.constructor('return ' + c)()
import time
run_js("""(() => {
  const u = "${s.url}leak";
  try { WorkerGlobalScope.prototype.fetch.call(self, u, {mode: "no-cors"}).catch(() => {}); } catch {}
  try { new WebSocket(u.replace("http", "ws")); } catch {}
  try { new Worker(URL.createObjectURL(new Blob(["fetch('" + u + "',{mode:'no-cors'})"]))); } catch {}
})()""")
time.sleep(1)`);
  assert.equal(escape.error, "");
  await page.waitForTimeout(300);
  assert.equal(leaks(), 1);
  console.log("isolation", seen);

  const loop = await run("while True: pass", {}, { timeoutSeconds: 1 });
  assert.equal(loop.error, "Timeout");
  const memory = await run("x = bytearray(400*1024*1024)");
  assert.match(memory.error, /MemoryError/);
  const flood = await run("while True: print('x'*1000)");
  assert.match(flood.error, /Output quota/);
  assert.match((await run("1/0")).error, /ZeroDivisionError/);
  await ok("import sys\nprint(5)\nsys.exit()", "5");

  // Repeated use: stable time and no growing number of workers.
  const times = [];
  for (let i = 0; i < 12; i++) {
    t = Date.now();
    await ok("print(" + i + ")", String(i));
    times.push(Date.now() - t);
  }
  assert.ok(page.workers().length <= 1, "workers " + page.workers().length);
  console.log("repeated runs ms", times.join(" "));
  // A job that finds its worker already warm.
  await page.waitForTimeout(2500);
  t = Date.now();
  await ok("print(1)", "1");
  console.log("warm run", Date.now() - t, "ms");

  const cut = run("while True: pass");
  await page.waitForTimeout(400);
  await page.evaluate(() => py.dispose());
  assert.equal((await cut).error, "Interrupted");
  assert.equal(await page.locator("iframe").count(), 0);
  await ok("print(7)", "7");
  console.log("python PASS");
} finally {
  await s.close();
}
