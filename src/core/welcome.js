import { db, saveSoon } from '../infra/store.js';
import { enqueue } from './queue.js';
import { numberOf } from './permissions.js';

export function attachWelcome(sock) {
  sock.ev.on('group-participants.update', async ({ id, participants, action }) => {
    if (action !== 'add') return;
    const group = db.groups[id];
    if (!group || !group.enabled || !group.welcome) return;
    for (const p of participants) {
      const jid = typeof p === 'string' ? p : p.id || p.phoneNumber;
      if (!jid) continue;
      const text = 'Bienvenido @' + numberOf(jid) + ' al grupo!';
      await enqueue(id, () => sock.sendMessage(id, { text, mentions: [jid] }));
    }
    saveSoon();
  });
}
