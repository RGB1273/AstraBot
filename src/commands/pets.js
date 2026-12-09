import fs from 'node:fs';
import path from 'node:path';
import { register } from '../core/registry.js';
import { db, saveSoon } from '../infra/store.js';
import { enqueue } from '../core/queue.js';
import { isGroup } from '../core/tracker.js';
import { getUser, cashOf, canAfford, charge, credit, applyBoost, formatMoney, balanceText, actorOf, isOwner } from '../core/money.js';
import { PETS, PET_BY_ID, CHESTS, RARITIES, RARITY, norm, findPets, weightedPick, randomPetOf, rollShop } from '../data/pets.js';
import { getPetImage, warmCache } from '../core/petimage.js';
import { line } from '../core/messages.js';
import { gline } from '../core/gamemsg.js';
import { rollJob } from '../data/jobs.js';
import { bankOf } from '../core/bank.js';

const NL = String.fromCharCode(10);
const DAY_MS = 24 * 60 * 60 * 1000;
const WORK_WAIT_MS = 5 * 60 * 1000;

function define(def) {
  register({ category: 'mascotas', ...def });
}

function modeOf(msg) {
  if (!isGroup(msg)) return 'suave';
  return db.groups[msg.key.remoteJid]?.sarcasm || 'suave';
}

function boostOf(user) {
  return user.pets.reduce((sum, id) => sum + (PET_BY_ID.get(id)?.boost || 0), 0);
}

function rarityLabel(pet) {
  const r = RARITY[pet.rarity];
  return r.icon + ' ' + r.name;
}

function caption(pet, extra = '') {
  return pet.emoji + ' ' + pet.name + NL + 'Rareza: ' + rarityLabel(pet) + NL + 'Valor: ' + formatMoney(pet.price) + NL + 'Boost: +' + pet.boost + '%' + (extra ? NL + NL + extra : '');
}

async function sendPhoto(sock, msg, pet, text) {
  const jid = msg.key.remoteJid;
  const buf = await getPetImage(pet);
  if (!buf) {
    await enqueue(jid, () => sock.sendMessage(jid, { text }, { quoted: msg }));
    return;
  }
  await enqueue(jid, () => sock.sendMessage(jid, { image: buf, caption: text }, { quoted: msg }));
}

async function sendChestVideo(sock, msg, chest) {
  try {
    const file = path.join(process.cwd(), 'assets', 'chests', 'cofre-' + chest.id + '.mp4');
    if (!fs.existsSync(file)) return;
    const jid = msg.key.remoteJid;
    const video = fs.readFileSync(file);
    const text = chest.icon + ' Abriendo ' + chest.name + '...';
    await enqueue(jid, () => sock.sendMessage(jid, { video, gifPlayback: true, mimetype: 'video/mp4', caption: text }, { quoted: msg }));
    await new Promise((resolve) => setTimeout(resolve, 3500));
  } catch {}
}

function timeLeft(ms) {
  const total = Math.max(0, Math.ceil(ms / 60000));
  const h = Math.floor(total / 60);
  const m = total % 60;
  return (h > 0 ? h + ' h ' : '') + m + ' min';
}

function getShop() {
  const now = Date.now();
  if (!db.shop || now >= db.shop.until || !Array.isArray(db.shop.items)) {
    db.shop = { until: now + DAY_MS, items: rollShop(8) };
    saveSoon();
  }
  return db.shop;
}

function plusPct(user) {
  const b = boostOf(user);
  return b > 0 ? ' (+' + Number(b.toFixed(2)) + '% por tus mascotas)' : '';
}

define({
  id: 'balance',
  aliases: ['bal', 'saldo', 'dinero'],
  description: 'Tu efectivo, banco, mascotas y boost',
  async run({ sock, msg, role, reply }) {
    const user = getUser(actorOf(msg, sock));
    const b = Number(boostOf(user).toFixed(2));
    const bank = isOwner(role) ? '$ infinito' : formatMoney(bankOf(user));
    await reply('Efectivo: ' + balanceText(user, role) + NL + 'Banco: ' + bank + NL + 'Mascotas: ' + user.pets.length + '/' + PETS.length + NL + 'Boost de ingresos: +' + b + '%');
  },
});

define({
  id: 'work',
  aliases: ['trabajar'],
  description: 'Trabaja en algo al azar y gana dinero (cada 5 min)',
  async run({ sock, msg, role, reply }) {
    const user = getUser(actorOf(msg, sock));
    const now = Date.now();
    const wait = (user.lastWork || 0) + WORK_WAIT_MS - now;
    if (wait > 0 && !isOwner(role)) return reply(line('wait', modeOf(msg), { left: timeLeft(wait) }));
    const { job, pay } = rollJob();
    const amount = applyBoost(pay, boostOf(user));
    credit(user, amount, role);
    user.lastWork = now;
    saveSoon();
    const key = pay >= 30000n ? 'jobBig' : 'job';
    await reply(gline(key, modeOf(msg), { job: job.name, emoji: job.emoji, amount: formatMoney(amount), bonus: plusPct(user) }));
  },
});

define({
  id: 'daily',
  aliases: ['diario'],
  description: 'Recompensa diaria (cada 24 h)',
  async run({ sock, msg, role, reply }) {
    const user = getUser(actorOf(msg, sock));
    const now = Date.now();
    const wait = (user.lastDaily || 0) + DAY_MS - now;
    if (wait > 0 && !isOwner(role)) return reply(line('wait', modeOf(msg), { left: timeLeft(wait) }));
    const amount = applyBoost(50000n, boostOf(user));
    credit(user, amount, role);
    user.lastDaily = now;
    saveSoon();
    await reply(line('daily', modeOf(msg), { amount: formatMoney(amount), bonus: plusPct(user) }));
  },
});

define({
  id: 'shop',
  aliases: ['tienda'],
  description: 'Tienda de mascotas (cambia cada 24 h)',
  async run({ sock, msg, prefix, reply }) {
    const user = getUser(actorOf(msg, sock));
    const shop = getShop();
    const lines = shop.items.map((id, i) => {
      const p = PET_BY_ID.get(id);
      const owned = user.pets.includes(id) ? ' ✅' : '';
      return i + 1 + '. ' + p.emoji + ' ' + p.name + ' ' + RARITY[p.rarity].icon + ' - ' + formatMoney(p.price) + ' - boost +' + p.boost + '%' + owned;
    });
    await reply('Tienda de mascotas' + NL + lines.join(NL) + NL + NL + 'Se renueva en ' + timeLeft(shop.until - Date.now()) + NL + 'Compra con ' + prefix + 'buypet 3 o ' + prefix + 'buypet nombre');
  },
});

define({
  id: 'buypet',
  aliases: ['comprarmascota', 'comprar'],
  description: 'Compra una mascota de la tienda',
  async run({ sock, msg, args, prefix, role, reply }) {
    if (args.length === 0) return reply('Uso: ' + prefix + 'buypet 3  o  ' + prefix + 'buypet nombre');
    const user = getUser(actorOf(msg, sock));
    const shop = getShop();
    const shopPets = shop.items.map((id) => PET_BY_ID.get(id));
    let pet = null;
    const n = Number(args[0]);
    if (args.length === 1 && Number.isInteger(n) && n >= 1 && n <= shopPets.length) {
      pet = shopPets[n - 1];
    } else {
      const found = findPets(shopPets, args.join(' '));
      if (found.length > 1) return reply('Hay varias: ' + found.map((p) => p.name).join(', ') + '. Se mas especifico.');
      pet = found[0] || null;
    }
    if (!pet) return reply('Esa mascota no esta hoy en la tienda. Mira ' + prefix + 'shop');
    if (user.pets.includes(pet.id)) return reply('Ya tienes a ' + pet.name + '.');
    if (!canAfford(user, pet.price, role)) {
      return reply(line('nomoney', modeOf(msg), { missing: formatMoney(pet.price - cashOf(user)) }));
    }
    charge(user, pet.price, role);
    user.pets.push(pet.id);
    saveSoon();
    const text = line('buy', modeOf(msg), { pet: pet.name, price: formatMoney(pet.price) });
    await sendPhoto(sock, msg, pet, caption(pet, text));
  },
});

define({
  id: 'chests',
  aliases: ['cofres'],
  description: 'Lista de cofres y sus probabilidades',
  async run({ prefix, reply }) {
    const blocks = CHESTS.map((c) => {
      const total = Object.values(c.odds).reduce((a, b) => a + b, 0);
      const odds = Object.entries(c.odds)
        .map(([k, w]) => RARITY[k].icon + ' ' + Number(((w / total) * 100).toFixed(1)) + '%')
        .join('  ');
      return c.icon + ' ' + c.name + ' (' + c.id + ') - ' + formatMoney(c.price) + NL + odds;
    });
    await reply('Cofres de mascotas' + NL + NL + blocks.join(NL + NL) + NL + NL + 'Abre uno con ' + prefix + 'openchest madera  (o ' + prefix + 'openchest plata 5)');
  },
});

define({
  id: 'openchest',
  aliases: ['cofre', 'abrircofre'],
  description: 'Abre un cofre (hasta 10 a la vez)',
  async run({ sock, msg, args, prefix, role, reply }) {
    if (args.length === 0) return reply('Uso: ' + prefix + 'openchest madera  o  ' + prefix + 'openchest plata 5');
    let count = 1;
    const words = [...args];
    const last = Number(words[words.length - 1]);
    if (words.length > 1 && Number.isInteger(last)) {
      count = last;
      words.pop();
    }
    if (count < 1 || count > 10) return reply('Puedes abrir de 1 a 10 cofres a la vez.');
    const q = norm(words.join(' '));
    const chest = CHESTS.find((c) => c.id === q || norm(c.name).includes(q));
    if (!chest) return reply('No conozco ese cofre. Mira ' + prefix + 'chests');

    const user = getUser(actorOf(msg, sock));
    const cost = chest.price * BigInt(count);
    if (!canAfford(user, cost, role)) {
      return reply(line('nomoney', modeOf(msg), { missing: formatMoney(cost - cashOf(user)) }));
    }
    charge(user, cost, role);

    const mode = modeOf(msg);
    const results = [];
    let refundTotal = 0n;
    for (let i = 0; i < count; i++) {
      const pet = randomPetOf(weightedPick(chest.odds));
      if (user.pets.includes(pet.id)) {
        const byPet = (pet.price * 40n) / 100n;
        const cap = (chest.price * 60n) / 100n;
        const refund = byPet < cap ? byPet : cap;
        refundTotal += refund;
        results.push({ pet, dup: true, refund });
      } else {
        user.pets.push(pet.id);
        results.push({ pet, dup: false });
      }
    }
    credit(user, refundTotal, role);
    saveSoon();

    const rows = results.map((r) => {
      const tag = r.dup ? ' (repetida, +' + formatMoney(r.refund) + ')' : ' NUEVA';
      return r.pet.emoji + ' ' + r.pet.name + ' ' + RARITY[r.pet.rarity].icon + tag;
    });
    const fresh = results.filter((r) => !r.dup).map((r) => r.pet).sort((a, b) => RARITY[b.rarity].order - RARITY[a.rarity].order);
    let comment = '';
    if (fresh.length > 0) {
      const top = fresh[0];
      const order = RARITY[top.rarity].order;
      const key = order >= 4 ? 'newHigh' : order >= 2 ? 'newMid' : 'newLow';
      comment = line(key, mode, { pet: top.name, rarity: RARITY[top.rarity].name });
    } else {
      comment = line('dup', mode, { pet: results[0].pet.name, refund: formatMoney(refundTotal) });
    }
    await sendChestVideo(sock, msg, chest);
    await reply(chest.icon + ' ' + chest.name + ' x' + count + ' (' + formatMoney(cost) + ')' + NL + rows.join(NL) + NL + NL + comment);
    for (const pet of fresh.slice(0, 3)) await sendPhoto(sock, msg, pet, caption(pet));
  },
});

define({
  id: 'pets',
  aliases: ['mascotas'],
  description: 'Tu coleccion de mascotas',
  async run({ sock, msg, reply }) {
    const user = getUser(actorOf(msg, sock));
    if (user.pets.length === 0) return reply('Aun no tienes mascotas. Mira #shop o abre un cofre con #chests.');
    const blocks = [];
    for (const r of [...RARITIES].reverse()) {
      const total = PETS.filter((p) => p.rarity === r.key).length;
      const mine = user.pets.map((id) => PET_BY_ID.get(id)).filter((p) => p && p.rarity === r.key);
      if (mine.length === 0) continue;
      blocks.push(r.icon + ' ' + r.name + ' (' + mine.length + '/' + total + '): ' + mine.map((p) => p.emoji + ' ' + p.name).join(', '));
    }
    const b = Number(boostOf(user).toFixed(2));
    await reply('Tus mascotas (' + user.pets.length + '/' + PETS.length + ')' + NL + NL + blocks.join(NL + NL) + NL + NL + 'Boost total: +' + b + '%');
  },
});

define({
  id: 'pet',
  aliases: ['mascota'],
  description: 'Ver una mascota con su foto',
  async run({ sock, msg, args, prefix, reply }) {
    if (args.length === 0) return reply('Uso: ' + prefix + 'pet nombre');
    const found = findPets(PETS, args.join(' '));
    if (found.length === 0) return reply('No encontre esa mascota. Prueba con ' + prefix + 'search o revisa ' + prefix + 'pets');
    if (found.length > 1) return reply('Hay varias: ' + found.slice(0, 10).map((p) => p.name).join(', '));
    const user = getUser(actorOf(msg, sock));
    const owned = user.pets.includes(found[0].id) ? 'La tienes.' : 'No la tienes todavia.';
    await sendPhoto(sock, msg, found[0], caption(found[0], owned));
  },
});

define({
  id: 'sarcasmo',
  role: 'admin',
  description: 'Tono de los mensajes del grupo (suave/picante/off)',
  async run({ msg, args, prefix, reply }) {
    if (!isGroup(msg)) return reply('Este comando solo funciona en grupos.');
    const option = (args[0] || '').toLowerCase();
    if (!['suave', 'picante', 'off'].includes(option)) return reply('Uso: ' + prefix + 'sarcasmo suave | picante | off');
    const jid = msg.key.remoteJid;
    db.groups[jid] = db.groups[jid] || { enabled: true, firstSeen: Date.now(), commands: 0 };
    db.groups[jid].sarcasm = option;
    saveSoon();
    await reply('Tono del grupo: ' + option);
  },
});

register({
  id: 'checkpets',
  category: 'admin',
  role: 'owner',
  description: 'Descarga y revisa las fotos de las 100 mascotas',
  async run({ sock, msg, reply }) {
    await reply('Descargando fotos de ' + PETS.length + ' mascotas. Puede tardar unos minutos...');
    const missing = await warmCache(PETS);
    const jid = msg.key.remoteJid;
    const text = missing.length === 0
      ? 'Listo: las ' + PETS.length + ' fotos estan guardadas.'
      : 'Listo. Sin foto (' + missing.length + '): ' + missing.join(', ');
    await enqueue(jid, () => sock.sendMessage(jid, { text }));
  },
});
