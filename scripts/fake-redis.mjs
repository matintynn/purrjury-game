/* A tiny in-memory Redis stand-in for tests: speaks enough of the Redis protocol (RESP)
   for the commands server/store.js uses (SET with EX, GET, DEL, SCAN, PING, QUIT). */
import net from 'node:net';

export async function startFakeRedis() {
  const data = new Map();    // key -> value
  const expires = new Map(); // key -> unix ms
  const alive = (k) => {
    if (expires.has(k) && expires.get(k) <= Date.now()) { data.delete(k); expires.delete(k); }
    return data.has(k);
  };
  const bulk = (v) => (v === null || v === undefined ? '$-1\r\n' : `$${Buffer.byteLength(v)}\r\n${v}\r\n`);
  const arr = (items) => `*${items.length}\r\n` + items.join('');
  const glob = (pattern) => new RegExp('^' + pattern.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\?/g, '.') + '$');

  function run(args) {
    const cmd = String(args[0] || '').toUpperCase();
    switch (cmd) {
      case 'PING': return '+PONG\r\n';
      case 'SET': {
        const [, k, v, ...opts] = args;
        data.set(k, v);
        expires.delete(k);
        for (let i = 0; i < opts.length; i++) {
          if (String(opts[i]).toUpperCase() === 'EX') expires.set(k, Date.now() + Number(opts[i + 1]) * 1000);
        }
        return '+OK\r\n';
      }
      case 'GET': return bulk(alive(args[1]) ? data.get(args[1]) : null);
      case 'DEL': { let n = 0; for (const k of args.slice(1)) if (alive(k)) { data.delete(k); expires.delete(k); n++; } return `:${n}\r\n`; }
      case 'SCAN': {
        let match = '*';
        for (let i = 2; i < args.length; i++) if (String(args[i]).toUpperCase() === 'MATCH') match = args[i + 1];
        const re = glob(match);
        const keys = [...data.keys()].filter((k) => alive(k) && re.test(k));
        return arr([bulk('0'), arr(keys.map(bulk))]);
      }
      default: return '+OK\r\n'; // CLIENT SETINFO, SELECT, QUIT, ...
    }
  }

  /* Parse RESP arrays of bulk strings from a byte buffer; returns [commands, rest]. */
  function parse(buf) {
    const cmds = [];
    let pos = 0;
    for (;;) {
      if (pos >= buf.length || buf[pos] !== 42 /* * */) break;
      const lineEnd = buf.indexOf('\r\n', pos);
      if (lineEnd < 0) break;
      const n = Number(buf.slice(pos + 1, lineEnd).toString());
      let p = lineEnd + 2;
      const args = [];
      let complete = true;
      for (let i = 0; i < n; i++) {
        const le = buf.indexOf('\r\n', p);
        if (le < 0) { complete = false; break; }
        const len = Number(buf.slice(p + 1, le).toString());
        if (buf.length < le + 2 + len + 2) { complete = false; break; }
        args.push(buf.slice(le + 2, le + 2 + len).toString());
        p = le + 2 + len + 2;
      }
      if (!complete) break;
      cmds.push(args);
      pos = p;
    }
    return [cmds, buf.slice(pos)];
  }

  const conns = new Set();
  const server = net.createServer((sock) => {
    conns.add(sock);
    sock.on('close', () => conns.delete(sock));
    let pending = Buffer.alloc(0);
    sock.on('data', (chunk) => {
      pending = Buffer.concat([pending, chunk]);
      const [cmds, rest] = parse(pending);
      pending = rest;
      for (const args of cmds) {
        sock.write(run(args));
        if (String(args[0]).toUpperCase() === 'QUIT') sock.end();
      }
    });
    sock.on('error', () => {});
  });
  await new Promise((res) => server.listen(0, '127.0.0.1', res));
  return {
    port: server.address().port,
    keys: () => { [...data.keys()].forEach(alive); return data.keys(); },
    ttl: (k) => (expires.has(k) ? Math.round((expires.get(k) - Date.now()) / 1000) : -1),
    close: () => new Promise((res) => { conns.forEach((c) => c.destroy()); server.close(res); }),
  };
}
