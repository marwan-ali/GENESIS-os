// Every deed and state the viewer can read has Arabic words.
import assert from "node:assert";
import { readFileSync } from "node:fs";
import { DOING, deed } from "../app/src/arabic.js";
const said = [
  "hums, making a pistol",
  "tests a small mind: 73 of 100",
  "stops time",
  "opens a conversation",
  "grabs at the pistol of blue",
  "tears the second pistol away from blue",
  "does not get the pistol from blue",
  "picks up the second pistol",
  "reads chat on the computer",
  "reads disk on the computer",
  "walks to desk",
  "touches wall_north",
  "picks up the empty mug",
  "puts the pistol on the low table",
  "gives the pistol to blue",
  "throws the mug at orange",
  "lies down",
  "goes out",
  "reaches zero",
  "is lying on the mattress",
  "waves",
  "nods",
  "shakes their head",
  "dances",
  "jumps",
  "gives a thumbs up",
  "punches the air",
  "moves",
  "sits on the floor",
  "sits on the mattress",
  "reads help on the computer",
  "pulls the trigger. It only clicks",
  "fires at the wall",
  "fires at nothing",
  "fires at blue",
  "fires at themselves",
  "falls and does not move",
  "opens their eyes again",
  "appears",
  "stops existing",
  "breaks",
  "is whole again",
];
for (const t of said) assert(!/[a-z]/i.test(deed(t)), t + " -> " + deed(t));
assert.equal(deed("writes a.js"), "يكتب البرنامج a.js");
const mind = readFileSync("app/src/mind.js", "utf8");
const tools = [
  ...mind
    .split("export const TOOLS")[1]
    .split("\n];")[0]
    .matchAll(/fn\(\s*"(\w+)"/g),
].map((m) => m[1]);
assert(tools.length > 18);
for (const t of tools) assert(DOING[t], t);
console.log("words PASS");
