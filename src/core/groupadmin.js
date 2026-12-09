import { getGroupMeta } from './groupcache.js';

const cache = new Map();
const TTL_MS = 60000;

async function getAdmins(sock, jid) {
  const hit = cache.get(jid);
  if (hit && Date.now() - hit.at < TTL_MS) return hit.ids;
  const meta = await getGroupMeta(sock, jid);
  const ids = new Set();
  for (const p of meta.participants || []) {
    if (!p.admin) continue;
    for (const key of [p.id, p.lid, p.phoneNumber]) {
      if (key) ids.add(String(key).split(':')[0].split('@')[0]);
    }
  }
  cache.set(jid, { at: Date.now(), ids });
  return ids;
}

export async function isGroupAdmin(sock, msg) {
  const jid = msg.key.remoteJid;
  if (!String(jid).endsWith('@g.us')) return false;
  try {
    const ids = await getAdmins(sock, jid);
    const candidates = [msg.key.participant, msg.key.participantAlt];
    return candidates.some((c) => c && ids.has(String(c).split(':')[0].split('@')[0]));
  } catch {
    return false;
  }
}
