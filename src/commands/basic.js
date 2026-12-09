import { register, listCommands, resolve } from '../core/registry.js';
import { canRun } from '../core/permissions.js';

const CATEGORIES = {
  general: ['ping', 'menu', 'commands', 'info', 'myrole'],
  grupos: ['kick', 'welcome', 'on', 'off', 'rules', 'setrules', 'delrules'],
  admin: ['addadmin', 'deladmin', 'addowner', 'admins', 'stats'],
};

export function categoryOf(cmd) {
  if (cmd.category) return cmd.category;
  for (const [name, ids] of Object.entries(CATEGORIES)) {
    if (ids.includes(cmd.id)) return name;
  }
  return 'otros';
}

function visibleByCategory(role) {
  const result = new Map();
  for (const cmd of listCommands()) {
    if (!canRun(role, cmd.role)) continue;
    const cat = categoryOf(cmd);
    if (!result.has(cat)) result.set(cat, []);
    result.get(cat).push(cmd);
  }
  return result;
}

register({
  id: 'ping',
  aliases: ['p'],
  cooldown: 3,
  description: 'Comprueba que el bot responde',
  async run({ msg, reply }) {
    const now = Math.floor(Date.now() / 1000);
    const sent = Number(msg.messageTimestamp) || now;
    await reply('Pong! Latencia aprox: ' + Math.max(0, now - sent) + ' s');
  },
});

register({
  id: 'commands',
  aliases: ['comandos', 'cmds'],
  description: 'Lista todos los comandos',
  async run({ prefix, role, reply }) {
    const nl = String.fromCharCode(10);
    const lines = listCommands()
      .filter((c) => canRun(role, c.role))
      .map((c) => prefix + c.id + ' - ' + c.description);
    await reply('Comandos disponibles:' + nl + lines.join(nl));
  },
});

register({
  id: 'menu',
  aliases: ['help', 'ayuda'],
  description: 'Menu por categorias',
  async run({ args, prefix, role, reply }) {
    const nl = String.fromCharCode(10);
    const cats = visibleByCategory(role);
    const wanted = (args[0] || '').toLowerCase();

    if (wanted && cats.has(wanted)) {
      const lines = cats.get(wanted).map((c) => prefix + c.id + ' - ' + c.description);
      return reply('Categoria: ' + wanted + nl + lines.join(nl));
    }

    const lines = [...cats.entries()].map(([name, list]) => '- ' + prefix + 'menu ' + name + ' (' + list.length + ')');
    await reply('AstraBot - Menu' + nl + lines.join(nl) + nl + 'Ejemplo: ' + prefix + 'menu general');
  },
});
