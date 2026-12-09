const WINDOW_MS = 10000;
const MAX_IN_WINDOW = 5;
const BLOCK_MS = 30000;

const hits = new Map();

export function check(key, now = Date.now()) {
  const entry = hits.get(key) || { times: [], blockedUntil: 0, warned: false };
  hits.set(key, entry);

  if (now < entry.blockedUntil) {
    if (entry.warned) return 'drop';
    entry.warned = true;
    return 'warn';
  }

  entry.times = entry.times.filter((t) => now - t < WINDOW_MS);
  entry.times.push(now);

  if (entry.times.length > MAX_IN_WINDOW) {
    entry.blockedUntil = now + BLOCK_MS;
    entry.warned = true;
    return 'warn';
  }

  entry.warned = false;
  return 'ok';
}
