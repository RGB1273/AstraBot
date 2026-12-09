import fs from 'node:fs';

const nl = String.fromCharCode(10);

function load(file) {
  return fs.readFileSync(file, 'utf8');
}

let g = load('src/commands/gestion.js');
const drop = ['addLog', 'const recent', 'recent.length', 'const now = Date.now()'];
g = g.split(nl).filter((line) => !drop.some((d) => line.includes(d))).join(nl);
g = g.replace('cooldown: 600,', 'cooldown: 5,');
g = g.replace('cooldown: 20,', 'cooldown: 5,');
g = g.replace('Agrega a alguien por numero (maximo 3 cada 10 min)', 'Agrega a alguien por numero');
g = g.replace('Menciona a todos (1 vez cada 10 min)', 'Menciona a todos');
fs.writeFileSync('src/commands/gestion.js', g);

let r = load('src/core/registry.js');
const head = 'export function register(cmd) {';
const clamp = '  if (cmd.cooldown > 5) cmd.cooldown = 5;';
if (!r.includes(clamp)) {
  r = r.replace(head, head + nl + clamp);
  fs.writeFileSync('src/core/registry.js', r);
}

console.log('Listo');
