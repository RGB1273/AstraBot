import { register } from '../core/registry.js';
import { db, saveSoon } from '../infra/store.js';
import { isGroup } from '../core/tracker.js';
import { getUser, cashOf, formatMoney, actorOf, isOwner, canAfford, charge, credit, balanceText } from '../core/money.js';
import { parseAmount } from '../core/bank.js';
import { line } from '../core/messages.js';
import { gline } from '../core/gamemsg.js';

const NL = String.fromCharCode(10);
const MIN_BET = 500n;

function define(def) {
  register({ category: 'casino', cooldown: 2, ...def });
}

function modeOf(msg) {
  if (!isGroup(msg)) return 'suave';
  return db.groups[msg.key.remoteJid]?.sarcasm || 'suave';
}

function payoutOf(bet, mult) {
  return (bet * BigInt(Math.round(mult * 100))) / 100n;
}

async function readBet(ctx, text, usage) {
  const { sock, msg, role, reply } = ctx;
  const user = getUser(actorOf(msg, sock));
  const available = isOwner(role) ? 10n ** 12n : cashOf(user);
  const bet = parseAmount(text, available);
  if (!bet) {
    await reply(usage);
    return null;
  }
  if (bet < MIN_BET) {
    await reply('La apuesta minima es ' + formatMoney(MIN_BET) + '.');
    return null;
  }
  if (!canAfford(user, bet, role)) {
    await reply(line('nomoney', modeOf(msg), { missing: formatMoney(bet - cashOf(user)) }));
    return null;
  }
  return { user, bet };
}

async function finish(ctx, user, bet, payout, visual, jackpot = false) {
  const { msg, role, reply } = ctx;
  charge(user, bet, role);
  credit(user, payout, role);
  saveSoon();
  const mode = modeOf(msg);
  let text = '';
  if (payout > bet) text = gline(jackpot ? 'jackpot' : 'win', mode, { profit: formatMoney(payout - bet) });
  else if (payout === bet) text = gline('push', mode);
  else text = gline('lose', mode, { loss: formatMoney(bet - payout) });
  await reply(visual + NL + NL + text + NL + 'Saldo: ' + balanceText(user, role));
}

define({
  id: 'coinflip',
  aliases: ['cf', 'moneda'],
  description: 'Cara o cruz (49% de ganar, paga x2)',
  async run(ctx) {
    const { args, prefix, reply } = ctx;
    const usage = 'Uso: ' + prefix + 'coinflip cara 5000  (o cruz, 5k, all)';
    const side = (args[0] || '').toLowerCase();
    if (side !== 'cara' && side !== 'cruz') return reply(usage);
    const got = await readBet(ctx, args[1], usage);
    if (!got) return;
    const win = Math.random() < 0.49;
    const landed = win ? side : side === 'cara' ? 'cruz' : 'cara';
    await finish(ctx, got.user, got.bet, win ? payoutOf(got.bet, 2) : 0n, '🪙 Cayo ' + landed + ' (elegiste ' + side + ')');
  },
});

const SYMBOLS = [
  { e: '🍒', w: 30, triple: 4 },
  { e: '🍋', w: 25, triple: 6 },
  { e: '🍇', w: 20, triple: 10 },
  { e: '🔔', w: 12, triple: 25 },
  { e: '💎', w: 8, triple: 60 },
  { e: '7️⃣', w: 5, triple: 250 },
];

export function rollSlots() {
  const total = SYMBOLS.reduce((s, x) => s + x.w, 0);
  const one = () => {
    let roll = Math.random() * total;
    for (const s of SYMBOLS) {
      roll -= s.w;
      if (roll <= 0) return s;
    }
    return SYMBOLS[0];
  };
  return [one(), one(), one()];
}

export function slotsMultiplier(r) {
  if (r[0].e === r[1].e && r[1].e === r[2].e) return r[0].triple;
  const cherries = r.filter((s) => s.e === '🍒').length;
  if (cherries === 2) return 1.3;
  if (r[0].e === r[1].e || r[1].e === r[2].e || r[0].e === r[2].e) return 1;
  return 0;
}

define({
  id: 'slots',
  aliases: ['tragamonedas', 'slot'],
  description: 'Tragamonedas: 3 iguales pagan hasta x250',
  async run(ctx) {
    const { args, prefix } = ctx;
    const got = await readBet(ctx, args[0], 'Uso: ' + prefix + 'slots 5000  (o 5k, all)');
    if (!got) return;
    const r = rollSlots();
    const mult = slotsMultiplier(r);
    const triple = r[0].e === r[1].e && r[1].e === r[2].e;
    await finish(ctx, got.user, got.bet, payoutOf(got.bet, mult), '🎰 ' + r.map((s) => s.e).join(' | ') + ' 🎰' + (mult > 0 ? NL + 'Multiplicador: x' + mult : ''), triple && mult >= 25);
  },
});

const REDS = new Set([1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36]);

export function spinRoulette() {
  return Math.floor(Math.random() * 37);
}

function colorOf(n) {
  if (n === 0) return '🟢';
  return REDS.has(n) ? '🔴' : '⚫';
}

define({
  id: 'roulette',
  aliases: ['ruleta'],
  description: 'Ruleta: rojo/negro/par/impar (x2) o un numero 0-36 (x36)',
  async run(ctx) {
    const { args, prefix, reply } = ctx;
    const usage = 'Uso: ' + prefix + 'roulette rojo 5000  |  negro | par | impar | verde | 17';
    const pick = (args[0] || '').toLowerCase();
    let kind = '';
    let number = -1;
    if (['rojo', 'red'].includes(pick)) kind = 'rojo';
    else if (['negro', 'black'].includes(pick)) kind = 'negro';
    else if (['par', 'even'].includes(pick)) kind = 'par';
    else if (['impar', 'odd'].includes(pick)) kind = 'impar';
    else if (['verde', 'green'].includes(pick)) {
      kind = 'numero';
      number = 0;
    } else if (/^[0-9]+$/.test(pick) && Number(pick) <= 36) {
      kind = 'numero';
      number = Number(pick);
    } else return reply(usage);
    const got = await readBet(ctx, args[1], usage);
    if (!got) return;
    const n = spinRoulette();
    let win = false;
    let mult = 2;
    if (kind === 'rojo') win = n > 0 && REDS.has(n);
    else if (kind === 'negro') win = n > 0 && !REDS.has(n);
    else if (kind === 'par') win = n > 0 && n % 2 === 0;
    else if (kind === 'impar') win = n % 2 === 1;
    else {
      win = n === number;
      mult = 36;
    }
    await finish(ctx, got.user, got.bet, win ? payoutOf(got.bet, mult) : 0n, '🎡 Salio ' + colorOf(n) + ' ' + n + ' (apostaste a ' + pick + ')', kind === 'numero' && win);
  },
});

define({
  id: 'dice',
  aliases: ['dados'],
  description: 'Dados contra la casa: el mayor gana (x1.9), empate devuelve',
  async run(ctx) {
    const { args, prefix } = ctx;
    const got = await readBet(ctx, args[0], 'Uso: ' + prefix + 'dice 5000  (o 5k, all)');
    if (!got) return;
    const d = () => 1 + Math.floor(Math.random() * 6);
    const mine = [d(), d()];
    const house = [d(), d()];
    const a = mine[0] + mine[1];
    const b = house[0] + house[1];
    const visual = '🎲 Tu: ' + mine[0] + '+' + mine[1] + '=' + a + NL + '🎲 Casa: ' + house[0] + '+' + house[1] + '=' + b;
    const payout = a > b ? payoutOf(got.bet, 1.9) : a === b ? got.bet : 0n;
    await finish(ctx, got.user, got.bet, payout, visual);
  },
});

export function crashPoint() {
  const u = Math.random();
  return Math.max(1, Math.floor(96 / (1 - u)) / 100);
}

define({
  id: 'crash',
  aliases: ['cohete'],
  description: 'Cohete: elige hasta que multiplicador subir (1.1 a 1000)',
  async run(ctx) {
    const { args, prefix, reply } = ctx;
    const usage = 'Uso: ' + prefix + 'crash 5000 2.5  (apuesta y multiplicador objetivo)';
    const target = Number(String(args[1] || '').split(',').join('.'));
    if (!Number.isFinite(target) || target < 1.1 || target > 1000) return reply(usage);
    const got = await readBet(ctx, args[0], usage);
    if (!got) return;
    const cp = crashPoint();
    const win = cp >= target;
    const visual = '🚀 El cohete se estrello en x' + cp.toFixed(2) + NL + 'Tu objetivo: x' + target;
    await finish(ctx, got.user, got.bet, win ? payoutOf(got.bet, target) : 0n, visual, win && target >= 20);
  },
});
