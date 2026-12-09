import { register } from '../core/registry.js';
import { db, saveSoon } from '../infra/store.js';
import { enqueue } from '../core/queue.js';
import { numberOf } from '../core/permissions.js';
import { getUser, cashOf, formatMoney, actorOf, isOwner } from '../core/money.js';
import { bankOf, setBank, parseAmount } from '../core/bank.js';

const NL = String.fromCharCode(10);
const MIN_PAY = 100n;
const BANK_WORDS = ['banco', 'bank'];

function define(def) {
  register({ category: 'economia', ...def });
}

function readTarget(msg, args) {
  const ctx = msg.message?.extendedTextMessage?.contextInfo;
  if (ctx?.mentionedJid?.length > 0) {
    return { jid: ctx.mentionedJid[0], rest: args.filter((a) => !a.startsWith('@')) };
  }
  if (ctx?.participant) return { jid: ctx.participant, rest: args };
  const num = numberOf(args[0] || '');
  if (num.length >= 8 && num.length <= 15) return { jid: num + '@s.whatsapp.net', rest: args.slice(1) };
  return null;
}

function isProtected(sock, num) {
  return db.owners.includes(num) || num === numberOf(sock.user?.id || '');
}

async function sendTagged(sock, msg, text, jid) {
  const chat = msg.key.remoteJid;
  await enqueue(chat, () => sock.sendMessage(chat, { text, mentions: [jid] }, { quoted: msg }));
}

define({
  id: 'pay',
  aliases: ['pagar', 'enviar', 'transfer'],
  description: 'Envia dinero a otra persona (efectivo o de banco a banco)',
  async run({ sock, msg, args, prefix, role, reply }) {
    const usage = 'Uso: ' + prefix + 'pay @persona 5000' + NL + 'De banco a banco: ' + prefix + 'pay @persona 5k banco' + NL + 'Tambien puedes responder a su mensaje: ' + prefix + 'pay 5k';
    const target = readTarget(msg, args);
    if (!target) return reply(usage);
    if (isOwner(role)) return reply('Eres el dueno: tu dinero es infinito y no se transfiere. Para regalar dinero usa ' + prefix + 'givemoney @persona 50k');

    const me = actorOf(msg, sock);
    const toNum = numberOf(target.jid);
    if (toNum === me) return reply('No puedes enviarte dinero a ti mismo.');
    if (isProtected(sock, toNum)) return reply('El dueno tiene dinero infinito, no lo necesita.');

    const useBank = target.rest.some((a) => BANK_WORDS.includes(a.toLowerCase()));
    const token = target.rest.find((a) => !BANK_WORDS.includes(a.toLowerCase()));
    const from = getUser(me);
    const available = useBank ? bankOf(from) : cashOf(from);
    const amount = parseAmount(token, available);
    if (!amount) return reply(usage);
    if (amount < MIN_PAY) return reply('El minimo para enviar es ' + formatMoney(MIN_PAY) + '.');
    if (amount > available) {
      return reply('No tienes tanto en ' + (useBank ? 'el banco' : 'efectivo') + '. Tienes ' + formatMoney(available));
    }

    const to = getUser(toNum);
    if (useBank) {
      setBank(from, bankOf(from) - amount);
      setBank(to, bankOf(to) + amount);
    } else {
      from.cash = (cashOf(from) - amount).toString();
      to.cash = (cashOf(to) + amount).toString();
    }
    saveSoon();
    const where = useBank ? ' (de banco a banco, a salvo de robos)' : ' (en efectivo)';
    await sendTagged(sock, msg, 'Enviaste ' + formatMoney(amount) + ' a @' + toNum + where + '.', target.jid);
  },
});

register({
  id: 'givemoney',
  category: 'admin',
  role: 'owner',
  aliases: ['regalar', 'dar'],
  description: 'Crea y regala dinero a alguien (solo dueno)',
  async run({ sock, msg, args, prefix, reply }) {
    const target = readTarget(msg, args);
    if (!target) return reply('Uso: ' + prefix + 'givemoney @persona 50k');
    const token = target.rest[0];
    const amount = parseAmount(token, 0n);
    if (!amount) return reply('Uso: ' + prefix + 'givemoney @persona 50k');
    const toNum = numberOf(target.jid);
    const to = getUser(toNum);
    to.cash = (cashOf(to) + amount).toString();
    saveSoon();
    await sendTagged(sock, msg, 'Le regalaste ' + formatMoney(amount) + ' a @' + toNum + '.', target.jid);
  },
});
