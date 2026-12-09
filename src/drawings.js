import { useEffect, useState } from 'react';
import { socket } from './socket.js';

/* Drawings aren't in every state update (they'd make each one heavy): a phone asks the server for
   the ones it needs, once they're revealed, and keeps them here. Requests made in the same moment
   are sent together. */
const cache = new Map();   // drawId -> drawing
const waiting = new Set(); // drawIds asked for, not here yet
const subs = new Set();
let queued = null;

function flush() {
  const ids = [...queued];
  queued = null;
  socket.emit('drawings:get', { ids }, (res) => {
    const got = (res && res.drawings) || {};
    for (const id of ids) { waiting.delete(id); if (got[id]) cache.set(id, got[id]); }
    subs.forEach((fn) => fn());
  });
}
function request(id) {
  if (!id || cache.has(id) || waiting.has(id)) return;
  waiting.add(id);
  if (!queued) { queued = new Set(); setTimeout(flush, 30); }
  queued.add(id);
}

export function useDrawing(id) {
  const [, bump] = useState(0);
  useEffect(() => {
    const fn = () => bump((n) => n + 1);
    subs.add(fn);
    return () => subs.delete(fn);
  }, []);
  useEffect(() => { request(id); }, [id]);
  return id ? cache.get(id) || null : null;
}

/* A drawing already fetched (or null), for building the download image. */
export const cachedDrawing = (id) => cache.get(id) || null;
