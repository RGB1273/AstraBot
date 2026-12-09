import { register } from '../core/registry.js';
import { db, save } from '../infra/store.js';
import { numberOf, roleOf } from '../core/permissions.js';

function targetNumber(msg, args) {
  const mentioned = msg.message?.extendedTextMessage?.contextInfo?.mentionedJid;
  if (mentioned && mentioned.length > 0) return numberOf(mentioned[0]);
  const num = numberOf(args[0] || '');
  return num.length >= 8 && num.length <= 15 ? num : '';
}

function addTo(list, num) {
  if (list.includes(num)) return false;
  list.push(num);
  save();
  return true;
}

function removeFrom(list, num) {
  const i = list.indexOf(num);
  if (i === -1) return false;
  list.splice(i, 1);
  save();
  return true;
}

register({
  id: 'myrole',
  aliases: ['mirol'],
  description: 'Muestra tu rol',
  async run({ msg, reply }) {
    await reply('Tu rol: ' + roleOf(msg));
  },
});

register({
  id: 'addadmin',
  role: 'owner',
  description: 'Agrega un admin (numero o mencion)',
  async run({ msg, args, prefix, reply }) {
    const num = targetNumber(msg, args);
    if (!num) return reply('Uso: ' + prefix + 'addadmin 573001234567');
    await reply(addTo(db.admins, num) ? 'Admin agregado: ' + num : 'Ya era admin: ' + num);
  },
});

register({
  id: 'deladmin',
  role: 'owner',
  description: 'Quita un admin',
  async run({ msg, args, prefix, reply }) {
    const num = targetNumber(msg, args);
    if (!num) return reply('Uso: ' + prefix + 'deladmin 573001234567');
    await reply(removeFrom(db.admins, num) ? 'Admin eliminado: ' + num : 'Ese numero no es admin: ' + num);
  },
});

register({
  id: 'addowner',
  role: 'owner',
  description: 'Agrega un dueno',
  async run({ msg, args, prefix, reply }) {
    const num = targetNumber(msg, args);
    if (!num) return reply('Uso: ' + prefix + 'addowner 573001234567');
    await reply(addTo(db.owners, num) ? 'Dueno agregado: ' + num : 'Ya era dueno: ' + num);
  },
});

register({
  id: 'admins',
  role: 'admin',
  description: 'Lista duenos y admins',
  async run({ reply }) {
    const nl = String.fromCharCode(10);
    const owners = db.owners.length ? db.owners.join(', ') : 'solo la cuenta del bot';
    const admins = db.admins.length ? db.admins.join(', ') : 'ninguno';
    await reply('Duenos: ' + owners + nl + 'Admins: ' + admins);
  },
});
