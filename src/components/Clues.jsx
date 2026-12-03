/* One line of a player's typed clues: “clue one” · “clue two” */
export function ClueLine({ clues, style }) {
  if (!clues || !clues.length) return null;
  return (
    <div style={{ fontSize: 12, fontWeight: 700, lineHeight: 1.35, overflowWrap: 'anywhere', ...style }}>
      {clues.map((c, i) => (
        <span key={i}>{i > 0 && ' · '}“{c}”</span>
      ))}
    </div>
  );
}
