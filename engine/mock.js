// Deterministic fixtures only. No external calls.
import { problem } from "./production.js";
const words =
  "red blue soft white cold bright dark pale thin sweet still green grey gold dry deep warm clear pink wild".split(
    " ",
  );
export function mock(w, a) {
  const n = w.seq;
  if (a.problem)
    return { op: "join", station: "math", answer: problem(a.problem)[1] };
  const items = w.items.filter((x) => x.owner === a.id && !x.used);
  const math = items.find((x) => x.kind === "math"),
    haiku = items.find((x) => x.kind === "haiku");
  if (math && haiku)
    return { op: "join", station: "mine", math: math.id, haiku: haiku.id };
  if (math)
    return {
      op: "join",
      station: "haiku",
      text:
        words[n % 20] +
        " clouds cross the hill\n" +
        words[Math.floor(n / 20) % 20] +
        " rain falls on the stone path\n" +
        words[Math.floor(n / 400) % 20] +
        " birds fly at dusk",
    };
  return { op: "inspect", station: "math" };
}
