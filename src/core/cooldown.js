const last = new Map();

export function remaining(userKey, cmd, now = Date.now()) {
  const seconds = cmd.cooldown || 0;
  if (seconds <= 0) return 0;
  const key = userKey + '|' + cmd.id;
  const until = last.get(key) || 0;
  if (now < until) return Math.ceil((until - now) / 1000);
  last.set(key, now + seconds * 1000);
  return 0;
}
