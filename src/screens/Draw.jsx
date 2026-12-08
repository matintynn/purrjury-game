import Avatar from '../components/Avatar.jsx';
import DrawPad from '../components/DrawPad.jsx';
import Drawing from '../components/Drawing.jsx';
import { RoundHeader, DoneStrip, WordPeek, ReactionRow, NextRoundButton } from '../components/RoundBits.jsx';

/* Draw round: everyone draws their word at once, on a clock. Then every drawing is shown together. */
export default function Draw({ ctx }) {
  const { g, me, act, busy, error, labelOf, nameOf } = ctx;
  const done = (g.submittedIds || []).includes(me.id);

  if (g.phase === 'show') {
    const shown = g.clues.map((c, index) => ({ ...c, index })).filter((c) => c.round === g.round && c.kind === 'draw');
    return (
      <div className="fade stack">
        <RoundHeader ctx={ctx} title="The gallery 🖼️" sub="Whose drawing doesn't quite fit? Tag it 🕵️ sus!" />
        <div className="gallery">
          {shown.map((c) => (
            <figure key={c.index} className={'gallery-card' + (c.playerId === me.id ? ' mine' : '')}>
              <div className="gallery-frame"><Drawing id={c.drawId} missed={c.missed} size="100%" label={nameOf(c.playerId) + "'s drawing"} /></div>
              <figcaption className="gallery-name">
                <Avatar config={ctx.avatarOf(c.playerId)} size={26} label="" />
                <span className="ellipsis">{labelOf(c.playerId)}</span>
              </figcaption>
              <ReactionRow ctx={ctx} index={c.index} ownerId={c.playerId} />
            </figure>
          ))}
        </div>
        <NextRoundButton ctx={ctx} />
      </div>
    );
  }

  return (
    <div className="fade stack">
      <RoundHeader ctx={ctx} title={done ? 'Drawing sent! 🎨' : 'Draw your word!'}
        sub={done ? 'Waiting for the others to finish…' : "Everyone draws at the same time. No letters or numbers, and don't make it too easy!"}>
        {!done && <WordPeek ctx={ctx} />}
      </RoundHeader>
      {!done && (
        <div className="card">
          <DrawPad busy={busy} onSubmit={(drawing) => act('draw:submit', { drawing })} />
          {error && <div role="alert" className="error" style={{ marginTop: 10 }}>{error}</div>}
        </div>
      )}
      <DoneStrip ctx={ctx} />
    </div>
  );
}
