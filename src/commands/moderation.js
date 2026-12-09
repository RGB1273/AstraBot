import { register } from '../core/registry.js';
import { numberOf } from '../core/permissions.js';
import { isGroup, getGroup } from '../core/tracker.js';
import { extractText } from '../core/handler.js';
import { warnUser, say } from '../core/moderation.js';
import { db, saveSoon } from '../infra/store.js';

const NL = String.fromCharCode(10);

function define(def) {
  register({ category: 'grupos', role: 'admin', ...def });
}

async function guard(msg, reply) {
  if (isGroup(msg)) return true;
  await reply('Este comando solo funciona en grupos.');
  return false;
}

function targetJid(msg, args) {
  const ctx = msg.message?.extendedTextMessage?.contextInfo;
  if (ctx?.mentionedJid?.length > 0) return ctx.mentionedJid[0];
  if (ctx?.participant) return ctx.participant;
  const num = numberOf(args[0] || '');
  return num.length >= 8 && num.length <= 15 ? num + '@s.whatsapp.net' : '';
}

function bodyAfterCommand(msg, prefix) {
  const raw = extractText(msg).trim().slice(prefix.length);
  for (let i = 0; i < raw.length; i++) {
    const code = raw.charCodeAt(i);
    if (code === 32 || code === 10 || code === 13 || code === 9) return raw.slice(i).trim();
  }
  return '';
}

function toggle(id, field, label, description) {
  define({
    id,
    description,
    async run({ msg, args, prefix, reply }) {
      if (!(await guard(msg, reply))) return;
      const option = (args[0] || '').toLowerCase();
      if (option !== 'on' && option !== 'off') return reply('Uso: ' + prefix + id + ' on  o  ' + prefix + id + ' off');
      getGroup(msg)[field] = option === 'on';
      saveSoon();
      await reply(label + (option === 'on' ? ' activado.' : ' desactivado.'));
    },
  });
}

function setText(id, field, example, description) {
  define({
    id,
    description,
    async run({ msg, prefix, reply }) {
      if (!(await guard(msg, reply))) return;
      const text = bodyAfterCommand(msg, prefix);
      if (!text) return reply('Uso: ' + prefix + id + ' ' + example);
      if (text.length > 500) return reply('El texto es muy largo (maximo 500 caracteres).');
      getGroup(msg)[field] = text;
      saveSoon();
      await reply('Texto guardado.');
    },
  });
}

toggle('antilink', 'antilink', 'Antienlaces', 'Borra enlaces de miembros y los avisa (on/off)');
toggle('goodbye', 'goodbye', 'Despedida', 'Activa o desactiva la despedida (on/off)');
setText('setwelcome', 'welcomeText', 'Hola {user}, bienvenido a {group}!', 'Texto de bienvenida ({user} y {group})');
setText('setgoodbye', 'goodbyeText', 'Adios {user}', 'Texto de despedida ({user} y {group})');

define({
  id: 'warn',
  aliases: ['avisar'],
  description: 'Da un aviso a alguien (mencion o respuesta)',
  async run({ sock, msg, args, prefix, reply }) {
    if (!(await guard(msg, reply))) return;
    const jid = targetJid(msg, args);
    if (!jid) return reply('Uso: ' + prefix + 'warn @persona (o responde a su mensaje)');
    getGroup(msg);
    const result = await warnUser(sock, msg.key.remoteJid, jid);
    const tail = result.kicked ? 'Fue expulsado por llegar al limite.' : 'Aviso ' + result.count + '/' + result.limit + '.';
    await say(sock, msg.key.remoteJid, '@' + numberOf(jid) + ' ' + tail, [jid]);
  },
});

define({
  id: 'unwarn',
  description: 'Quita un aviso (o todos con all)',
  async run({ msg, args, prefix, reply }) {
    if (!(await guard(msg, reply))) return;
    const jid = targetJid(msg, args);
    if (!jid) return reply('Uso: ' + prefix + 'unwarn @persona');
    const group = getGroup(msg);
    group.warns = group.warns || {};
    const num = numberOf(jid);
    const all = args.some((a) => a.toLowerCase() === 'all');
    const now = all ? 0 : Math.max(0, (group.warns[num] || 0) - 1);
    if (now === 0) delete group.warns[num];
    else group.warns[num] = now;
    saveSoon();
    await reply('Avisos de ' + num + ': ' + now);
  },
});

define({
  id: 'warns',
  role: 'user',
  description: 'Muestra los avisos del grupo',
  async run({ msg, reply }) {
    if (!(await guard(msg, reply))) return;
    const group = getGroup(msg);
    const entries = Object.entries(group.warns || {});
    const limit = group.warnLimit || 3;
    if (entries.length === 0) return reply('Nadie tiene avisos. Limite: ' + limit);
    await reply('Avisos (limite ' + limit + '):' + NL + entries.map(([n, c]) => n + ': ' + c).join(NL));
  },
});

define({
  id: 'warnlimit',
  description: 'Cuantos avisos antes de expulsar (1 a 10)',
  async run({ msg, args, prefix, reply }) {
    if (!(await guard(msg, reply))) return;
    const n = Number(args[0]);
    if (!Number.isInteger(n) || n < 1 || n > 10) return reply('Uso: ' + prefix + 'warnlimit 3 (entre 1 y 10)');
    getGroup(msg).warnLimit = n;
    saveSoon();
    await reply('Limite de avisos: ' + n);
  },
});

function ownerCmd(def) {
  register({ category: 'admin', role: 'owner', ...def });
}

function plainTarget(msg, args) {
  const jid = targetJid(msg, args);
  return jid ? numberOf(jid) : '';
}

ownerCmd({
  id: 'ban',
  description: 'El bot ignora a alguien en todos lados',
  async run({ msg, args, prefix, reply }) {
    const num = plainTarget(msg, args);
    if (!num) return reply('Uso: ' + prefix + 'ban numero (o menciona / responde)');
    if (db.banned.includes(num)) return reply('Ya estaba baneado: ' + num);
    db.banned.push(num);
    saveSoon();
    await reply('Baneado: ' + num);
  },
});

ownerCmd({
  id: 'unban',
  description: 'Quita un baneo',
  async run({ msg, args, prefix, reply }) {
    const num = plainTarget(msg, args);
    if (!num) return reply('Uso: ' + prefix + 'unban numero');
    const i = db.banned.indexOf(num);
    if (i === -1) return reply('Ese numero no estaba baneado: ' + num);
    db.banned.splice(i, 1);
    saveSoon();
    await reply('Desbaneado: ' + num);
  },
});

ownerCmd({
  id: 'banlist',
  description: 'Lista de baneados',
  async run({ reply }) {
    await reply(db.banned.length ? 'Baneados:' + NL + db.banned.join(NL) : 'No hay baneados.');
  },
});

ownerCmd({
  id: 'maintenance',
  aliases: ['mantenimiento'],
  description: 'Modo mantenimiento: solo responde al dueno (on/off)',
  async run({ args, prefix, reply }) {
    const option = (args[0] || '').toLowerCase();
    if (option !== 'on' && option !== 'off') return reply('Uso: ' + prefix + 'maintenance on  o  ' + prefix + 'maintenance off');
    db.maintenance = option === 'on';
    saveSoon();
    await reply('Modo mantenimiento ' + (option === 'on' ? 'activado.' : 'desactivado.'));
  },
});
