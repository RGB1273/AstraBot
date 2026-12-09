import { register } from '../core/registry.js';
import { isGroup, getGroup } from '../core/tracker.js';
import { extractText } from '../core/handler.js';
import { saveSoon } from '../infra/store.js';

const MAX_LENGTH = 1500;

function bodyAfterCommand(msg, prefix) {
  const raw = extractText(msg).trim().slice(prefix.length);
  for (let i = 0; i < raw.length; i++) {
    const code = raw.charCodeAt(i);
    if (code === 32 || code === 10 || code === 13 || code === 9) return raw.slice(i).trim();
  }
  return '';
}

register({
  id: 'rules',
  aliases: ['reglas'],
  description: 'Muestra las reglas del grupo',
  async run({ msg, prefix, reply }) {
    if (!isGroup(msg)) return reply('Este comando solo funciona en grupos.');
    const rules = getGroup(msg).rules;
    if (!rules) return reply('Este grupo aun no tiene reglas. Un admin puede crearlas con ' + prefix + 'setrules');
    await reply('Reglas del grupo' + String.fromCharCode(10) + String.fromCharCode(10) + rules);
  },
});

register({
  id: 'setrules',
  aliases: ['setreglas'],
  role: 'admin',
  description: 'Crea o cambia las reglas del grupo',
  async run({ msg, prefix, reply }) {
    if (!isGroup(msg)) return reply('Este comando solo funciona en grupos.');
    const text = bodyAfterCommand(msg, prefix);
    if (!text) return reply('Uso: ' + prefix + 'setrules y debajo escribe las reglas (puedes usar varias lineas).');
    if (text.length > MAX_LENGTH) return reply('Las reglas son muy largas. Maximo ' + MAX_LENGTH + ' caracteres.');
    getGroup(msg).rules = text;
    saveSoon();
    await reply('Reglas actualizadas. Usa ' + prefix + 'rules para verlas.');
  },
});

register({
  id: 'delrules',
  aliases: ['delreglas'],
  role: 'admin',
  description: 'Borra las reglas del grupo',
  async run({ msg, reply }) {
    if (!isGroup(msg)) return reply('Este comando solo funciona en grupos.');
    const group = getGroup(msg);
    if (!group.rules) return reply('Este grupo no tiene reglas guardadas.');
    delete group.rules;
    saveSoon();
    await reply('Reglas borradas.');
  },
});
