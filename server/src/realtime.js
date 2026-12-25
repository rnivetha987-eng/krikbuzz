// Tiny pub/sub so feature modules can push messages to sockets without importing the hub.
const subs = new Set();
export const subscribe = (fn) => subs.add(fn);
export const publish = (matchId, obj) => subs.forEach((fn) => fn(matchId, obj));
