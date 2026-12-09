const commands = new Map();
const lookup = new Map();

export function register(cmd) {
  if (cmd.cooldown > 5) cmd.cooldown = 5;
  commands.set(cmd.id, cmd);
  lookup.set(cmd.id, cmd);
  for (const alias of cmd.aliases || []) lookup.set(alias, cmd);
}

export function resolve(name) {
  return lookup.get(name) || null;
}

export function listCommands() {
  return [...commands.values()];
}

function distance(a, b) {
  const rows = a.length + 1;
  const cols = b.length + 1;
  const d = Array.from({ length: rows }, (_, i) => [i, ...Array(cols - 1).fill(0)]);
  for (let j = 0; j < cols; j++) d[0][j] = j;
  for (let i = 1; i < rows; i++) {
    for (let j = 1; j < cols; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + cost);
    }
  }
  return d[rows - 1][cols - 1];
}

export function suggest(name) {
  let best = null;
  let bestScore = 3;
  for (const key of lookup.keys()) {
    const score = distance(name, key);
    if (score < bestScore) {
      bestScore = score;
      best = key;
    }
  }
  return best;
}
