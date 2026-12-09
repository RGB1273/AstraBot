import { register } from '../core/registry.js';
import { db, saveSoon } from '../infra/store.js';
import { enqueue } from '../core/queue.js';
import { isGroup } from '../core/tracker.js';
import { numberOf } from '../core/permissions.js';
import { getUser, cashOf, formatMoney, actorOf, isOwner, canAfford, charge, credit } from '../core/money.js';
import { bankOf, setBank, totalOf, parseAmount } from '../core/bank.js';
import { gline } from '../core/gamemsg.js';

const NL = String.fromCharCode(10);
const ROB_WAIT_MS = 10 * 60 * 1000;
const ROB_MIN_CASH = 5000n;
const ROB_VICTIM_MIN = 1000n;
const ROB_SUCCESS = 0.3;

function define(def) {
  register({ category: 'economia', ...def });
}

function modeOf(msg) {
  if (!isGroup(msg)) return 'suave';
  return db.groups[msg.key.remoteJid]?.sarcasm || 'suave';
}

function targetJid(msg, args) {
  const ctx = msg.message?.extendedTextMessage?.contextInfo;
  if (ctx?.mentionedJid?.length > 0) return ctx.mentionedJid[0];
  if (ctx?.participant) return ctx.participant;
  const num = numberOf(args[0] || '');
  return num.length >= 8 && num.length <= 15 ? num + '@s.whatsapp.net' : '';
}

function timeLeft(ms) {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return (m > 0 ? m + ' min ' : '') + s + ' s';
}

function isProtected(sock, num) {
  return db.owners.includes(num) || num === numberOf(sock.user?.id || '');
}

define({
  id: 'deposit',
  aliases: ['depositar', 'dep'],
  description: 'Guarda efectivo en el banco (a salvo de robos)',
  async run({ sock, msg, args, prefix, role, reply }) {
    if (isOwner(role)) return reply('El dueno tiene dinero infinito y no necesita banco.');
    const user = getUser(actorOf(msg, sock));
    const amount = parseAmount(args[0], cashOf(user));
    if (!amount) return reply('Uso: ' + prefix + 'deposit 5000  |  ' + prefix + 'deposit 5k  |  ' + prefix + 'deposit all');
    if (amount > cashOf(user)) return reply('No tienes tanto efectivo. Tienes ' + formatMoney(cashOf(user)));
    user.cash = (cashOf(user) - amount).toString();
    setBank(user, bankOf(user) + amount);
    saveSoon();
    await reply('Depositaste ' + formatMoney(amount) + '. Ahora esta a salvo de ladrones.' + NL + 'Efectivo: ' + formatMoney(cashOf(user)) + NL + 'Banco: ' + formatMoney(bankOf(user)));
  },
});

define({
  id: 'withdraw',
  aliases: ['retirar', 'wd'],
  description: 'Saca dinero del banco a tu efectivo',
  async run({ sock, msg, args, prefix, role, reply }) {
    if (isOwner(role)) return reply('El dueno tiene dinero infinito y no necesita banco.');
    const user = getUser(actorOf(msg, sock));
    const amount = parseAmount(args[0], bankOf(user));
    if (!amount) return reply('Uso: ' + prefix + 'withdraw 5000  |  ' + prefix + 'withdraw all');
    if (amount > bankOf(user)) return reply('No tienes tanto en el banco. Tienes ' + formatMoney(bankOf(user)));
    setBank(user, bankOf(user) - amount);
    user.cash = (cashOf(user) + amount).toString();
    saveSoon();
    await reply('Retiraste ' + formatMoney(amount) + '. Ojo: el efectivo se puede robar.' + NL + 'Efectivo: ' + formatMoney(cashOf(user)) + NL + 'Banco: ' + formatMoney(bankOf(user)));
  },
});

define({
  id: 'bank',
  aliases: ['banco'],
  description: 'Resumen de tu efectivo y tu banco',
  async run({ sock, msg, role, reply }) {
    if (isOwner(role)) return reply('Efectivo: $ infinito' + NL + 'Banco: $ infinito' + NL + 'Eres el dueno, nada te falta.');
    const user = getUser(actorOf(msg, sock));
    await reply('Efectivo (robable): ' + formatMoney(cashOf(user)) + NL + 'Banco (seguro): ' + formatMoney(bankOf(user)) + NL + 'Total: ' + formatMoney(totalOf(user)));
  },
});

define({
  id: 'top',
  aliases: ['ranking', 'ricos'],
  description: 'Los 10 mas ricos (efectivo + banco)',
  async run({ sock, reply }) {
    const hidden = new Set([...db.owners, numberOf(sock.user?.id || '')]);
    const rows = Object.entries(db.users)
      .filter(([num, u]) => u.cash !== undefined && !hidden.has(num))
      .map(([num, u]) => ({ num, name: u.name, total: totalOf(u) }))
      .sort((a, b) => (a.total > b.total ? -1 : a.total < b.total ? 1 : 0))
      .slice(0, 10);
    if (rows.length === 0) return reply('Todavia no hay ranking.');
    const medals = ['🥇', '🥈', '🥉'];
    const lines = rows.map((r, i) => (medals[i] || i + 1 + '.') + ' ' + (r.name || r.num) + ' - ' + formatMoney(r.total));
    await reply('Los mas ricos' + NL + lines.join(NL));
  },
});

define({
  id: 'rob',
  aliases: ['robar'],
  description: 'Roba efectivo a alguien (30% de exito, 70% de fallar)',
  async run({ sock, msg, args, prefix, role, reply }) {
    const jid = targetJid(msg, args);
    if (!jid) return reply('Uso: ' + prefix + 'rob @persona (o responde a su mensaje)');
    const me = actorOf(msg, sock);
    const victimNum = numberOf(jid);
    if (victimNum === me) return reply('No puedes robarte a ti mismo.');
    if (isProtected(sock, victimNum)) return reply('Al dueno no se le roba. Intocable.');

    const robber = getUser(me);
    const now = Date.now();
    const wait = (robber.lastRob || 0) + ROB_WAIT_MS - now;
    if (wait > 0 && !isOwner(role)) return reply('La policia te anda buscando. Espera ' + timeLeft(wait) + ' para robar otra vez.');
    if (!isOwner(role) && cashOf(robber) < ROB_MIN_CASH) {
      return reply('Necesitas al menos ' + formatMoney(ROB_MIN_CASH) + ' en efectivo para arriesgarte a robar (por si te multan).');
    }

    const victim = getUser(victimNum);
    const vcash = cashOf(victim);
    if (vcash < ROB_VICTIM_MIN) return reply('Esa persona no tiene nada suelto para robar. Quiza lo guardo en el banco.');

    const pct = BigInt(10 + Math.floor(Math.random() * 31));
    let loot = (vcash * pct) / 100n;
    if (loot < 1n) loot = 1n;
    const mode = modeOf(msg);
    const victimTag = numberOf(jid);
    let text = '';

    if (Math.random() < ROB_SUCCESS) {
      victim.cash = (vcash - loot).toString();
      credit(robber, loot, role);
      text = gline('robOk', mode, { amount: formatMoney(loot), victim: victimTag });
    } else {
      let fine = loot;
      if (isOwner(role)) {
        fine = 0n;
      } else if (fine > cashOf(robber)) {
        fine = cashOf(robber);
      }
      charge(robber, fine, role);
      victim.cash = (vcash + fine).toString();
      text = gline('robFail', mode, { fine: formatMoney(fine), victim: victimTag });
    }
    robber.lastRob = now;
    saveSoon();
    const target = msg.key.remoteJid;
    await enqueue(target, () => sock.sendMessage(target, { text, mentions: [jid] }, { quoted: msg }));
  },
});
