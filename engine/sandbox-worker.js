// Appended to the Pyodide scripts inside the isolated frame. One worker runs
// one agent program, then it is destroyed.
const RUNNER = `
import sys, io, json, traceback
def _run(code, data, limit=16000):
    class Out(io.StringIO):
        def write(self, s):
            if self.tell() + len(s) > limit:
                raise RuntimeError("Output quota")
            return super().write(s)
    out = Out()
    sys.stdout = sys.stderr = out
    sys.stdin = io.StringIO(data)
    error = ""
    try:
        exec(compile(code, "program.py", "exec"), {"__name__": "__main__"})
    except SystemExit as e:
        if e.code not in (None, 0):
            error = "Exit " + str(e.code)[:200]
    except BaseException as e:
        error = traceback.format_exc()[-1000:] or "Runtime error"
    return json.dumps([out.getvalue(), error])
_run
`;
let py, files;
onmessage = async ({ data }) => {
  try {
    if (!py) {
      const start = performance.now(),
        { module, ramMB, stdlib, lock } = data;
      files = { "python_stdlib.zip": stdlib, "pyodide-lock.json": lock };
      // Hard ceiling: the interpreter cannot grow past the world's memory rule.
      const Memory = WebAssembly.Memory;
      WebAssembly.Memory = function (d) {
        return new Memory(
          d.maximum === 65536 ? { ...d, maximum: ramMB * 16 } : d,
        );
      };
      const streaming = WebAssembly.instantiateStreaming;
      WebAssembly.instantiateStreaming = async (_, imports) => {
        WebAssembly.instantiateStreaming = streaming;
        return {
          module,
          instance: await WebAssembly.instantiate(module, imports),
        };
      };
      self.fetch = async (input) => {
        const name = String(input.url || input)
          .split("/")
          .pop();
        if (name === "pyodide.asm.wasm") return new Response();
        if (!Object.hasOwn(files, name))
          throw Error("Asset unavailable " + name);
        return new Response(files[name]);
      };
      py = await loadPyodide({
        indexURL: "https://runtime.invalid/",
        jsglobals: Object.create(null),
        stdout() {},
        stderr() {},
      });
      WebAssembly.Memory = Memory;
      return postMessage({ ready: performance.now() - start });
    }
    const { code, input, libs, wheels } = data;
    Object.assign(files, wheels);
    if (libs.length) await py.loadPackage(libs, { messageCallback() {} });
    const run = py.runPython(RUNNER, { globals: py.toPy({}) });
    files = {};
    postMessage({ running: true });
    const start = performance.now();
    const [text, error] = JSON.parse(run(code, input));
    postMessage({
      text,
      error,
      ms: performance.now() - start,
      wasm: py._module.HEAPU8.buffer.byteLength,
    });
  } catch (e) {
    postMessage({ error: String(e).slice(-1000) });
  }
};
