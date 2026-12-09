import { register, listCommands } from '../core/registry.js';

register({
  id: 'ping',
  aliases: ['p'],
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
  async run({ prefix, reply }) {
    const lines = listCommands().map((c) => prefix + c.id + ' - ' + c.description);
    await reply('Comandos disponibles:' + String.fromCharCode(10) + lines.join(String.fromCharCode(10)));
  },
});

register({
  id: 'menu',
  aliases: ['help', 'ayuda'],
  description: 'Muestra el menu principal',
  async run({ prefix, reply }) {
    const nl = String.fromCharCode(10);
    const lines = listCommands().map((c) => '- ' + prefix + c.id);
    await reply('AstraBot - Menu' + nl + lines.join(nl) + nl + 'Usa ' + prefix + 'commands para ver descripciones.');
  },
});
