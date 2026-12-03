import { io } from 'socket.io-client';

/* Who this player is. Kept in localStorage so a player keeps their seat even if the phone's
   browser closes the tab, or they reopen the game link in a new tab.
   (Two tabs in the same browser are the same player; use another browser to test as two people.) */
const KEY = 'purrjury.token';
let token = sessionStorage.getItem(KEY) || localStorage.getItem(KEY);
if (!token) {
  token = (crypto.randomUUID ? crypto.randomUUID() : Math.random().toString(36).slice(2) + Date.now().toString(36));
}
localStorage.setItem(KEY, token);
sessionStorage.setItem(KEY, token);

export const socket = io({ auth: { token } });

/* Phones pause pages in the background. Reconnect right away when the player comes back,
   instead of waiting for the next automatic retry. */
const wake = () => { if (document.visibilityState === 'visible' && !socket.connected) socket.connect(); };
document.addEventListener('visibilitychange', wake);
window.addEventListener('pageshow', wake);
window.addEventListener('online', wake);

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
