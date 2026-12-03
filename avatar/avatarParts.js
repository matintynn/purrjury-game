/* PURRJURY avatar engine (no React). Mirrors project/Avatar.dc.html and Character.dc.html. Keep in sync. */
export const INK = '#1d1830';
export const COLORS = {
  skin: { peach: '#ffc6ad', tan: '#e3a27f', brown: '#a8643f', deep: '#6b3a26' },
  hair: { brown: '#3b2416', black: '#1d1830', ginger: '#c8912f', red: '#b5452f' },
};
export const DEFAULT_AVATAR = {
  face: 'circle', skin: 'peach', eyes: 'big', brows: 'soft', nose: 'button', mouth: 'smile',
  hair: 'bald', hairColor: 'brown', accessory: 'none',
};
export const rr = (x, y, w, h, r) =>
  `M${x + r} ${y}H${x + w - r}A${r} ${r} 0 0 1 ${x + w} ${y + r}V${y + h - r}A${r} ${r} 0 0 1 ${x + w - r} ${y + h}H${x + r}A${r} ${r} 0 0 1 ${x} ${y + h - r}V${y + r}A${r} ${r} 0 0 1 ${x + r} ${y}Z`;
export const ell = (cx, cy, rx, ry) =>
  `M${cx - rx} ${cy}a${rx} ${ry} 0 1 0 ${2 * rx} 0a${rx} ${ry} 0 1 0 ${-2 * rx} 0Z`;
export const layer = (d, fill = 'none', stroke = 'none', width = 0) => ({ d, fill, stroke, width });

export const FACES = {
  circle: { d: ell(100, 90, 50, 50), hw: 50, ear: { x: 30, y: 52 } },
  oval: { d: ell(100, 90, 42, 58), hw: 42, ear: { x: 25, y: 50 } },
  square: { d: rr(52, 40, 96, 100, 16), hw: 48, ear: { x: 29, y: 46 } },
  rectangle: { d: rr(62, 34, 76, 116, 22), hw: 38, ear: { x: 23, y: 40 } },
  triangle: { d: 'M100 34Q106 34 110 40L150 128Q156 142 142 142L58 142Q44 142 50 128L90 40Q94 34 100 34Z', hw: 34, ear: { x: 20, y: 78 } },
};
export const EYES = {
  big: () => [
    layer(ell(80, 96, 13, 13), '#ffffff', INK, 3),
    layer(ell(120, 96, 13, 13), '#ffffff', INK, 3),
    layer(ell(82, 99, 6, 6), INK),
    layer(ell(122, 99, 6, 6), INK),
  ],
  dots: () => [layer(ell(80, 96, 5, 5), INK), layer(ell(120, 96, 5, 5), INK)],
  sleepy: () => [layer('M68 96Q80 104 92 96', 'none', INK, 4), layer('M108 96Q120 104 132 96', 'none', INK, 4)],
  happy: () => [layer('M68 100Q80 86 92 100', 'none', INK, 4), layer('M108 100Q120 86 132 100', 'none', INK, 4)],
  wink: () => [
    layer(ell(80, 96, 13, 13), '#ffffff', INK, 3),
    layer(ell(82, 99, 6, 6), INK),
    layer('M108 98Q120 106 132 98', 'none', INK, 4),
  ],
};
export const BROWS = {
  soft: () => [layer('M70 78Q80 72 90 78', 'none', INK, 4), layer('M110 78Q120 72 130 78', 'none', INK, 4)],
  angry: () => [layer('M70 72L90 82', 'none', INK, 4), layer('M130 72L110 82', 'none', INK, 4)],
};
export const NOSE = {
  button: () => [layer(ell(100, 116, 5, 5), '#7a4530')],
  pig: () => [layer(ell(100, 116, 9, 7), '#f2a7b5', INK, 2), layer(ell(96, 117, 1.6, 1.6), INK), layer(ell(104, 117, 1.6, 1.6), INK)],
  point: () => [layer('M94 108L106 108L100 120Z', '#7a4530')],
  hook: () => [layer('M96 106Q110 116 98 124', 'none', INK, 3)],
  none: () => [],
};
export const MOUTH = {
  smile: () => [layer('M84 130Q100 144 116 130', 'none', INK, 4)],
  grin: () => [layer('M82 126Q100 152 118 126Z', '#7a1f2b', INK, 3)],
  pout: () => [layer('M84 132Q100 124 116 132Q100 142 84 132Z', '#d9637a', INK, 3)],
  tongue: () => [layer(ell(100, 140, 7, 6), '#f49ab0', INK, 2), layer('M84 130Q100 144 116 130', 'none', INK, 4)],
  wavy: () => [layer('M80 130Q86 122 92 130T104 130T116 130T124 130', 'none', INK, 4)],
  cat: () => [layer('M86 128Q93 138 100 130Q107 138 114 128', 'none', INK, 3)],
};
export const HAIR = {
  bald: () => [],
  curly: ({ hair }) => [layer(
    ell(56, 50, 14, 14) + ell(78, 30, 18, 18) + ell(100, 24, 18, 18) + ell(122, 30, 18, 18) + ell(144, 50, 14, 14) + ell(100, 60, 50, 24),
    hair)],
  bob: ({ hair }) => [layer('M42 150C34 60 40 26 100 22C160 26 166 60 158 150L146 150C146 110 146 90 140 80Q100 56 60 80C54 90 54 110 54 150Z', hair)],
  buns: ({ hair }) => [layer(ell(50, 40, 22, 22) + ell(150, 40, 22, 22) + 'M48 60C42 20 158 20 152 60Q100 48 48 60Z', hair)],
};
export const CAP = (fill) => layer('M44 74C38 22 162 22 156 74Q100 62 44 74Z', fill, INK, 3);
export const HATS = {
  none: () => [],
  chick: () => [layer('M96 28Q100 8 116 14Q108 22 106 30Z', '#ffd34e', INK, 3), CAP('#ffd34e'), layer('M95 66L105 66L100 74Z', '#ff8a3d')],
  koala: () => [layer(ell(52, 44, 16, 16), '#7f9fc4', INK, 3), layer(ell(148, 44, 16, 16), '#7f9fc4', INK, 3), CAP('#a9c7e3'), layer(ell(100, 64, 8, 6), INK)],
  panda: () => [layer('M50 62L44 18L84 40Z', '#c96b2c', INK, 3), layer('M150 62L156 18L116 40Z', '#c96b2c', INK, 3), CAP('#f29b57'), layer('M96 66L104 66L100 72Z', INK)],
  bunny: ({ skin, ear }) => [
    layer(ell(100 - ear.x, ear.y - 20, 12, 24), skin, INK, 3),
    layer(ell(100 - ear.x, ear.y - 20, 5, 16), '#f49ab0'),
    layer(ell(100 + ear.x, ear.y - 20, 12, 24), skin, INK, 3),
    layer(ell(100 + ear.x, ear.y - 20, 5, 16), '#f49ab0'),
  ],
  lion: () => [layer(ell(100, 44, 62, 30), '#e0533a', INK, 3), layer(ell(56, 26, 9, 9), '#f6c79a', INK, 2), layer(ell(144, 26, 9, 9), '#f6c79a', INK, 2), CAP('#f6c79a')],
  cat: () => [layer('M52 60L56 14L86 44Z', '#a88a72', INK, 3), layer('M148 60L144 14L114 44Z', '#a88a72', INK, 3), CAP('#a88a72'), layer('M96 46L100 60L104 46Z', '#6b5443')],
  tiger: () => [layer(ell(58, 40, 12, 12), '#f6b04a', INK, 3), layer(ell(142, 40, 12, 12), '#f6b04a', INK, 3), CAP('#f6b04a'),
    layer('M94 30L98 46', 'none', '#7a4a24', 4), layer('M106 30L102 46', 'none', '#7a4a24', 4), layer('M100 24L100 40', 'none', '#7a4a24', 4)],
  giraffe: () => [layer(ell(82, 20, 4, 10), '#8a5a33', INK, 2), layer(ell(118, 20, 4, 10), '#8a5a33', INK, 2),
    layer(ell(36, 52, 14, 8), '#ffd76b', INK, 3), layer(ell(164, 52, 14, 8), '#ffd76b', INK, 3), CAP('#ffd76b'),
    layer(ell(86, 50, 3, 3), '#c99144'), layer(ell(114, 44, 3, 3), '#c99144'), layer(ell(100, 30, 3, 3), '#c99144')],
  pig: () => [layer('M52 60L50 24L84 44Z', '#f7b3c6', INK, 3), layer('M148 60L150 24L116 44Z', '#f7b3c6', INK, 3), CAP('#f7b3c6'),
    layer(ell(100, 66, 10, 7), '#f48aa6', INK, 2), layer(ell(96, 66, 1.5, 1.5), INK), layer(ell(104, 66, 1.5, 1.5), INK)],
  bear: () => [layer(ell(54, 44, 14, 14), '#b07a4e', INK, 3), layer(ell(146, 44, 14, 14), '#b07a4e', INK, 3), CAP('#b07a4e'),
    layer(ell(100, 66, 12, 8), '#e8c29a'), layer(ell(100, 62, 4, 3), INK)],
  elephant: () => [layer(ell(38, 58, 26, 28), '#a9b0bb', INK, 3), layer(ell(162, 58, 26, 28), '#a9b0bb', INK, 3), CAP('#b9c0ca'),
    layer('M100 66Q90 86 104 98', 'none', '#b9c0ca', 9)],
  penguin: () => [CAP('#2b2b33'), layer(ell(100, 76, 30, 14), '#fdf6e3'), layer('M92 80L108 80L100 88Z', '#ffb703')],
};

export const pick = (table, key, c, ctx) => (table[c[key]] ?? table[DEFAULT_AVATAR[key]])(ctx);

export function buildAvatarLayers(config) {
  const c = { ...DEFAULT_AVATAR, ...(config || {}) };
  const face = FACES[c.face] ?? FACES[DEFAULT_AVATAR.face];
  const ctx = {
    skin: COLORS.skin[c.skin] ?? COLORS.skin.peach,
    hair: COLORS.hair[c.hairColor] ?? COLORS.hair.brown,
    ear: face.ear,
  };
  const layers = [layer(face.d, ctx.skin)];
  layers.push(layer(ell(100 - face.hw, 92, 11, 11), ctx.skin), layer(ell(100 + face.hw, 92, 11, 11), ctx.skin));
  layers.push(...pick(EYES, 'eyes', c, ctx), ...pick(BROWS, 'brows', c, ctx));
  layers.push(...pick(NOSE, 'nose', c, ctx), ...pick(MOUTH, 'mouth', c, ctx));
  layers.push(...pick(HAIR, 'hair', c, ctx));
  layers.push(...pick(HATS, 'accessory', c, ctx));
  return layers;
}
