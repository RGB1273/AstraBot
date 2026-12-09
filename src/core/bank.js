import { cashOf } from './money.js';

const SUFFIX = { k: 3, m: 6, b: 9, t: 12, qa: 15, qi: 18, sx: 21, sp: 24, oc: 27, no: 30, dc: 33 };

export function bankOf(user) {
  return BigInt(user.bank || '0');
}

export function setBank(user, value) {
  user.bank = value.toString();
}

export function totalOf(user) {
  return cashOf(user) + bankOf(user);
}

function onlyDigits(text) {
  if (!text) return false;
  for (const ch of text) if (ch < '0' || ch > '9') return false;
  return true;
}

export function parseAmount(raw, available) {
  const t = String(raw || '').trim().toLowerCase();
  if (!t) return null;
  if (t === 'all' || t === 'todo' || t === 'max') return available > 0n ? available : null;
  if (t === 'half' || t === 'mitad') return available / 2n > 0n ? available / 2n : null;

  let i = 0;
  while (i < t.length && ((t[i] >= '0' && t[i] <= '9') || t[i] === '.' || t[i] === ',')) i++;
  const numPart = t.slice(0, i);
  const suffix = t.slice(i);
  if (!numPart) return null;
  if (suffix && !(suffix in SUFFIX)) return null;

  let whole = '';
  let frac = '';
  if (suffix) {
    const parts = numPart.split(',').join('.').split('.');
    if (parts.length > 2) return null;
    whole = parts[0] || '0';
    frac = parts[1] || '';
  } else {
    whole = numPart.split('.').join('').split(',').join('');
  }
  if (!onlyDigits(whole) || (frac && !onlyDigits(frac))) return null;

  const exp = suffix ? SUFFIX[suffix] : 0;
  const fracPart = exp > 0 ? BigInt((frac + '0'.repeat(exp)).slice(0, exp) || '0') : 0n;
  const value = BigInt(whole) * 10n ** BigInt(exp) + fracPart;
  return value > 0n ? value : null;
}
