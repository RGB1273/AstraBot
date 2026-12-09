import { db, saveSoon } from '../infra/store.js';
import { getGroupMeta } from './groupcache.js';
import { say } from './moderation.js';
import { numberOf } from './permissions.js';

const DEFAULT_WELCOME = 'Bienvenido {user} a {group}!';
const DEFAULT_GOODBYE = 'Hasta pronto {user}.';

async function groupName(sock, id) {
  try {
    const meta = await getGroupMeta(sock, id);
    return meta.subject || 'el grupo';
  } catch {
    return 'el grupo';
  }
}

function fill(template, jid, name) {
  return template.split('{user}').join('@' + numberOf(jid)).split('{group}').join(name);
}

export function attachWelcome(sock) {
  sock.ev.on('group-participants.update', async ({ id, participants, action }) => {
    if (action !== 'add' && action !== 'remove') return;
    const group = db.groups[id];
    if (!group || !group.enabled) return;
    const isAdd = action === 'add';
    if (isAdd ? !group.welcome : !group.goodbye) return;
    const template = isAdd ? group.welcomeText || DEFAULT_WELCOME : group.goodbyeText || DEFAULT_GOODBYE;
    const name = await groupName(sock, id);
    for (const p of participants) {
      const jid = typeof p === 'string' ? p : p.id || p.phoneNumber;
      if (!jid) continue;
      await say(sock, id, fill(template, jid, name), [jid]);
    }
    saveSoon();
  });
}
