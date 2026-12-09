const store = new Map();
const TTL_MS = 300000;

export function setMeta(jid, meta) {
  store.set(jid, { at: Date.now(), meta });
}

export function cachedMeta(jid) {
  const hit = store.get(jid);
  if (!hit) return undefined;
  if (Date.now() - hit.at > TTL_MS) {
    store.delete(jid);
    return undefined;
  }
  return hit.meta;
}

export async function getGroupMeta(sock, jid) {
  const hit = cachedMeta(jid);
  if (hit) return hit;
  const meta = await sock.groupMetadata(jid);
  setMeta(jid, meta);
  return meta;
}

export function attachGroupCache(sock) {
  sock.ev.on('groups.update', (updates) => {
    for (const u of updates || []) if (u.id) store.delete(u.id);
  });
  sock.ev.on('group-participants.update', ({ id }) => {
    if (id) store.delete(id);
  });
}
