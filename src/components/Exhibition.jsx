import { useState } from 'react';
import Avatar from './Avatar.jsx';
import Drawing, { PALETTE, BRUSHES, PAPER } from './Drawing.jsx';
import { cachedDrawing } from '../drawings.js';

/* The night's drawing exhibition: every drawing of this game on one board, shown on the results
   screen, and saved as one PNG to keep. */

const FONT = "'Bricolage Grotesque', system-ui, sans-serif";

function drawStrokes(cx, data, x, y, size) {
  const k = size / 1000;
  cx.save();
  cx.beginPath(); cx.rect(x, y, size, size); cx.clip();
  cx.lineCap = 'round'; cx.lineJoin = 'round';
  for (const [c, w, ...pts] of data.s) {
    cx.strokeStyle = PALETTE[c] || PALETTE[0];
    cx.lineWidth = (BRUSHES[w] || BRUSHES[1]) * k;
    cx.beginPath();
    cx.moveTo(x + pts[0] * k, y + pts[1] * k);
    if (pts.length === 2) cx.lineTo(x + pts[0] * k + 0.1, y + pts[1] * k);
    for (let i = 2; i < pts.length; i += 2) cx.lineTo(x + pts[i] * k, y + pts[i + 1] * k);
    cx.stroke();
  }
  cx.restore();
}

const fit = (cx, text, max) => {
  if (cx.measureText(text).width <= max) return text;
  let t = text;
  while (t.length > 1 && cx.measureText(t + '…').width > max) t = t.slice(0, -1);
  return t + '…';
};

/* Builds the board as a PNG blob. */
async function boardImage({ items, roomName, results, nameOf }) {
  if (document.fonts && document.fonts.ready) await document.fonts.ready;
  const n = items.length;
  const cols = n <= 4 ? Math.min(n, 2) : n <= 9 ? 3 : 4;
  const rows = Math.ceil(n / cols);
  const tile = 340, gap = 36, pad = 56, head = 190, label = 64, foot = 70;
  const W = pad * 2 + cols * tile + (cols - 1) * gap;
  const H = head + rows * (tile + label) + (rows - 1) * gap + foot;
  const scale = 2;
  const canvas = document.createElement('canvas');
  canvas.width = W * scale; canvas.height = H * scale;
  const cx = canvas.getContext('2d');
  cx.scale(scale, scale);

  // the page: night purple with polka dots
  cx.fillStyle = '#2b2547'; cx.fillRect(0, 0, W, H);
  cx.fillStyle = 'rgba(255,255,255,0.07)';
  for (let y = 12; y < H; y += 24) for (let x = 12; x < W; x += 24) { cx.beginPath(); cx.arc(x, y, 1.6, 0, Math.PI * 2); cx.fill(); }

  // title
  cx.textAlign = 'center'; cx.textBaseline = 'alphabetic';
  cx.fillStyle = '#ff6b5b'; cx.font = '800 22px ' + FONT;
  cx.fillText('🐾 PURRJURY · ' + roomName, W / 2, 58);
  cx.fillStyle = '#fdf6e3'; cx.font = '800 46px ' + FONT;
  cx.fillText('The drawing exhibition', W / 2, 112);
  cx.font = '700 20px ' + FONT; cx.fillStyle = '#c9c2e6';
  cx.fillText(fit(cx, 'Everyone drew “' + results.majority + '” · the Undercover drew “' + results.undercover + '”', W - pad * 2), W / 2, 150);

  items.forEach((c, i) => {
    const col = i % cols, row = Math.floor(i / cols);
    // centre a short last row
    const inRow = row === rows - 1 ? n - row * cols : cols;
    const offset = ((cols - inRow) * (tile + gap)) / 2;
    const x = pad + offset + col * (tile + gap);
    const y = head + row * (tile + label + gap);
    const tilt = (i % 2 ? 1.2 : -1) * Math.PI / 180;
    cx.save();
    cx.translate(x + tile / 2, y + tile / 2); cx.rotate(tilt); cx.translate(-tile / 2, -tile / 2);
    cx.fillStyle = '#0e0b1c'; roundRect(cx, -2, 4, tile + 4, tile + 4, 18); cx.fill();         // shadow
    cx.fillStyle = 'rgba(14,11,28,0.85)'; roundRect(cx, -5, -5, tile + 10, tile + 10, 18); cx.fill(); // frame
    cx.fillStyle = PAPER; roundRect(cx, 0, 0, tile, tile, 13); cx.fill();
    const data = c.missed ? null : cachedDrawing(c.drawId);
    if (data) drawStrokes(cx, data, 0, 0, tile);
    else { cx.fillStyle = '#8a7f6a'; cx.font = '800 22px ' + FONT; cx.textAlign = 'center'; cx.fillText('no drawing ⏰', tile / 2, tile / 2); }
    cx.restore();

    const uc = results.undercoverIds.includes(c.playerId);
    cx.textAlign = 'center';
    cx.font = '800 22px ' + FONT; cx.fillStyle = uc ? '#ff6b5b' : '#fdf6e3';
    cx.fillText(fit(cx, (uc ? '🕵️ ' : '') + nameOf(c.playerId), tile), x + tile / 2, y + tile + 36);
    cx.font = '700 15px ' + FONT; cx.fillStyle = '#8d85b3';
    cx.fillText('Round ' + c.round + (uc ? ' · Undercover' : ''), x + tile / 2, y + tile + 58);
  });

  cx.textAlign = 'center'; cx.font = '700 15px ' + FONT; cx.fillStyle = '#8d85b3';
  cx.fillText(new Date().toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' }) + ' · purr-fect memories', W / 2, H - 30);
  return new Promise((res) => canvas.toBlob(res, 'image/png'));
}

function roundRect(cx, x, y, w, h, r) {
  cx.beginPath();
  cx.moveTo(x + r, y); cx.arcTo(x + w, y, x + w, y + h, r); cx.arcTo(x + w, y + h, x, y + h, r);
  cx.arcTo(x, y + h, x, y, r); cx.arcTo(x, y, x + w, y, r); cx.closePath();
}

export default function Exhibition({ ctx }) {
  const { g, view, nameOf, avatarOf, labelOf, me } = ctx;
  const [saving, setSaving] = useState(false);
  const items = (g.clues || []).filter((c) => c.kind === 'draw');
  if (!items.length) return null;
  const r = g.results;
  const ucs = r.undercoverIds || [];

  const save = async () => {
    setSaving(true);
    try {
      const blob = await boardImage({ items, roomName: view.room.name, results: r, nameOf });
      const name = 'purrjury-' + view.room.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') + '-drawings.png';
      const file = new File([blob], name, { type: 'image/png' });
      // phones: the share sheet (Save Image, send to the group chat…); computers: a plain download
      const touch = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
      if (touch && navigator.canShare && navigator.canShare({ files: [file] })) {
        try { await navigator.share({ files: [file], title: 'PURRJURY drawings' }); return; } catch (e) { if (e && e.name === 'AbortError') return; }
      }
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 4000);
    } finally { setSaving(false); }
  };

  return (
    <div className="card stack exhibition" style={{ gap: 12 }}>
      <div>
        <div style={{ fontWeight: 800, fontSize: 17 }}>🖼️ The drawing exhibition</div>
        <div className="caption">Every drawing from this game. Save the board to keep the memories!</div>
      </div>
      <div className="gallery exhibition-board">
        {items.map((c, i) => {
          const uc = ucs.includes(c.playerId);
          return (
            <figure key={i} className={'gallery-card' + (c.playerId === me.id ? ' mine' : '') + (uc ? ' undercover' : '')}>
              <div className="gallery-frame"><Drawing id={c.drawId} missed={c.missed} size="100%" label={nameOf(c.playerId) + "'s drawing, round " + c.round} /></div>
              <figcaption className="gallery-name">
                <Avatar config={avatarOf(c.playerId)} size={26} label="" />
                <span className="ellipsis">{labelOf(c.playerId)}</span>
                <span className="exhibition-round">{uc ? '🕵️ ' : ''}R{c.round}</span>
              </figcaption>
            </figure>
          );
        })}
      </div>
      <button type="button" className="btn" style={{ background: 'var(--violet)' }} onClick={save} disabled={saving}>
        {saving ? 'Framing it…' : '⬇️ Save the board as an image'}
      </button>
    </div>
  );
}
