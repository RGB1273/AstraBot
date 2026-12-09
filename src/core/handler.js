import { resolve, suggestMany, popular, formatSuggestions } from './registry.js';
import { enqueue } from './queue.js';
import { roleOf, senderOf, canRun, numberOf } from './permissions.js';
import { check } from './safecore.js';
import { remaining } from './cooldown.js';
import { isGroupAdmin } from './groupadmin.js';
import { attachGroupCache } from './groupcache.js';
import { getGroup, trackCommand } from './tracker.js';
import { db } from '../infra/store.js';
import { hasLink, isBanned, handleLink } from './moderation.js';
import { log } from '../infra/logger.js';
import '../commands/admin.js';
import '../commands/stats.js';
import '../commands/group.js';
import '../commands/rules.js';
import '../commands/gestion.js';
import '../commands/moderation.js';
import '../commands/search.js';
import '../commands/pets.js';
import '../commands/economy.js';
import '../commands/casino.js';
import '../commands/pay.js';
import { attachWelcome } from './welcome.js';

const nlChar = String.fromCharCode(10);

export function extractText(msg) {
  const m = msg.message;
  if (!m) return '';
  return m.conversation || m.extendedTextMessage?.text || m.imageMessage?.caption || m.videoMessage?.caption || '';
}

export function parseCommand(text, prefix) {
  const clean = text.trim();
  if (!clean.startsWith(prefix)) return null;
  const parts = clean.slice(prefix.length).trim().split(nlChar).join(' ').split(' ').filter(Boolean);
  if (parts.length === 0) return null;
  return { name: parts[0].toLowerCase(), args: parts.slice(1) };
}

export function attachHandler(sock, config) {
  const prefix = config.prefix || '#';
  attachGroupCache(sock);
  attachWelcome(sock);

  const reply = (msg, text) =>
    enqueue(msg.key.remoteJid, () => sock.sendMessage(msg.key.remoteJid, { text }, { quoted: msg }));

  sock.ev.on('messages.upsert', async ({ messages, type }) => {
    if (type !== 'notify') return;
    for (const msg of messages) {
      try {
        if (!msg.message || msg.key.remoteJid === 'status@broadcast') continue;
        const text = extractText(msg);
        const group = getGroup(msg);

        let role = roleOf(msg);
        const needsAdminCheck = Boolean(group) && role === 'user';
        if (needsAdminCheck && (await isGroupAdmin(sock, msg))) role = 'admin';

        if (role !== 'owner' && (isBanned(numberOf(senderOf(msg))) || db.maintenance)) continue;

        if (group && group.enabled && group.antilink && role === 'user' && !msg.key.fromMe && hasLink(text)) {
          if (await handleLink(sock, msg, group)) continue;
        }

        const parsed = parseCommand(text, prefix);
        if (!parsed && text.trim() === prefix && (!group || group.enabled)) {
          if (role === 'owner' || check(senderOf(msg)) === 'ok') {
            const starters = popular(['menu', 'commands', 'search', 'ping'], (c) => canRun(role, c.role));
            await reply(msg, formatSuggestions(prefix, starters, true));
          }
          continue;
        }
        if (!parsed) continue;

        if (group && !group.enabled && parsed.name !== 'on') continue;

        if (role !== 'owner') {
          const verdict = check(senderOf(msg));
          if (verdict === 'drop') continue;
          if (verdict === 'warn') {
            await reply(msg, 'Vas muy rapido. Espera 30 segundos antes de usar mas comandos.');
            continue;
          }
        }

        const cmd = resolve(parsed.name);
        if (!cmd) {
          const guess = suggestMany(parsed.name, (c) => canRun(role, c.role), 3);
          if (guess.length > 0) await reply(msg, formatSuggestions(prefix, guess));
          continue;
        }

        if (!canRun(role, cmd.role)) {
          await reply(msg, 'No tienes permiso para usar ' + prefix + cmd.id);
          continue;
        }

        if (role !== 'owner') {
          const wait = remaining(senderOf(msg), cmd);
          if (wait > 0) {
            await reply(msg, 'Espera ' + wait + ' s para volver a usar ' + prefix + cmd.id);
            continue;
          }
        }

        trackCommand(msg);
        log.info({ cmd: cmd.id, role, from: msg.key.remoteJid }, 'Comando recibido');
        await cmd.run({ sock, msg, args: parsed.args, prefix, role, reply: (t) => reply(msg, t) });
      } catch (err) {
        log.error({ err }, 'Error ejecutando comando');
      }
    }
  });
}
