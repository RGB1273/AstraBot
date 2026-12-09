import { db, saveSoon } from '../infra/store.js';
import { numberOf, senderOf } from './permissions.js';

const START_CASH = 100000n;

const UNITS = [
  ['Dc', 10n ** 33n],
  ['No', 10n ** 30n],
  ['Oc', 10n ** 27n],
  ['Sp', 10n ** 24n],
  ['Sx', 10n ** 21n],
  ['Qi', 10n ** 18n],
  ['Qa', 10n ** 15n],
  ['T', 10n ** 12n],
];

export function dots(n) {
  const s = n.toString();
  let out = '';
  for (let i = 0; i < s.length; i++) {
    if (i > 0 && (s.length - i) % 3 === 0) out += '.';
    out += s[i];
  }
  return out;
}

export function formatMoney(n) {
  const neg = n < 0n;
  const v = neg ? -n : n;
  const sign = neg ? '-' : '';
  for (const [name, size] of UNITS) {
    if (v >= size) {
      const whole = v / size;
      const dec = ((v % size) * 100n) / size;
      return sign + '$' + whole.toString() + ',' + dec.toString().padStart(2, '0') + ' ' + name;
    }
  }
  return sign + '$' + dots(v);
}

export function actorOf(msg, sock) {
  if (msg.key.fromMe) return numberOf(sock?.user?.id || sock?.user?.lid || senderOf(msg));
  return numberOf(senderOf(msg));
}

export function getUser(num) {
  const now = Date.now();
  const user = db.users[num] || { firstSeen: now, commands: 0, name: '' };
  db.users[num] = user;
  if (user.cash === undefined) user.cash = START_CASH.toString();
  if (!Array.isArray(user.pets)) user.pets = [];
  return user;
}

export function cashOf(user) {
  return BigInt(user.cash);
}

export function isOwner(role) {
  return role === 'owner';
}

export function canAfford(user, price, role) {
  return isOwner(role) || cashOf(user) >= price;
}

export function charge(user, price, role) {
  if (isOwner(role)) return;
  user.cash = (cashOf(user) - price).toString();
  saveSoon();
}

export function credit(user, amount, role) {
  if (isOwner(role)) return;
  user.cash = (cashOf(user) + amount).toString();
  saveSoon();
}

export function applyBoost(base, boostPercent) {
  const factor = BigInt(Math.round((100 + boostPercent) * 100));
  return (base * factor) / 10000n;
}

export function balanceText(user, role) {
  return isOwner(role) ? '$ infinito (dueno del bot)' : formatMoney(cashOf(user));
}
