import fs from 'node:fs';
import { PETS, RARITY } from '../src/data/pets.js';
import { formatMoney } from '../src/core/money.js';

const list = PETS.map((p, i) => ({
  id: p.id,
  number: i + 1,
  name: p.name,
  emoji: p.emoji,
  en: p.wiki,
  rarity: p.rarity,
  rarityName: RARITY[p.rarity].name,
  order: RARITY[p.rarity].order,
  price: formatMoney(p.price),
  boost: p.boost,
}));

fs.writeFileSync('tools/pets.json', JSON.stringify(list, null, 1));
console.log('Exportadas ' + list.length + ' mascotas a tools/pets.json');
process.exit(0);
