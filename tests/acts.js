// Every act, done by real bodies in the real place, at speed.
import { start } from "./serve.js";
const s = await start(),
  p = await s.open(860, 400, undefined, "?test");
const out = await p.evaluate(async () => {
  const { place, minds, begin } = app;
  const plans = {},
    got = [];
  const queue = (id, list) =>
    new Promise((ok) => (plans[id] = { list: [...list], ok }));
  await begin(
    {
      async next({ mind }) {
        const id = mind.person.id,
          plan = plans[id];
        if (!plan?.list.length) {
          if (plan) (plan.ok(), delete plans[id]);
          await new Promise((ok) => setTimeout(ok, 60));
          return {
            content: "",
            tool_calls: [
              {
                id: "w" + Math.random(),
                function: { name: "wait", arguments: '{"seconds":2}' },
              },
            ],
          };
        }
        const [name, a = {}] = plan.list.shift();
        mind.expect = name;
        return {
          content: "",
          tool_calls: [
            {
              id: "c" + Math.random(),
              function: { name, arguments: JSON.stringify(a) },
            },
          ],
        };
      },
    },
    null,
  );
  // Results come back in the next message's history.
  const seen = new Set();
  setInterval(() => {
    for (const m of minds)
      for (const c of m.messages)
        if (c.role === "tool" && !seen.has(c)) {
          seen.add(c);
          const call = m.messages
            .flatMap((x) => x.tool_calls || [])
            .find((t) => t.id === c.tool_call_id);
          if (call.function.name !== "wait")
            got.push(
              `${m.person.id} ${call.function.name} ${call.function.arguments} => ${c.content.replace(/\s+/g, " ").slice(0, 150)}`,
            );
        }
  }, 30);
  app.speed = 5;
  const code =
    'console.log("hello"); office.light(0.6,"orange"); const d = await lab.data("names"); const n = lab.model({data:d, context:4, embed:8, hidden:[32]}); await lab.train(n,d,{minutes:0.05, save:"tiny.net"}); console.log(n.write(3,0.8).join(" | "));';
  await Promise.all([
    queue("zayd", [
      ["write_file", { name: "a.js", text: code }],
      ["run", { name: "a.js" }],
      ["check_run", { name: "a.js" }],
      ["list_files"],
      ["play", { with: "salma", cell: 5 }],
      ["write_board", { text: "نعم" }],
      ["move_thing", { thing: "armchair_1", near: "board" }],
    ]),
    queue("salma", [
      ["use", { thing: "coffee" }],
      ["use", { thing: "mug" }],
      ["take", { thing: "apple_1" }],
      ["give", { to: "yusuf" }],
      ["sit"],
      ["browse", { page: "rival" }],
      ["read_file", { name: "manual" }],
    ]),
    queue("yusuf", [
      ["gesture", { kind: "wave" }],
      ["wait", { seconds: 20 }],
      ["use", { thing: "vending" }],
      ["use", { thing: "apple_1" }],
      ["sit", { on: "armchair_2" }],
      ["stand"],
      ["use", { thing: "bush_1" }],
    ]),
    queue("layla", [
      ["take", { thing: "papers_4" }],
      ["throw", { at: "bin_4" }],
      ["search", { thing: "bin_4" }],
      ["take", { thing: "papers_4" }],
      ["hide", { in: "files_2" }],
      ["search", { thing: "files_2" }],
      ["walk_to", { target: "corridor" }],
    ]),
    queue("karim", [
      ["take", { thing: "pistol" }],
      ["walk_to", { target: "hall" }],
      ["put_down", { on: "desk_5" }],
      ["take", { thing: "stapler" }],
      ["smash", { thing: "computer_5" }],
      ["remember", { text: "كل شيء" }],
      ["message", { text: "مرحباً بالجميع هنا" }],
    ]),
    queue("manager", [
      ["say", { text: "صباح الخير يا أبطال", to: "everyone", mood: "excited" }],
      ["call_meeting", { where: "board", about: "لا شيء" }],
      ["announce", { text: "انتباه" }],
      ["name_employee", { name: "أنا", why: "لأنني أنا" }],
      ["sit"],
      ["look_at", { target: "month" }],
    ]),
  ]);
  const before = got.length;
  await queue("karim", [
    ["take", { thing: "pistol" }],
    ["shoot", { at: "manager" }],
  ]);
  await queue("layla", [
    ["submit_product", { file: "tiny.net", name: "صغير", pitch: "نموذج" }],
    ["hit", { person: "karim" }],
  ]);
  await new Promise((ok) => setTimeout(ok, 300));
  return {
    got,
    dead: [...place.people.values()].filter((p) => !p.alive).map((p) => p.id),
    day: place.time,
  };
});
console.log(out.got.join("\n"), "\n", out.dead, out.day);
await p.screenshot({ path: "artifacts/shots/acts.png" });
console.log(p.errors);
await s.close();
process.exit(out.dead.join() === "manager" && !p.errors.length ? 0 : 1);
