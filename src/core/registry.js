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

function score(name, key) {
  let s = distance(name, key);
  if (key.startsWith(name)) s = Math.min(s, 0.5);
  if (key.length >= 3 && name.startsWith(key)) s = Math.min(s, 0.5);
  if (name.length >= 2 && key.includes(name)) s = Math.min(s, 1);
  if (key.length >= 3 && name.includes(key)) s = Math.min(s, 1);
  return s;
}

export function suggestMany(name, allow = () => true, limit = 3) {
  const best = new Map();
  for (const [key, cmd] of lookup.entries()) {
    if (!allow(cmd)) continue;
    const s = score(name, key);
    if (!best.has(cmd.id) || s < best.get(cmd.id).s) best.set(cmd.id, { cmd, s });
  }
  return [...best.values()]
    .sort((a, b) => a.s - b.s || a.cmd.id.localeCompare(b.cmd.id))
    .slice(0, limit)
    .map((x) => x.cmd);
}

export function suggest(name) {
  const list = suggestMany(name, () => true, 1);
  return list.length ? list[0].id : null;
}

export function popular(ids, allow = () => true) {
  return ids.map((id) => lookup.get(id)).filter((cmd) => cmd && allow(cmd));
}

export function formatSuggestions(prefix, list, bare = false) {
  const nl = String.fromCharCode(10);
  const lines = list.map((c) => prefix + c.id + ' - ' + c.description);
  const head = bare
    ? 'Escribe un comando despues de ' + prefix + '. Algunos para empezar:'
    : 'Ese comando no existe. Quizas quisiste decir:';
  return head + nl + lines.join(nl) + nl + nl + 'Busca cualquier comando con ' + prefix + 'search palabra';
}
