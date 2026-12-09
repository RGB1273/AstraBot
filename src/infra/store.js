import fs from 'node:fs';
import path from 'node:path';

const file = path.join(process.cwd(), 'data', 'db.json');
const defaults = { owners: [], admins: [], users: {}, groups: {}, stats: { commands: 0, since: Date.now() } };

function load() {
  try {
    return { ...defaults, ...JSON.parse(fs.readFileSync(file, 'utf8')) };
  } catch {
    return { ...defaults };
  }
}

function backup() {
  try {
    if (fs.existsSync(file)) fs.copyFileSync(file, file + '.bak');
  } catch {}
}

backup();

export const db = load();

export function save() {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = file + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(db, null, 2));
  fs.renameSync(tmp, file);
}

let timer = null;

export function saveSoon(ms = 3000) {
  if (timer) return;
  timer = setTimeout(() => {
    timer = null;
    save();
  }, ms);
  timer.unref?.();
}

process.on('exit', () => {
  try {
    save();
  } catch {}
});
