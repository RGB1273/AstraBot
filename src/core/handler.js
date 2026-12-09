import { resolve, suggest } from './registry.js';
import { enqueue } from './queue.js';
import { log } from '../infra/logger.js';

export function extractText(msg) {
  const m = msg.message;
  if (!m) return '';
  return m.conversation || m.extendedTextMessage?.text || m.imageMessage?.caption || m.videoMessage?.caption || '';
}

export function parseCommand(text, prefix) {
  const clean = text.trim();
  if (!clean.startsWith(prefix)) return null;
  const parts = clean.slice(prefix.length).trim().split(' ').filter(Boolean);
  if (parts.length === 0) return null;
  return { name: parts[0].toLowerCase(), args: parts.slice(1) };
}

export function attachHandler(sock, config) {
  const prefix = config.prefix || '#';

  const reply = (msg, text) =>
    enqueue(msg.key.remoteJid, () => sock.sendMessage(msg.key.remoteJid, { text }, { quoted: msg }));

  sock.ev.on('messages.upsert', async ({ messages, type }) => {
    if (type !== 'notify') return;
    for (const msg of messages) {
      try {
        if (!msg.message || msg.key.remoteJid === 'status@broadcast') continue;
        const parsed = parseCommand(extractText(msg), prefix);
        if (!parsed) continue;

        const cmd = resolve(parsed.name);
        if (!cmd) {
          const guess = suggest(parsed.name);
          if (guess) await reply(msg, 'Comando no encontrado. Quizas quisiste decir: ' + prefix + guess);
          continue;
        }

        log.info({ cmd: cmd.id, from: msg.key.remoteJid }, 'Comando recibido');
        await cmd.run({ sock, msg, args: parsed.args, prefix, reply: (t) => reply(msg, t) });
      } catch (err) {
        log.error({ err }, 'Error ejecutando comando');
      }
    }
  });
}
