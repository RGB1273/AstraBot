import { db } from '../infra/store.js';

export const ROLES = { user: 1, admin: 2, owner: 3 };

export function numberOf(jid) {
  return String(jid || '').split('@')[0].split(':')[0].replace(/[^0-9]/g, '');
}

export function senderOf(msg) {
  return msg.key.participant || msg.key.remoteJid;
}

export function roleOf(msg) {
  if (msg.key.fromMe) return 'owner';
  const num = numberOf(senderOf(msg));
  if (db.owners.includes(num)) return 'owner';
  if (db.admins.includes(num)) return 'admin';
  return 'user';
}

export function canRun(role, needed = 'user') {
  return ROLES[role] >= ROLES[needed];
}
