import { register } from '../core/registry.js';
import { numberOf } from '../core/permissions.js';
import { isGroup } from '../core/tracker.js';
import { extractText } from '../core/handler.js';
import { log } from '../infra/logger.js';

const NL = String.fromCharCode(10);
const pending = new Map();

function define(def) {
  register({ category: 'grupos', role: 'admin', ...def });
}

async function guard(msg, reply) {
  if (isGroup(msg)) return true;
  await reply('Este comando solo funciona en grupos.');
  return false;
}

async function attempt(reply, okText, action) {
  try {
    await action();
    await reply(okText);
  } catch (err) {
    log.warn({ err }, 'accion de grupo fallo');
    await reply('No se pudo. El bot debe ser admin del grupo.');
  }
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

function jidOfRequest(r) {
  return typeof r === 'string' ? r : r.jid || r.id || r.phone_number || '';
}

function pickRequests(list, args) {
  if (args.length === 0) return [];
  const first = (args[0] || '').toLowerCase();
  if (first === 'all' || first === 'todos') return list;
  const picked = [];
  for (const arg of args) {
    for (const part of arg.split(',')) {
      const n = Number(part);
      if (Number.isInteger(n) && n >= 1 && n <= list.length && !picked.includes(list[n - 1])) picked.push(list[n - 1]);
    }
  }
  return picked;
}

define({
  id: 'close',
  aliases: ['cerrar'],
  description: 'Cierra el grupo (solo admins escriben)',
  async run({ sock, msg, reply }) {
    if (!(await guard(msg, reply))) return;
    await attempt(reply, 'Grupo cerrado. Solo los admins pueden escribir.', () => sock.groupSettingUpdate(msg.key.remoteJid, 'announcement'));
  },
});

define({
  id: 'open',
  aliases: ['abrir'],
  description: 'Abre el grupo (todos escriben)',
  async run({ sock, msg, reply }) {
    if (!(await guard(msg, reply))) return;
    await attempt(reply, 'Grupo abierto. Todos pueden escribir.', () => sock.groupSettingUpdate(msg.key.remoteJid, 'not_announcement'));
  },
});

define({
  id: 'lockinfo',
  description: 'Solo admins editan los datos del grupo',
  async run({ sock, msg, reply }) {
    if (!(await guard(msg, reply))) return;
    await attempt(reply, 'Ahora solo los admins pueden editar los datos del grupo.', () => sock.groupSettingUpdate(msg.key.remoteJid, 'locked'));
  },
});

define({
  id: 'unlockinfo',
  description: 'Todos pueden editar los datos del grupo',
  async run({ sock, msg, reply }) {
    if (!(await guard(msg, reply))) return;
    await attempt(reply, 'Ahora todos pueden editar los datos del grupo.', () => sock.groupSettingUpdate(msg.key.remoteJid, 'unlocked'));
  },
});

define({
  id: 'requests',
  aliases: ['solicitudes'],
  description: 'Lista las solicitudes pendientes de ingreso',
  async run({ sock, msg, prefix, reply }) {
    if (!(await guard(msg, reply))) return;
    try {
      const list = (await sock.groupRequestParticipantsList(msg.key.remoteJid)) || [];
      const jids = list.map(jidOfRequest).filter(Boolean);
      pending.set(msg.key.remoteJid, jids);
      if (jids.length === 0) return reply('No hay solicitudes pendientes.');
      const lines = jids.map((j, i) => i + 1 + '. ' + numberOf(j));
      await reply('Solicitudes pendientes (' + jids.length + '):' + NL + lines.join(NL) + NL + NL + 'Usa ' + prefix + 'accept 1 2 3, ' + prefix + 'accept all, ' + prefix + 'reject 1 o ' + prefix + 'reject all');
    } catch (err) {
      log.warn({ err }, 'requests fallo');
      await reply('No pude leer las solicitudes. El bot debe ser admin del grupo.');
    }
  },
});

for (const [id, aliases, action, doneText] of [
  ['accept', ['aceptar'], 'approve', 'aceptadas'],
  ['reject', ['rechazar'], 'reject', 'rechazadas'],
]) {
  define({
    id,
    aliases,
    description: 'Solicitudes de ingreso: ' + id + ' 1 2 3 o ' + id + ' all',
    async run({ sock, msg, args, prefix, reply }) {
      if (!(await guard(msg, reply))) return;
      const jid = msg.key.remoteJid;
      try {
        let list = pending.get(jid);
        if (!list) {
          const fresh = (await sock.groupRequestParticipantsList(jid)) || [];
          list = fresh.map(jidOfRequest).filter(Boolean);
          pending.set(jid, list);
        }
        if (list.length === 0) return reply('No hay solicitudes pendientes.');
        const picked = pickRequests(list, args);
        if (picked.length === 0) return reply('Uso: ' + prefix + id + ' 1 2 3  o  ' + prefix + id + ' all (primero mira ' + prefix + 'requests)');
        await sock.groupRequestParticipantsUpdate(jid, picked, action);
        pending.delete(jid);
        await reply('Solicitudes ' + doneText + ': ' + picked.length);
      } catch (err) {
        log.warn({ err }, id + ' fallo');
        await reply('No se pudo. El bot debe ser admin del grupo.');
      }
    },
  });
}

define({
  id: 'approval',
  aliases: ['aprobacion'],
  description: 'Activa o desactiva la aprobacion de ingresos (on/off)',
  async run({ sock, msg, args, prefix, reply }) {
    if (!(await guard(msg, reply))) return;
    const option = (args[0] || '').toLowerCase();
    if (option !== 'on' && option !== 'off') return reply('Uso: ' + prefix + 'approval on  o  ' + prefix + 'approval off');
    await attempt(reply, 'Aprobacion de ingresos ' + (option === 'on' ? 'activada.' : 'desactivada.'), () => sock.groupJoinApprovalMode(msg.key.remoteJid, option));
  },
});

define({
  id: 'addmode',
  description: 'Quien puede agregar miembros (admin/all)',
  async run({ sock, msg, args, prefix, reply }) {
    if (!(await guard(msg, reply))) return;
    const option = (args[0] || '').toLowerCase();
    if (option !== 'admin' && option !== 'all') return reply('Uso: ' + prefix + 'addmode admin  o  ' + prefix + 'addmode all');
    const mode = option === 'admin' ? 'admin_add' : 'all_member_add';
    await attempt(reply, option === 'admin' ? 'Ahora solo admins agregan miembros.' : 'Ahora todos pueden agregar miembros.', () => sock.groupMemberAddMode(msg.key.remoteJid, mode));
  },
});

define({
  id: 'promote',
  aliases: ['daradmin'],
  description: 'Hace admin a alguien (mencion o respuesta)',
  async run({ sock, msg, args, prefix, reply }) {
    if (!(await guard(msg, reply))) return;
    const jid = targetJid(msg, args);
    if (!jid) return reply('Uso: ' + prefix + 'promote @persona (o responde a su mensaje)');
    await attempt(reply, 'Ahora es admin del grupo.', () => sock.groupParticipantsUpdate(msg.key.remoteJid, [jid], 'promote'));
  },
});

define({
  id: 'demote',
  aliases: ['quitaradmin'],
  description: 'Quita admin a alguien (mencion o respuesta)',
  async run({ sock, msg, args, prefix, reply }) {
    if (!(await guard(msg, reply))) return;
    const jid = targetJid(msg, args);
    if (!jid) return reply('Uso: ' + prefix + 'demote @persona (o responde a su mensaje)');
    await attempt(reply, 'Ya no es admin del grupo.', () => sock.groupParticipantsUpdate(msg.key.remoteJid, [jid], 'demote'));
  },
});

define({
  id: 'add',
  aliases: ['agregar'],
  cooldown: 5,
  description: 'Agrega a alguien por numero',
  async run({ sock, msg, args, prefix, reply }) {
    if (!(await guard(msg, reply))) return;
    const numbers = args.map(numberOf).filter((n) => n.length >= 8 && n.length <= 15);
    if (numbers.length === 0) return reply('Uso: ' + prefix + 'add 573001234567');
    const jid = msg.key.remoteJid;
    try {
      const result = await sock.groupParticipantsUpdate(jid, numbers.map((n) => n + '@s.whatsapp.net'), 'add');
      const lines = (result || []).map((r) => numberOf(r.jid) + ': ' + (String(r.status) === '200' ? 'agregado' : 'estado ' + r.status));
      await reply(lines.length ? 'Resultado:' + NL + lines.join(NL) : 'Solicitud enviada.');
    } catch (err) {
      log.warn({ err }, 'add fallo');
      await reply('No se pudo agregar. El bot debe ser admin del grupo.');
    }
  },
});

define({
  id: 'link',
  aliases: ['enlace'],
  cooldown: 5,
  description: 'Muestra el enlace de invitacion',
  async run({ sock, msg, reply }) {
    if (!(await guard(msg, reply))) return;
    try {
      const code = await sock.groupInviteCode(msg.key.remoteJid);
      await reply('https://chat.whatsapp.com/' + code);
    } catch (err) {
      log.warn({ err }, 'link fallo');
      await reply('No pude obtener el enlace. El bot debe ser admin del grupo.');
    }
  },
});

define({
  id: 'revoke',
  aliases: ['resetlink'],
  description: 'Anula el enlace actual y crea uno nuevo',
  async run({ sock, msg, reply }) {
    if (!(await guard(msg, reply))) return;
    await attempt(reply, 'Enlace anulado. Usa #link para ver el nuevo.', () => sock.groupRevokeInvite(msg.key.remoteJid));
  },
});

define({
  id: 'setname',
  description: 'Cambia el nombre del grupo',
  async run({ sock, msg, prefix, reply }) {
    if (!(await guard(msg, reply))) return;
    const text = bodyAfterCommand(msg, prefix);
    if (!text) return reply('Uso: ' + prefix + 'setname Nuevo nombre');
    if (text.length > 100) return reply('El nombre es muy largo (maximo 100 caracteres).');
    await attempt(reply, 'Nombre actualizado.', () => sock.groupUpdateSubject(msg.key.remoteJid, text));
  },
});

define({
  id: 'setdesc',
  description: 'Cambia la descripcion del grupo',
  async run({ sock, msg, prefix, reply }) {
    if (!(await guard(msg, reply))) return;
    const text = bodyAfterCommand(msg, prefix);
    if (!text) return reply('Uso: ' + prefix + 'setdesc Nueva descripcion');
    if (text.length > 2000) return reply('La descripcion es muy larga (maximo 2000 caracteres).');
    await attempt(reply, 'Descripcion actualizada.', () => sock.groupUpdateDescription(msg.key.remoteJid, text));
  },
});

define({
  id: 'tagall',
  aliases: ['todos'],
  cooldown: 5,
  description: 'Menciona a todos',
  async run({ sock, msg, prefix, reply }) {
    if (!(await guard(msg, reply))) return;
    try {
      const meta = await sock.groupMetadata(msg.key.remoteJid);
      const jids = (meta.participants || []).map((p) => p.id).filter(Boolean);
      const note = bodyAfterCommand(msg, prefix) || 'Atencion';
      const text = note + NL + NL + jids.map((j) => '@' + numberOf(j)).join(' ');
      await sock.sendMessage(msg.key.remoteJid, { text, mentions: jids });
    } catch (err) {
      log.warn({ err }, 'tagall fallo');
      await reply('No pude mencionar a todos.');
    }
  },
});

define({
  id: 'groupinfo',
  aliases: ['gpinfo'],
  role: 'user',
  description: 'Datos y ajustes del grupo',
  async run({ sock, msg, reply }) {
    if (!(await guard(msg, reply))) return;
    try {
      const meta = await sock.groupMetadata(msg.key.remoteJid);
      const people = meta.participants || [];
      const admins = people.filter((p) => p.admin).length;
      const yes = (v) => (v ? 'si' : 'no');
      await reply(
        'Grupo: ' + meta.subject + NL +
        'Miembros: ' + people.length + NL +
        'Admins: ' + admins + NL +
        'Solo admins escriben: ' + yes(meta.announce) + NL +
        'Solo admins editan datos: ' + yes(meta.restrict) + NL +
        'Aprobacion de ingresos: ' + yes(meta.joinApprovalMode)
      );
    } catch (err) {
      log.warn({ err }, 'groupinfo fallo');
      await reply('No pude leer los datos del grupo.');
    }
  },
});
