import { create, check } from "./world.js";
export function experiment(input, paired = false, previous = []) {
  const a = create(input);
  if (paired) {
    a.arm = "A";
    a.peer = create(input);
    a.peer.arm = "B";
    a.trial = a.peer.trial = previous.length;
    a.previous = previous;
  }
  return a;
}
export const worlds = (root) => (root.peer ? [root, root.peer] : [root]);
export function metrics(root) {
  return worlds(root).map((w) => ({
    arm: w.arm || "A",
    hour: w.t,
    living: w.agents.filter((a) => a.hp).length,
    balance: w.agents.reduce((s, a) => s + a.balance, 0),
    messages: w.messages.length,
    trades: w.events.filter((e) => e.type === "trade").length,
    mined: w.events.filter((e) => e.type === "mine").length,
    automated: w.items.filter((i) => i.auto).length,
    decisions: w.events.filter(
      (e) => e.trace && ["action", "rejected"].includes(e.type),
    ).length,
  }));
}
export function repeat(root) {
  check(root.peer, "No paired trial");
  return experiment(root.r, true, [...root.previous, metrics(root)]);
}
// Matched scheduling across arms, independent of action count or social events.
export function heartbeat(w, a) {
  const count = (a.pulses = (a.pulses || 0) + 1);
  const jitter =
    (Number(a.id.slice(3)) * 7 + count * 5 + (w.trial || 0) * 11) %
    (w.r.jitter + 1);
  a.pulse = w.t + w.r.interval + jitter;
}
export function eligible(w, a) {
  return a.hp && a.next <= w.t && (a.wake <= w.t || a.pulse <= w.t);
}
export function throttled(w, id, ledger, now = Date.now()) {
  return (
    ledger.filter(
      (b) =>
        b.by === id && (b.arm || "A") === (w.arm || "A") && b.at > now - 60000,
    ).length >= w.r.burst
  );
}
