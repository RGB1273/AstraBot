import { db, saveSoon } from '../infra/store.js';
import { enqueue } from './queue.js';
import { numberOf } from './permissions.js';
import { log } from '../infra/logger.js';

db.banned = db.banned || [];
db.maintenance = Boolean(db.maintenance);

const LINK_MARKERS = ['http://', 'https://', 'chat.whatsapp.com', 'www.'];

export function hasLink(text) {
  const low = String(text || '').toLowerCase();
  return LINK_MARKERS.some((m) => low.includes(m));
}

export function isBanned(num) {
  return db.banned.includes(num);
}

export async function warnUser(sock, groupJid, targetJid) {
  const group = db.groups[groupJid];
  if (!group) return null;
  group.warns = group.warns || {};
  const num = numberOf(targetJid);
  const limit = group.warnLimit || 3;
  group.warns[num] = (group.warns[num] || 0) + 1;
  const count = group.warns[num];
  let kicked = false;
  if (count >= limit) {
    try {
      await sock.groupParticipantsUpdate(groupJid, [targetJid], 'remove');
      kicked = true;
      delete group.warns[num];
    } catch (err) {
      log.warn({ err }, 'no pude expulsar por avisos');
    }
  }
  saveSoon();
  return { count, limit, kicked };
}

export function say(sock, jid, text, mentions = []) {
  return enqueue(jid, () => sock.sendMessage(jid, { text, mentions }));
}

export async function handleLink(sock, msg, group) {
  const jid = msg.key.remoteJid;
  const sender = msg.key.participant;
  if (!sender) return false;
  try {
    await sock.sendMessage(jid, { delete: msg.key });
  } catch (err) {
    log.warn({ err }, 'no pude borrar el enlace');
    return false;
  }
  const result = await warnUser(sock, jid, sender);
  if (result) {
    const tail = result.kicked ? 'Fue expulsado por llegar al limite.' : 'Aviso ' + result.count + '/' + result.limit + '.';
    await say(sock, jid, '@' + numberOf(sender) + ' los enlaces no estan permitidos. ' + tail, [sender]);
  }
  return true;
}
