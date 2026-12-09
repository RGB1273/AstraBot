import { db, saveSoon } from '../infra/store.js';
import { numberOf, senderOf } from './permissions.js';

export function isGroup(msg) {
  return String(msg.key.remoteJid).endsWith('@g.us');
}

export function getGroup(msg) {
  if (!isGroup(msg)) return null;
  const jid = msg.key.remoteJid;
  if (!db.groups[jid]) {
    db.groups[jid] = { enabled: true, firstSeen: Date.now(), commands: 0 };
    saveSoon();
  }
  return db.groups[jid];
}

export function trackCommand(msg) {
  const jid = senderOf(msg);
  const num = String(jid).endsWith('@g.us') ? '' : numberOf(jid);
  const now = Date.now();

  if (num) {
    const user = db.users[num] || { firstSeen: now, commands: 0, name: '' };
    user.lastSeen = now;
    user.commands += 1;
    if (msg.pushName) user.name = msg.pushName;
    db.users[num] = user;
  }

  const group = getGroup(msg);
  if (group) group.commands += 1;

  db.stats.commands += 1;
  saveSoon();
}
