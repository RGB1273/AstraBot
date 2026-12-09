import { register } from '../core/registry.js';
import { db, saveSoon } from '../infra/store.js';
import { numberOf, senderOf } from '../core/permissions.js';
import { isGroup, getGroup } from '../core/tracker.js';

function formatUptime(seconds) {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = Math.floor(seconds % 60);
  return h + 'h ' + m + 'm ' + s + 's';
}

register({
  id: 'stats',
  role: 'admin',
  description: 'Estadisticas del bot',
  async run({ reply }) {
    const nl = String.fromCharCode(10);
    await reply(
      'Estadisticas' + nl +
      'Tiempo activo: ' + formatUptime(process.uptime()) + nl +
      'Usuarios: ' + Object.keys(db.users).length + nl +
      'Grupos: ' + Object.keys(db.groups).length + nl +
      'Comandos ejecutados: ' + db.stats.commands
    );
  },
});

register({
  id: 'info',
  aliases: ['perfil'],
  description: 'Tu perfil de uso',
  async run({ msg, role, reply }) {
    const nl = String.fromCharCode(10);
    const num = numberOf(senderOf(msg));
    const user = db.users[num];
    const since = user ? new Date(user.firstSeen).toLocaleDateString('es-CO') : 'hoy';
    await reply('Perfil' + nl + 'Numero: ' + num + nl + 'Rol: ' + role + nl + 'Comandos usados: ' + (user ? user.commands : 0) + nl + 'Desde: ' + since);
  },
});

register({
  id: 'off',
  role: 'admin',
  description: 'Apaga el bot en este grupo',
  async run({ msg, reply }) {
    if (!isGroup(msg)) return reply('Este comando solo funciona en grupos.');
    getGroup(msg).enabled = false;
    saveSoon();
    await reply('Bot apagado en este grupo. Usa #on para encenderlo.');
  },
});

register({
  id: 'on',
  role: 'admin',
  description: 'Enciende el bot en este grupo',
  async run({ msg, reply }) {
    if (!isGroup(msg)) return reply('Este comando solo funciona en grupos.');
    getGroup(msg).enabled = true;
    saveSoon();
    await reply('Bot encendido en este grupo.');
  },
});
