/* Where rooms are saved so a restart or redeploy doesn't wipe running games.
   - REDIS_URL set: Redis / Valkey (Render Key Value, Upstash, ...)
   - PURRJURY_STORE_FILE set: one JSON file (local dev and tests)
   - neither: memory only, like before
   Each saved entry is { room, sessions: { token: playerId } }. */
import fs from 'node:fs/promises';

const ROOM_TTL_S = 6 * 60 * 60; // a saved room is dropped after 6 hours without changes
const PREFIX = 'purrjury:room:';

function redisStore(url) {
  let client = null;
  const ready = (async () => {
    const { createClient } = await import('redis');
    client = createClient({ url, socket: { reconnectStrategy: (n) => Math.min(n * 200, 5000) } });
    client.on('error', (err) => console.error('Redis:', err.message));
    await client.connect();
  })();
  return {
    kind: 'redis',
    async loadAll() {
      await ready;
      const out = [];
      for await (const keys of client.scanIterator({ MATCH: PREFIX + '*', COUNT: 100 })) {
        for (const key of [].concat(keys)) {
          const raw = await client.get(key);
          if (raw) { try { out.push(JSON.parse(raw)); } catch { /* skip a broken entry */ } }
        }
      }
      return out;
    },
    // While Redis is unreachable, skip saving instead of queueing forever; the game keeps running.
    async save(code, entry) { if (client && client.isReady) await client.set(PREFIX + code, JSON.stringify(entry), { EX: ROOM_TTL_S }); },
    async remove(code) { if (client && client.isReady) await client.del(PREFIX + code); },
    async close() { try { if (client && client.isReady) await client.quit(); } catch { /* already closed */ } },
  };
}

function fileStore(file) {
  let data = null;
  let writing = Promise.resolve();
  const load = async () => {
    if (data) return data;
    try { data = JSON.parse(await fs.readFile(file, 'utf8')); } catch { data = {}; }
    return data;
  };
  const flush = () => {
    writing = writing.then(() => fs.writeFile(file, JSON.stringify(data))).catch((e) => console.error('Store:', e.message));
    return writing;
  };
  return {
    kind: 'file',
    async loadAll() { return Object.values(await load()); },
    async save(code, entry) { await load(); data[code] = entry; await flush(); },
    async remove(code) { await load(); delete data[code]; await flush(); },
    async close() { await writing; },
  };
}

export function createStore(env = process.env) {
  if (env.REDIS_URL) return redisStore(env.REDIS_URL);
  if (env.PURRJURY_STORE_FILE) return fileStore(env.PURRJURY_STORE_FILE);
  return null;
}
