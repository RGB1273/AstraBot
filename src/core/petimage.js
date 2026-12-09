import fs from 'node:fs';
import path from 'node:path';
import { log } from '../infra/logger.js';

const dir = path.join(process.cwd(), 'data', 'pets');
const UA = 'AstraBot/0.1 (WhatsApp bot; contacto: dueno del bot)';
const headers = { 'User-Agent': UA, 'Api-User-Agent': UA };

async function getJson(url) {
  const res = await fetch(url, { headers, signal: AbortSignal.timeout(10000) });
  if (!res.ok) return null;
  return res.json();
}

async function getBytes(url) {
  const res = await fetch(url, { headers, signal: AbortSignal.timeout(15000) });
  if (!res.ok) return null;
  const type = res.headers.get('content-type') || '';
  if (!type.startsWith('image/') || type.includes('svg')) return null;
  return Buffer.from(await res.arrayBuffer());
}

async function imageFromTitle(title) {
  const api = 'https://en.wikipedia.org/api/rest_v1/page/summary/' + encodeURIComponent(title);
  const data = await getJson(api);
  const thumb = data?.thumbnail;
  if (!thumb?.source) return null;
  const marker = '/' + thumb.width + 'px-';
  if (thumb.width && thumb.width < 500 && thumb.source.includes(marker)) {
    const bigger = await getBytes(thumb.source.split(marker).join('/500px-')).catch(() => null);
    if (bigger) return bigger;
  }
  return getBytes(thumb.source);
}

async function searchTitle(query) {
  const url = 'https://en.wikipedia.org/w/rest.php/v1/search/title?limit=1&q=' + encodeURIComponent(query);
  const data = await getJson(url);
  return data?.pages?.[0]?.key || null;
}

export async function getPetImage(pet) {
  const file = path.join(dir, pet.id + '.jpg');
  try {
    if (fs.existsSync(file)) return fs.readFileSync(file);
  } catch {}
  try {
    let buf = await imageFromTitle(pet.wiki);
    if (!buf) {
      const key = await searchTitle(pet.wiki);
      if (key) buf = await imageFromTitle(key);
    }
    if (!buf) return null;
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(file, buf);
    return buf;
  } catch (err) {
    log.warn({ err: String(err), pet: pet.id }, 'no pude bajar la foto');
    return null;
  }
}

export async function warmCache(pets) {
  const missing = [];
  for (const pet of pets) {
    const buf = await getPetImage(pet);
    if (!buf) missing.push(pet.name);
    await new Promise((r) => setTimeout(r, 300));
  }
  return missing;
}
