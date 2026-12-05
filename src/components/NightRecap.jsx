import { useState } from 'react';
import Avatar, { presetSrc } from './Avatar.jsx';

/* End-of-night awards, worked out by the server from every game played in this room. */
export default function NightRecap({ ctx }) {
  const { view, players, me, nameOf, avatarOf } = ctx;
  const awards = view.awards || [];
  const [saving, setSaving] = useState('');
  const games = view.room.gamesPlayed;
  const names = (ids) => ids.map((id) => (id === me.id ? 'You' : nameOf(id))).join(' & ');
  const detail = (a) => (a.id === 'speed' ? (a.value / 1000).toFixed(1) + 's per clue' : a.value + '×');

  const saveImage = async () => {
    setSaving('Making your picture…');
    try {
      const blob = await drawRecap({ view, players, awards, nameOf, avatarOf });
      const file = new File([blob], 'purrjury-night-recap.png', { type: 'image/png' });
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        try { await navigator.share({ files: [file], title: 'PURRJURY night recap' }); setSaving(''); return; }
        catch (e) { if (e && e.name === 'AbortError') { setSaving(''); return; } }
      }
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url; a.download = 'purrjury-night-recap.png';
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 2000);
      setSaving('Saved!');
      setTimeout(() => setSaving(''), 1600);
    } catch {
      setSaving("Couldn't make the picture here.");
    }
  };

  return (
    <div className="card stack recap-card" style={{ gap: 10 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 8 }}>
        <div style={{ fontWeight: 800, fontSize: 18 }}>🏆 Night awards</div>
        <div className="caption">{games} game{games === 1 ? '' : 's'} so far</div>
      </div>
      {awards.length === 0 && <div className="muted" style={{ fontSize: 14 }}>Play a game to start earning awards.</div>}
      {awards.map((a) => (
        <div key={a.id} className="award-row">
          <span className="award-emoji" aria-hidden="true">{a.emoji}</span>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontWeight: 800, fontSize: 15 }}>{a.title}</div>
            <div className="caption">{a.desc}</div>
          </div>
          <div className="award-winner">
            <span className="award-avatars">{a.playerIds.slice(0, 3).map((id) => <Avatar key={id} config={avatarOf(id)} size={30} label={nameOf(id) + "'s avatar"} />)}</span>
            <span className="award-name" style={a.playerIds.includes(me.id) ? { color: 'var(--accent)' } : null}>{names(a.playerIds)}</span>
            <span className="caption">{detail(a)}</span>
          </div>
        </div>
      ))}
      {awards.length > 0 && (
        <button type="button" className="btn-secondary" onClick={saveImage} disabled={saving === 'Making your picture…'}
          style={{ alignSelf: 'center', background: 'var(--yellow)' }}>
          {saving || '📸 Save recap picture'}
        </button>
      )}
    </div>
  );
}

/* ---------- the shareable picture (drawn on a canvas, 1080 × 1350) ---------- */
// Never wait forever: a picture or font that doesn't load just gets left out.
const within = (p, ms, fallback) => Promise.race([p, new Promise((res) => setTimeout(() => res(fallback), ms))]);
const loadImg = (src) => within(new Promise((res) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => res(null); i.src = src; }), 2500, null);

async function drawRecap({ view, players, awards, nameOf, avatarOf }) {
  await within(document.fonts ? document.fonts.ready : Promise.resolve(), 1500);
  const W = 1080; const H = 1350;
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const x = c.getContext('2d');
  const font = (w, s) => `${w} ${s}px 'Bricolage Grotesque', system-ui, sans-serif`;

  const bg = x.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, '#2b2547'); bg.addColorStop(1, '#1d1830');
  x.fillStyle = bg; x.fillRect(0, 0, W, H);
  x.fillStyle = 'rgba(255,255,255,0.06)';
  for (let yy = 20; yy < H; yy += 36) for (let xx = 20; xx < W; xx += 36) { x.beginPath(); x.arc(xx, yy, 2, 0, Math.PI * 2); x.fill(); }

  x.textAlign = 'center';
  x.fillStyle = '#fdf6e3'; x.font = font(800, 64); x.fillText('PURR', W / 2 - 78, 120);
  x.fillStyle = '#ff6b5b'; x.fillText('JURY', W / 2 + 92, 120);
  x.fillStyle = '#ffc94d'; x.font = `700 48px Caveat, cursive`; x.fillText('night recap · ' + view.room.name, W / 2, 190);
  x.fillStyle = '#c9c2e6'; x.font = font(700, 30);
  x.fillText(view.room.gamesPlayed + ' game' + (view.room.gamesPlayed === 1 ? '' : 's') + ' played', W / 2, 240);

  const imgs = {};
  await Promise.all(players.map(async (p) => { const av = avatarOf(p.id); if (av && av.preset) imgs[p.id] = await loadImg(presetSrc(av.preset)); }));
  const drawAv = (id, cx, cy, r) => {
    x.save(); x.beginPath(); x.arc(cx, cy, r, 0, Math.PI * 2); x.closePath();
    x.fillStyle = '#15112a'; x.fill(); x.clip();
    if (imgs[id]) x.drawImage(imgs[id], cx - r, cy - r, r * 2, r * 2);
    x.restore();
  };
  const round = (rx, ry, rw, rh, r) => { x.beginPath(); x.moveTo(rx + r, ry); x.arcTo(rx + rw, ry, rx + rw, ry + rh, r); x.arcTo(rx + rw, ry + rh, rx, ry + rh, r); x.arcTo(rx, ry + rh, rx, ry, r); x.arcTo(rx, ry, rx + rw, ry, r); x.closePath(); };

  let y = 290;
  const rows = awards.slice(0, 6);
  const rowH = rows.length > 4 ? 118 : 136;
  for (const a of rows) {
    round(60, y, W - 120, rowH - 16, 28); x.fillStyle = '#15112a'; x.fill();
    x.textAlign = 'left';
    x.font = font(700, 54); x.fillText(a.emoji, 90, y + rowH / 2 + 8);
    x.fillStyle = '#ffc94d'; x.font = font(800, 36); x.fillText(a.title, 175, y + 50);
    x.fillStyle = '#fdf6e3'; x.font = font(700, 30);
    const who = a.playerIds.map(nameOf).join(' & ');
    x.fillText(who.length > 26 ? who.slice(0, 25) + '…' : who, 175, y + 92);
    a.playerIds.slice(0, 2).forEach((id, i) => drawAv(id, W - 120 - i * 70, y + (rowH - 16) / 2, 40));
    x.fillStyle = '#fdf6e3';
    y += rowH;
  }

  // top of the leaderboard
  const scores = view.scores || {};
  const top = [...players].sort((a, b) => (scores[b.id] || 0) - (scores[a.id] || 0)).slice(0, 3);
  y = Math.max(y + 20, H - 300);
  x.textAlign = 'center'; x.fillStyle = '#c9c2e6'; x.font = font(800, 28); x.fillText('TOP OF THE LEADERBOARD', W / 2, y);
  const medals = ['🥇', '🥈', '🥉'];
  top.forEach((p, i) => {
    const cx = W / 2 + (i - (top.length - 1) / 2) * 300;
    drawAv(p.id, cx, y + 95, 56);
    x.font = font(700, 40); x.fillText(medals[i], cx + 48, y + 60);
    x.fillStyle = '#fdf6e3'; x.font = font(800, 30); x.fillText(p.name, cx, y + 190);
    x.fillStyle = '#ff6b5b'; x.font = font(800, 28); x.fillText((scores[p.id] || 0) + ((scores[p.id] || 0) === 1 ? ' pt' : ' pts'), cx, y + 228);
    x.fillStyle = '#c9c2e6';
  });

  return within(new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error('no image'))), 'image/png')), 8000, null)
    .then((b) => { if (!b) throw new Error('no image'); return b; });
}
