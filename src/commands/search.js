import { register, listCommands, suggestMany } from '../core/registry.js';
import { canRun } from '../core/permissions.js';
import { categoryOf } from './basic.js';

const NL = String.fromCharCode(10);

function norm(text) {
  return String(text || '')
    .toLowerCase()
    .normalize('NFD')
    .split('')
    .filter((ch) => {
      const code = ch.charCodeAt(0);
      return code < 768 || code > 879;
    })
    .join('');
}

register({
  id: 'search',
  aliases: ['buscar', 'find'],
  category: 'general',
  cooldown: 2,
  description: 'Busca comandos por palabra (ej: search grupo)',
  async run({ args, prefix, role, reply }) {
    const words = args.map(norm).filter(Boolean);
    if (words.length === 0) return reply('Uso: ' + prefix + 'search palabra' + NL + 'Ejemplo: ' + prefix + 'search expulsar');

    const visible = listCommands().filter((c) => canRun(role, c.role));
    const found = visible.filter((c) => {
      const hay = norm([c.id, ...(c.aliases || []), c.description, categoryOf(c)].join(' '));
      return words.every((w) => hay.includes(w));
    });

    if (found.length === 0) {
      const near = suggestMany(words[0], (c) => canRun(role, c.role), 3);
      const lines = near.map((c) => prefix + c.id + ' - ' + c.description);
      return reply('No encontre comandos con "' + args.join(' ') + '". Quizas te sirva:' + NL + lines.join(NL));
    }

    const shown = found.slice(0, 10);
    const lines = shown.map((c) => prefix + c.id + ' - ' + c.description);
    const extra = found.length > shown.length ? NL + '... y ' + (found.length - shown.length) + ' mas. Afina tu busqueda.' : '';
    await reply('Resultados (' + found.length + '):' + NL + lines.join(NL) + extra);
  },
});
