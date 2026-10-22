import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

const DIR = path.join(os.tmpdir(), 'toonix-cache');
const mem = new Map();

const fileFor = (key) => path.join(DIR, key.replace(/[^a-z0-9_.-]/gi, '_').slice(0, 120) + '.json');

export async function get(key, disk = false) {
  const hit = mem.get(key);
  if (hit && hit.exp > Date.now()) return hit.val;
  if (!disk) return null;
  try {
    const obj = JSON.parse(await fs.readFile(fileFor(key), 'utf8'));
    if (obj.exp > Date.now()) {
      mem.set(key, obj);
      return obj.val;
    }
  } catch {}
  return null;
}

export async function put(key, val, ttl, disk = false) {
  const entry = { exp: Date.now() + ttl, val };
  mem.set(key, entry);
  if (disk) {
    try {
      await fs.mkdir(DIR, { recursive: true });
      await fs.writeFile(fileFor(key), JSON.stringify(entry));
    } catch {}
  }
  return val;
}

export async function getOrSet(key, ttl, fn, disk = false) {
  const hit = await get(key, disk);
  if (hit !== null) return hit;
  return await put(key, await fn(), ttl, disk);
}
