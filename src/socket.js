import { io } from 'socket.io-client';

/* One token per browser tab, so each tab is its own player (handy for desktop testing).
   It survives a reload, so a player who refreshes keeps their seat. */
const KEY = 'purrjury.token';
let token = sessionStorage.getItem(KEY);
if (!token) {
  token = (crypto.randomUUID ? crypto.randomUUID() : Math.random().toString(36).slice(2) + Date.now().toString(36));
  sessionStorage.setItem(KEY, token);
}

export const socket = io({ auth: { token } });

/* Send an action; resolves to { ok } or { error }. */
export const send = (event, payload = {}) =>
  new Promise((resolve) => {
    socket.timeout(8000).emit(event, payload, (err, res) => {
      resolve(err ? { error: 'The server did not answer. Check your connection.' } : res);
    });
  });

/* Keep the latest server state, so a message that lands before React subscribes is not lost.
   undefined = not heard from the server yet, null = not in a room. */
let latest;
const listeners = new Set();
socket.on('state', (s) => { latest = s; listeners.forEach((fn) => fn(s)); });
export const getState = () => latest;
export const subscribe = (fn) => { listeners.add(fn); return () => listeners.delete(fn); };
