// Heads use a voxel grid. The same blocks form the 3D mesh and the small
// orthographic portrait in the inspector. X points forward and Y points up.
const shirts = ['#7655ef', '#f26742', '#0aa694', '#e84187', '#3f80f1', '#f29b24', '#0089a9']
const hairstyles = [
  ['#2b2337', '#514266'],
  ['#492337', '#823e44'],
  ['#b34223', '#ed803b'],
  ['#1d2034', '#363c59'],
  ['#e99238', '#ffd070'],
  ['#733425', '#ab5940'],
  ['#613684', '#9656cc'],
  ['#d14d6f', '#ff8799'],
]
const faces = [
  ['#efaa79', '#c86b49'],
  ['#ffce9d', '#e28a60'],
  ['#9f593c', '#75382e'],
  ['#ffbc8f', '#d97856'],
  ['#bc744f', '#834636'],
  ['#ffd4ad', '#eb947f'],
]
export function look(id) {
  let seed = 5381
  for (const c of String(id)) seed = (Math.imul(seed, 33) ^ c.charCodeAt(0)) >>> 0
  // Diffuse adjacent desk numbers (supplied by some adapters).
  seed = Math.imul(seed ^ (seed >>> 16), 0x45d9f3b) >>> 0
  seed = Math.imul(seed ^ (seed >>> 16), 0x45d9f3b) >>> 0
  const [hair, shine] = hairstyles[(seed >>> 9) % hairstyles.length]
  const [skin, shade] = faces[(seed >>> 18) % faces.length]
  return {
    seed,
    coat: shirts[seed % shirts.length],
    hair,
    shine,
    skin,
    shade,
    style: (seed >>> 4) % 7,
    glasses: (seed >>> 21) % 4 === 0,
    phones: (seed >>> 15) % 4 !== 1,
  }
}

export function headBlocks({ style, skin, shade, hair, shine, coat, glasses, phones }) {
  const blocks = []
  const b = (color, x, y, z, w, h, d, blink = false) => blocks.push({ color, x, y, z, w, h, d, blink })
  const dark = '#211e32',
    white = '#fff4d9'
  // Jaw, face, cheeks and the back of the head.
  b(shade, 0, -1, 0, 8, 7, 9)
  b(skin, 0.5, -0.5, 0, 8, 6, 9.1)
  b(skin, 1.05, -3.9, 0, 7, 1, 7)
  b(hair, -3.1, 0.4, 0, 3, 7.2, 10)
  b(hair, -0.61, 2.4, 0, 10, 4, 10.1)
  b(hair, -0.45, 4.75, 0, 8, 1, 8)
  b(shine, 1, 5.28, -0.6, 4, 0.13, 3)
  b(shine, 3.3, 4.42, -2.25, 2, 0.22, 3)
  b(hair, -4.1, 0.3, 0, 1.2, 5, 8)
  const pos = (z, w, y, h, c = hair) => b(c, 4.56, y, z, 0.72, h, w)
  // Pixel fringe. Different silhouettes stay readable across the whole floor.
  if (style === 0) {
    pos(0, 10, 2.84, 2.4)
    pos(-3.5, 3, 1.27, 1.2)
    pos(1.6, 2, 1.42, 1.02)
    b(hair, 3.6, 4.6, -2, 3, 2, 5)
    b(shine, 4.9, 4, -2, 0.54, 1, 3)
    b(hair, 2.6, 5.5, -3.5, 2, 1.7, 2)
  } else if (style === 1 || style === 4) {
    b(hair, -3.62, -2.26, 0, 3.1, 5.5, 10.08)
    pos(0, 10, 3, 2.6)
    pos(3.6, 2.8, 1.9, 1.6)
    pos(-4.36, 1.26, 0.6, 3.1)
    if (style === 1) {
      b(hair, -2.35, 5.9, -0.4, 4, 2.7, 4.2)
      b(shine, -2.35, 7.34, -1.1, 2, 0.3, 2)
      b(coat, -2.23, 5.18, -0.46, 4.3, 0.74, 4.34)
    } else {
      b(hair, -5, -2.65, 0, 1.4, 4, 8)
      b(hair, -3.4, -5.25, 0, 2, 0.87, 8)
    }
  } else if (style === 2) {
    pos(-1.5, 7, 2.93, 2.7)
    pos(3.3, 3.4, 2.53, 3.5)
    b(hair, 3.3, 4.52, 2.18, 4, 2.2, 5)
    b(shine, 5.35, 4.03, 2.55, 0.32, 1.1, 3.2)
    b(hair, 1.52, 5.41, 2, 3.5, 1.7, 3)
  } else if (style === 3) {
    for (let i = 0; i < 5; i++) {
      const h = i % 2
      b(hair, 3.7, 3.15 + h * 0.63, -4.28 + 2.14 * i, 3.2, 3.2, 2.23)
      b(hair, -0.18, 4.49 + h * 0.67, -4 + 2 * i, 5.6, 2.02, 2.21)
    }
    b(shine, 3.73, 5.44, -2, 1.65, 0.26, 2)
  } else if (style === 5) {
    b(coat, 0, 4.05, 0, 10.52, 2.65, 10.82)
    b(coat, 0, 5.51, 0, 8.2, 1.09, 8.7)
    b(dark, 4.86, 2.86, 0, 4.3, 0.69, 10.85)
    b(coat, 5.14, 3.38, 0, 4.03, 0.38, 10.85)
    b(white, 5.42, 4.48, 0, 0.39, 1.41, 1.48)
  } else {
    b(hair, 3.24, 3.3, 0, 3.2, 3, 10.1)
    b(hair, 0.06, 5.14, 0, 6.8, 1.4, 7.5)
    pos(-1, 2, 1.45, 1.48)
    pos(3.6, 2.8, 1.3, 1.15)
    b(shine, 4.98, 3.64, -1.7, 0.24, 0.9, 3.1)
  }

  for (const s of [-1, 1]) {
    b(skin, -0.35, -1.2, 4.72 * s, 1.8, 2, 1.16)
    b(hair, 1.9, 0.21, 4.68 * s, 2, 2.4, 1.08)
    b(hair, -1.98, -0.65, 4.29 * s, 1.7, 3.15, 1.43)
    b(shine, -0.39, 4.19, 4.97 * s, 3.8, 0.6, 0.29)
    b(shine, 2.01, 3.38, 4.97 * s, 1.25, 0.69, 0.29)
    b(shade, 4.55, -2.16, 3.08 * s, 0.18, 0.68, 1.48)
    b(dark, 4.6, -0.59, 2.13 * s, 0.26, 1.83, 1.1, true)
    b(white, 4.76, -0.1, 2 * s, 0.1, 0.44, 0.46, true)
    if (glasses) {
      for (const top of [-1, 1]) {
        b(dark, 4.8, -0.6 + top * 1.5, 2.25 * s, 0.3, 0.42, 3.79)
        b(dark, 4.8, -0.6, 2.25 * s + top * 1.72, 0.3, 3, 0.4)
      }
      b(dark, 2.86, -0.18, 4.25 * s, 3.9, 0.39, 0.41)
    }
    if (phones) {
      b(dark, -0.37, 1.6, 5.31 * s, 1.62, 6.45, 1.04)
      b(dark, -0.37, 4.61, 4.64 * s, 1.62, 1.39, 1.29)
      b(dark, -0.37, -0.63, 5.31 * s, 4.1, 3.12, 1.45)
      b(dark, -0.37, -0.63, 5.31 * s, 2.6, 4.34, 1.37)
      b(coat, -0.37, -0.63, 6.09 * s, 2.92, 2.88, 0.66)
      b(white, -0.37, -0.59, 6.45 * s, 1.26, 1.24, 0.17)
    }
  }
  if (phones) b(dark, -0.37, 5.38, 0, 1.62, 0.78, 9.79)
  if (glasses) b(dark, 4.79, -0.25, 0, 0.22, 0.4, 1.11)
  b('#783745', 4.57, -2.82, 0, 0.17, 0.51, 1.58)
  return blocks
}
