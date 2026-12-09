import { register } from '../core/registry.js';
import { numberOf } from '../core/permissions.js';
import { isGroup, getGroup } from '../core/tracker.js';
import { saveSoon } from '../infra/store.js';
import { log } from '../infra/logger.js';

function targetJid(msg, args) {
  const ctx = msg.message?.extendedTextMessage?.contextInfo;
  if (ctx?.mentionedJid?.length > 0) return ctx.mentionedJid[0];
  if (ctx?.participant) return ctx.participant;
  const num = numberOf(args[0] || '');
  return num.length >= 8 && num.length <= 15 ? num + '@s.whatsapp.net' : '';
}

register({
  id: 'kick',
  role: 'admin',
  description: 'Expulsa a alguien (mencion, respuesta o numero)',
  async run({ sock, msg, args, prefix, reply }) {
    if (!isGroup(msg)) return reply('Este comando solo funciona en grupos.');
    const jid = targetJid(msg, args);
    if (!jid) return reply('Uso: ' + prefix + 'kick @persona (o responde a su mensaje)');
    try {
      await sock.groupParticipantsUpdate(msg.key.remoteJid, [jid], 'remove');
      await reply('Usuario expulsado.');
    } catch (err) {
      log.warn({ err }, 'kick fallo');
      await reply('No pude expulsar. El bot debe ser admin del grupo.');
    }
  },
});

register({
  id: 'welcome',
  role: 'admin',
  description: 'Activa o desactiva la bienvenida (on/off)',
  async run({ msg, args, prefix, reply }) {
    if (!isGroup(msg)) return reply('Este comando solo funciona en grupos.');
    const option = (args[0] || '').toLowerCase();
    if (option !== 'on' && option !== 'off') return reply('Uso: ' + prefix + 'welcome on  o  ' + prefix + 'welcome off');
    getGroup(msg).welcome = option === 'on';
    saveSoon();
    await reply('Bienvenida ' + (option === 'on' ? 'activada.' : 'desactivada.'));
  },
});
