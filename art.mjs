import { PNG } from 'pngjs'
import fs from 'node:fs'
// A small, deterministic pixel landscape for the overnight queue.
const w = 420,
  h = 158,
  img = new PNG({ width: w, height: h })
let seed = 10437
function rnd() {
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
  return seed / 4294967296
}
const rgb = (c) => (typeof c === 'string' ? c.match(/../g).map((x) => parseInt(x, 16)) : c)
const mix = (a, b, x) => rgb(a).map((v, i) => Math.round(v + (rgb(b)[i] - v) * Math.min(1, Math.max(0, x))))
function dot(x, y, c) {
  x = Math.round(x)
  y = Math.round(y)
  if (x < 0 || x >= w || y < 0 || y >= h) return
  const k = 4 * (y * w + x)
  img.data.set(rgb(c), k)
  img.data[k + 3] = 255
}
function box(x, y, a, b, c) {
  for (let i = 0; i < a; i++) for (let j = 0; j < b; j++) dot(x + i, y + j, c)
}
function line(x, y, a, b, c) {
  const n = Math.max(Math.abs(a - x), Math.abs(b - y), 1)
  for (let i = 0; i <= n; i++) dot(x + (i * (a - x)) / n, y + (i * (b - y)) / n, c)
}
const mx = 285,
  my = 42
for (let y = 0; y < h; y++)
  for (let x = 0; x < w; x++) {
    const d = Math.hypot(x - mx, y - my)
    const ny = y + Math.cos(x / 68) * 5
    let c = ny < 68 ? mix('191944', '6046b1', ny / 68) : mix('6046b1', 'fc9cab', (ny - 68) / 50)
    c = mix(c, '937cff', 0.5 * Math.exp((-d * d) / 3000))
    c = mix(c, '151531', Math.max(0, 0.77 - x / 295))
    dot(
      x,
      y,
      c.map((v) => v + Math.floor(rnd() * 5) - 2),
    )
  }
for (let i = 0; i < 195; i++) {
  const x = rnd() * w,
    y = rnd() * 95
  if (Math.hypot(x - mx, y - my) < 20) continue
  const c = mix('897adc', 'fff3ff', rnd())
  dot(x, y, c)
  if (i % 23 === 0) {
    line(x - 2, y, x + 2, y, c)
    line(x, y - 2, x, y + 2, c)
    dot(x, y, 'ffffff')
  }
}
for (const [x, y, len] of [
  [192, 47, 24],
  [359, 26, 17],
  [90, 28, 10],
]) {
  for (let k = 0; k < len; k++) dot(x + k, y - k * 0.5, mix('fffaff', '4c408d', k / len))
  dot(x, y, 'ffffff')
}
for (let y = -18; y <= 18; y++)
  for (let x = -18; x <= 18; x++) {
    if (Math.hypot(x, y) < 17 && Math.hypot(x - 7, y + 6) > 15.5) dot(mx + x, my + y, 'fff4ce')
  }
for (let k = 0; k < 36; k++) {
  const y = 66 + Math.floor(rnd() * 38),
    x = rnd() * w
  box(x, y, 5 + rnd() * 38, 1, mix('7c64d0', 'fcb6cb', (y - 68) / 40))
}
function ridge(points, c, jitter, trees = 0) {
  let v = 0
  for (let x = 0; x < w; x++) {
    const t = ((points.length - 1) * x) / w,
      i = Math.floor(t)
    v = v * 0.83 + (rnd() - 0.5) * jitter
    const y = Math.round(points[i] + (points[i + 1] - points[i]) * (t - i) + v)
    line(x, y, x, h, c)
    if (trees && rnd() > 0.69) pine(x, y + 3, 3 + rnd() * trees, c)
  }
}
function pine(x, y, size, c) {
  size = Math.floor(size)
  line(x, y, x, y - size, c)
  for (let j = 1; j < size * 0.88; j++) {
    const b = j * 0.18 * (0.6 + rnd() * 0.66) * (j % 6 > 1 ? 1.1 : 0.67)
    line(x - b, y - size + j, x + b, y - size + j, c)
  }
}
ridge([95, 88, 79, 97, 85, 72, 93, 86, 96, 102, 84, 98, 77, 85, 57, 71], '7154b6', 2.3)
ridge([75, 82, 98, 86, 96, 106, 111, 100, 87, 103, 111, 99, 91, 104, 84, 71], '493a92', 2.2)
ridge([102, 93, 97, 108, 107, 101, 110, 120, 114, 121, 108, 114, 99, 85, 91], '302868', 1.5, 7)
for (let y = 120; y < h; y++) {
  line(0, y, w, y, mix('9a78d5', '383477', (y - 120) / 35))
  for (let i = 0; i < 19; i++) {
    const x = rnd() * w
    line(x, y, x + rnd() * 13, y, mix('4b4596', 'b987d9', rnd()))
  }
  box(mx + (rnd() - 0.5) * 36, y, 1 + rnd() * 12, 1, mix('ffbfc5', '7253ac', (y - 120) / 22))
}
ridge(
  [86, 96, 104, 98, 111, 119, 125, 128, 134, 140, 154, 160, 164, 151, 144, 125, 116, 95],
  '201d4c',
  1.2,
  11,
)
const ink = '11132b'
ridge([107, 112, 117, 127, 133, 140, 149, 158, 164, 170, 172, 169, 151, 132, 118, 118, 105], ink, 1.3, 11)
for (let k = 0; k < 35; k++) {
  const x = k < 21 ? rnd() * 119 : 367 + rnd() * 62
  pine(x, 135 + (k < 21 ? x * 0.17 : 0), 21 + rnd() * 63, ink)
}
// Watchtower with an illuminated room, balcony and radio aerial.
for (const x of [331, 350]) {
  for (let k = 0; k < 3; k++) line(x + k, 100, x + k + (x < 340 ? -5 : 5), 136, ink)
}
for (let i = 0; i < 2; i++) {
  let y = 102 + i * 15
  line(330, y, 354, y + 16, ink)
  line(354, y, 330, y + 16, ink)
  box(330, y, 24, 2, ink)
}
box(328, 85, 27, 16, ink)
box(330, 87, 23, 8, 'fca06f')
for (let i = 0; i < 4; i++) {
  box(330 + i * 6, 87, 1, 9, ink)
  box(331 + i * 6, 87, 4, 3, 'ffdf94')
}
for (let j = 0; j < 10; j++) box(341 - j * 1.8, 76 + j, j * 3.6 + 2, 1, ink)
box(322, 99, 39, 3, ink)
line(322, 94, 360, 94, ink)
for (let i = 0; i < 8; i++) box(322 + i * 5, 94, 1, 7, ink)
line(341, 76, 341, 64, ink)
dot(341, 63, 'ffb477')
fs.writeFileSync('public/dusk.png', PNG.sync.write(img))
const size = 128,
  mark = new PNG({ width: size, height: size })
for (let y = 0; y < size; y++)
  for (let x = 0; x < size; x++) {
    const u = x - 64,
      v = y - 64,
      s = u * 0.82 - v * 0.572,
      t = u * 0.572 + v * 0.82
    const r = Math.hypot(u, v),
      orb = Math.hypot(s / 55, t / 16)
    const ring = Math.abs(orb - 1) < 0.122 && (t >= 0 || r > 36)
    let color = ring
      ? 'ded7ff'
      : r < 34 && !(t > 0 && Math.abs(orb - 1) < 0.34)
        ? mix('d5c6ff', '7751ed', (y - 30) / 64)
        : '181822'
    const k = (y * size + x) * 4
    mark.data.set(rgb(color), k)
    mark.data[k + 3] = Math.hypot(Math.max(Math.abs(u) - 36, 0), Math.max(Math.abs(v) - 36, 0)) < 28 ? 255 : 0
  }
const png = PNG.sync.write(mark)
fs.writeFileSync('public/icon.png', png)
const ico = Buffer.from([0, 0, 1, 0, 1, 0, size, size, 0, 0, 1, 0, 32, 0, 0, 0, 0, 0, 22, 0, 0, 0])
ico.writeUInt32LE(png.length, 14)
fs.writeFileSync('public/icon.ico', Buffer.concat([ico, png]))
