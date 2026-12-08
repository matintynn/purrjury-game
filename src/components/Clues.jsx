import { ClueContent } from './ClueReactions.jsx';

/* One line of a player's clues: “clue one” · a little drawing · ❓ “an answer” */
export function ClueLine({ clues, style }) {
  const list = (clues || []).filter((c) => !c.missed);
  if (!list.length) return null;
  return (
    <div className="clue-line" style={{ fontSize: 12, fontWeight: 700, lineHeight: 1.35, overflowWrap: 'anywhere', ...style }}>
      {list.map((c, i) => (
        <span key={i} className="clue-line-item">{i > 0 && c.kind !== 'draw' && list[i - 1].kind !== 'draw' && ' · '}<ClueContent c={c} size={34} /></span>
      ))}
    </div>
  );
}
