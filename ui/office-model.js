import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

import { look, headBlocks } from './characters'

export const statuses = {
  Running: '#56ebbf',
  Waiting: '#ffbe71',
  Completed: '#aaa1ff',
  Failed: '#ff7d86',
  Idle: '#96aed1',
  Stopped: '#a1a0ba',
}
function group(parent, x = 0, y = 0, z = 0) {
  const part = new T.Group()
  part.position.set(x, y, z)
  parent.add(part)
  return part
}

// Bake rigid pieces into a single vertex-colored mesh per joint. Only moving
// joints, screen surfaces and the room lights need their own draw calls.
function model(parent, x = 0, y = 0, z = 0) {
  const root = group(parent, x, y, z)
  const parts = []
  function add(geometry, color, x, y, z, rx = 0, ry = 0, rz = 0) {
    const g = geometry.index ? geometry.toNonIndexed() : geometry
    const tint = new T.Color(color)
    const colors = new Float32Array(g.attributes.position.count * 3)
    for (let i = 0; i < colors.length; i += 3) tint.toArray(colors, i)
    g.setAttribute('color', new T.BufferAttribute(colors, 3))
    g.deleteAttribute('uv')
    g.applyMatrix4(new T.Matrix4().makeRotationFromEuler(new T.Euler(rx, ry, rz, 'YXZ')))
    g.translate(x, y, z)
    parts.push(g)
  }
  return {
    root,
    box: (color, x, y, z, w, h, d, r = 0, rx = 0, ry = 0, rz = 0) =>
      add(r ? new RoundedBoxGeometry(w, h, d, 1, r) : new T.BoxGeometry(w, h, d), color, x, y, z, rx, ry, rz),
    ball: (color, x, y, z, w, h, d, rx = 0, ry = 0, rz = 0) =>
      add(new T.SphereGeometry(1, 12, 9).scale(w, h, d), color, x, y, z, rx, ry, rz),
    tube: (color, x, y, z, top, bottom, h, rx = 0, ry = 0, rz = 0) =>
      add(new T.CylinderGeometry(top, bottom, h, 16), color, x, y, z, rx, ry, rz),
    ring: (color, x, y, z, r, t, rx = 0, ry = 0, rz = 0) =>
      add(new T.TorusGeometry(r, t, 6, 24), color, x, y, z, rx, ry, rz),
    bake(shadow = true) {
      const mesh = new T.Mesh(
        mergeGeometries(parts),
        new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.78 }),
      )
      mesh.castShadow = shadow
      mesh.receiveShadow = true
      root.add(mesh)
      parts.length = 0
      return root
    },
  }
}

function flat(root, x, y, z, w, h, color, rx = 0) {
  const mat = new T.MeshBasicMaterial(typeof color === 'string' ? { color } : { map: color })
  const mesh = new T.Mesh(new T.PlaneGeometry(w, h), mat)
  mesh.position.set(x, y, z)
  mesh.rotation.x = rx
  root.add(mesh)
  return mesh
}
function painting(w, h, draw) {
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  draw(canvas.getContext('2d'), w, h)
  const tex = new T.CanvasTexture(canvas)
  tex.colorSpace = T.SRGBColorSpace
  tex.anisotropy = 4
  return tex
}
function skyline(width, seed, withSun) {
  function random() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
  return painting(Math.round(width * 160), 300, (ctx, w, h) => {
    const sky = ctx.createLinearGradient(0, 0, 0, h)
    ;['#393779', '#8659bd', '#f898ae', '#ffc598'].forEach((c, i) =>
      sky.addColorStop([0, 0.33, 0.64, 1][i], c),
    )
    ctx.fillStyle = sky
    ctx.fillRect(0, 0, w, h)
    for (let i = 0; i < 100; i++) {
      ctx.fillStyle = 'rgba(255,233,229,.7)'
      ctx.fillRect(random() * w, random() * 120, 2, 2)
    }
    for (let i = 0; i < 25; i++) {
      ctx.fillStyle = 'rgba(255,191,183,.32)'
      ctx.fillRect(random() * w, 70 + random() * 95, random() * 150 + 15, random() * 5 + 1)
    }
    if (withSun) {
      const sunX = 0.68 * w
      ctx.beginPath()
      ctx.arc(sunX, 149, 38, 0, Math.PI * 2)
      ctx.shadowBlur = 42
      ctx.shadowColor = '#ffd898'
      ctx.fillStyle = '#ffdfb2'
      ctx.fill()
      ctx.shadowBlur = 0
    }
    ;['#ad78b2', '#745797', '#4c407e', '#302c60'].forEach((col, k) => {
      for (let x = -7; x < w;) {
        const size = 22 + random() * 62,
          y = 112 + k * 35 + random() * 78
        ctx.fillStyle = col
        ctx.fillRect(x, y, size, h)
        if (random() > 0.58) {
          ctx.fillRect(x + 6, y - 13, size * 0.38, 13)
          ctx.fillRect(x + 12, y - 37, 3, 26)
          ctx.fillStyle = '#ffac9c'
          ctx.fillRect(x + 12, y - 38, 3, 4)
        }
        for (let a = x + 6; a < x + size - 5; a += 10)
          for (let b = y + 7; b < h; b += 12)
            if (random() < 0.28) {
              ctx.fillStyle = random() > 0.5 ? '#ffcbac' : '#ba9be7'
              ctx.fillRect(a, b, 4, 6)
            }
        x += size + random() * 8
      }
    })
    for (let i = 0; i < w; i += 186) {
      ctx.fillStyle = '#ffe6fb16'
      ctx.beginPath()
      ctx.moveTo(i, 0)
      ctx.lineTo(i + 50, 0)
      ctx.lineTo(i - 75, h)
      ctx.lineTo(i - 125, h)
      ctx.fill()
    }
  })
}

function plant(m, x, y, z, s) {
  m.tube('#e8deff', x, y + 0.23 * s, z, 0.31 * s, 0.23 * s, 0.46 * s)
  m.tube('#77638e', x, y + 0.46 * s, z, 0.27 * s, 0.27 * s, 0.015 * s)
  for (let i = 0; i < 11; i++) {
    const angle = i * 2.4,
      tilt = 0.24 + (i % 4) * 0.28
    const radius = Math.sin(tilt) * s * 0.37
    m.ball(
      ['#26bf9a', '#008773', '#63d399', '#299b91'][i % 4],
      x + Math.sin(angle) * radius,
      y + (0.47 + Math.cos(tilt) * 0.4) * s,
      z + Math.cos(angle) * radius,
      0.125 * s,
      0.45 * s,
      0.071 * s,
      tilt,
      angle,
    )
  }
}
function wall(parent, length, x, z, rot) {
  const m = model(parent, x, 0, z)
  m.root.rotation.y = rot
  m.box('#77729e', 0, 1.65, 0, length, 3.3, 0.14)
  m.box('#9c95c3', 0, 0.58, 0.08, length, 1.16, 0.05)
  m.box('#5b5884', 0, 0.11, 0.135, length, 0.19, 0.16)
  m.box('#eee7ff', 0, 3.32, 0, length + 0.13, 0.09, 0.25, 0.03)
  m.box('#474268', 0, 2.23, 0.09, length - 0.22, 2.01, 0.1)
  flat(m.root, 0, 2.23, 0.15, length - 0.36, 1.84, skyline(length, Math.round(length * 45), !rot))
  const panels = Math.round(length / 1.56)
  for (let i = 1; i < panels; i++)
    m.box('#524d77', (i / panels - 0.5) * (length - 0.32), 2.23, 0.17, 0.054, 1.92, 0.07)
  m.box('#d1c6ed', 0, 1.23, 0.15, length, 0.11, 0.32, 0.03)
  flat(m.root, 0, 1.12, 0.13, length, 0.033, '#ffdcfb')
  flat(m.root, 0, 3.23, 0.16, length, 0.035, '#d9d1ff')
  return m.bake(false)
}
export const W = 11.6,
  D = 7.2
export function office(parent) {
  const m = model(parent)
  m.box('#3d3868', 0, -0.27, 0, W + 0.08, 0.32, D + 0.08, 0.08)
  m.box('#a89fe0', 0, -0.1, 0, W + 0.12, 0.085, D + 0.12, 0.03)
  m.box('#8d87b1', 0, -0.04, 0, W, 0.08, D)
  for (let i = 0; i < 10; i++)
    for (let j = 0; j < 7; j++)
      m.box(
        (i + j) % 2 ? '#bcb6db' : '#b6b1d6',
        W * ((i + 0.5) / 10 - 0.5),
        -0.024,
        D * ((j + 0.5) / 7 - 0.5),
        W / 10 - 0.015,
        0.055,
        D / 7 - 0.015,
      )
  for (let i = 0; i < 4; i++) {
    const x = ((i - 1.5) * W) / 4
    flat(m.root, x, -0.26, D / 2 + 0.05, 0.66, 0.048, '#c9beff')
  }
  plant(m, -5.15, 0, 2.92, 1.14)
  plant(m, 5.06, 0, -2.86, 1.23)
  plant(m, -5.04, 0, -2.82, 1.43)
  m.bake(false)
  return [wall(parent, W, 0, -D / 2, 0), wall(parent, D, -W / 2, 0, Math.PI / 2)]
}

function screen(status, seed) {
  return painting(256, 144, (ctx, w, h) => {
    ctx.fillStyle = '#191936'
    ctx.fillRect(0, 0, w, h)
    ctx.fillStyle = '#44416a'
    ctx.fillRect(0, 0, w, 17)
    ctx.fillRect(0, 17, 33, h)
    for (let i = 0; i < 3; i++) {
      ctx.fillStyle = ['#f78e95', '#ffd991', '#6eeeb9'][i]
      ctx.fillRect(7 + 10 * i, 6, 5, 5)
    }
    for (let i = 0; i < 9; i++) {
      ctx.fillStyle = ['#8ea2f8', '#df92ff', '#7cf4d6', '#ffc693'][(i + seed) % 4]
      ctx.fillRect(43 + (i % 3) * 12, 25 + 12 * i, 19 + ((seed + i * 29) % 54), 5)
    }
    ctx.fillStyle = '#34325a'
    ctx.fillRect(152, 28, 91, 98)
    const color = statuses[status] || '#ccccff'
    ctx.strokeStyle = color
    ctx.lineWidth = 6
    ctx.beginPath()
    ctx.arc(197, 74, 27, -Math.PI / 2, status === 'Running' ? 3 : Math.PI * 1.5)
    ctx.stroke()
    if (status === 'Completed') {
      ctx.beginPath()
      ctx.moveTo(184, 75)
      ctx.lineTo(193, 84)
      ctx.lineTo(211, 64)
      ctx.stroke()
    } else {
      ctx.fillStyle = color
      ctx.font = 'bold 29px monospace'
      ctx.textAlign = 'center'
      ctx.fillText(
        { Running: '>_', Failed: '!', Waiting: '?', Idle: 'z', Stopped: '■' }[status] || '·',
        197,
        84,
      )
    }
  })
}
const navy = '#37344f',
  trim = '#5e568a'
function desk(parent, status, seed) {
  const m = model(parent)
  // Storage, upholstered back partition and inset oak worktop.
  m.box('#7771a3', 0, 0.77, -1.02, 2.98, 1.5, 0.11, 0.045)
  m.box('#c1b9e7', 0, 1.54, -1.02, 3.04, 0.066, 0.14, 0.022)
  m.box('#bdb8dc', 0, 0.82, -0.39, 2.86, 0.12, 1.29, 0.04)
  m.box('#fff1e1', 0, 0.9, -0.39, 2.88, 0.075, 1.3, 0.026)
  m.box('#7875a4', -1.3, 0.4, -0.4, 0.12, 0.8, 1.09, 0.03)
  m.box('#aaa7d2', 1.013, 0.405, -0.35, 0.69, 0.79, 1.01, 0.05)
  for (let j = 0; j < 3; j++) {
    m.box('#d3cfee', 1.013, 0.157 + 0.244 * j, 0.17, 0.63, 0.22, 0.043, 0.02)
    m.box(trim, 1.013, 0.2 + 0.244 * j, 0.204, 0.18, 0.035, 0.034, 0.012)
  }
  m.box('#a09bc2', 0.27, 0.973, -0.64, 0.54, 0.071, 0.32, 0.028)
  m.box(trim, 0.27, 1.17, -0.68, 0.1, 0.39, 0.095, 0.024)
  m.box(navy, 0.27, 1.53, -0.61, 1.49, 0.869, 0.102, 0.052)
  flat(m.root, 0.27, 1.55, -0.555, 1.375, 0.77, screen(status, seed))
  const pulse = flat(m.root, 0.89, 1.131, -0.55, 0.056, 0.025, statuses[status] || '#8ac3ee')
  m.box('#666699', 0.126, 0.95, -0.07, 1.24, 0.017, 0.47, 0.008)
  m.box(navy, -0.04, 0.976, -0.075, 0.81, 0.038, 0.285, 0.012)
  for (let i = 0; i < 10; i++)
    for (let j = 0; j < 3; j++)
      m.box(j === 2 ? '#aba8db' : '#f3f2ff', -0.38 + 0.076 * i, 1, -0.16 + 0.08 * j, 0.067, 0.017, 0.059)
  m.ball('#f3f1ff', 0.55, 0.997, -0.08, 0.084, 0.057, 0.125)
  m.tube('#ffb153', 1.11, 1.071, -0.092, 0.117, 0.101, 0.26)
  m.tube('#603f4d', 1.11, 1.202, -0.092, 0.095, 0.095, 0.006)
  m.ring('#ffb153', 1.226, 1.08, -0.092, 0.07, 0.022)
  plant(m, -1.066, 0.956, -0.661, 0.48)
  m.box('#ffc26a', -0.739, 1.34, -0.956, 0.2, 0.18, 0.015, 0, 0, 0, 0.17)
  m.box('#f497bc', -0.5, 1.31, -0.956, 0.18, 0.19, 0.015, 0, 0, 0, -0.11)
  m.bake()
  return pulse
}
function chair(root, coat) {
  const m = model(root)
  for (let i = 0; i < 5; i++) {
    const a = (2 * Math.PI * i) / 5
    m.box(navy, 0.2 * Math.sin(a), 0.164, 0.2 * Math.cos(a), 0.095, 0.066, 0.45, 0.03, 0, a)
    m.ball(navy, 0.405 * Math.sin(a), 0.091, 0.405 * Math.cos(a), 0.074, 0.081, 0.069)
  }
  m.tube(trim, 0, 0.367, 0, 0.08, 0.07, 0.463)
  m.box(navy, 0, 0.563, 0, 0.86, 0.135, 0.83, 0.065)
  m.box(coat, 0, 0.63, 0, 0.81, 0.091, 0.78, 0.042)
  m.box(navy, -0.402, 0.947, 0, 0.115, 0.73, 0.79, 0.057, 0, 0, 0.112)
  m.box(trim, -0.48, 1.014, 0, 0.125, 0.692, 0.704, 0.058, 0, 0, 0.112)
  m.box(coat, -0.55, 1.207, 0, 0.034, 0.069, 0.45, 0.015, 0, 0, 0.112)
  for (const side of [-1, 1]) {
    m.box(navy, -0.086, 0.79, side * 0.414, 0.083, 0.4, 0.07, 0.029)
    m.box(trim, -0.087, 0.985, side * 0.414, 0.4, 0.078, 0.115, 0.038)
  }
  m.bake()
}

function head(parent, clothes) {
  const m = model(parent, 0.018, 0.51, 0),
    u = 0.086
  const eyes = model(m.root, 0, -0.59 * u, 0)
  for (const { color, x, y, z, w, h, d, blink } of headBlocks(clothes)) {
    const part = blink ? eyes : m
    part.box(color, x * u, (y + (blink ? 0.59 : 0)) * u, z * u, w * u, h * u, d * u)
  }
  eyes.bake()
  m.bake()
  return { head: m.root, eyes: eyes.root }
}

function person(parent, clothes) {
  const { coat, skin, shade } = clothes
  const root = group(parent, -0.52, 0, 0.56)
  chair(root, coat)
  const legs = model(root)
  for (const s of [-1, 1]) {
    const z = 0.154 * s
    legs.box('#373251', 0.205, 0.718, z, 0.66, 0.24, 0.263)
    legs.box('#302d50', 0.464, 0.429, z, 0.225, 0.52, 0.229)
    legs.box('#f8eaff', 0.469, 0.203, z, 0.248, 0.144, 0.248)
    legs.box('#ffefdf', 0.578, 0.155, z, 0.41, 0.114, 0.25)
    legs.box(coat, 0.578, 0.074, z, 0.414, 0.063, 0.253)
  }
  legs.bake()
  const torso = model(root, 0, 1.21, 0)
  torso.box(coat, 0, -0.165, 0, 0.486, 0.604, 0.591)
  torso.box(coat, -0.19, 0.06, 0, 0.27, 0.172, 0.622)
  torso.box(shade, 0.042, 0.127, 0, 0.297, 0.155, 0.313)
  torso.box('#fff3ed', 0.246, 0.045, 0, 0.017, 0.12, 0.263)
  torso.box('#fff3ed', 0.246, -0.06, 0, 0.017, 0.1, 0.09)
  torso.bake()
  const face = head(torso.root, clothes)
  const arms = []
  for (const side of [-1, 1]) {
    const arm = model(torso.root, 0.037, 0.035, 0.331 * side)
    arm.box(coat, 0.039, -0.077, 0, 0.24, 0.302, 0.202)
    arm.box(coat, 0.172, -0.17, 0, 0.223, 0.211, 0.202)
    arm.box('#fff3ed', 0.283, -0.177, 0, 0.078, 0.198, 0.205)
    arm.box(skin, 0.392, -0.184, 0, 0.155, 0.164, 0.164)
    arm.box(skin, 0.507, -0.184, -0.067 * side, 0.126, 0.163, 0.164)
    arm.box(skin, 0.644, -0.16, -0.12 * side, 0.208, 0.172, 0.189)
    arm.box(shade, 0.611, -0.141, -0.242 * side, 0.112, 0.105, 0.069)
    arm.bake()
    arms.push(arm.root)
  }
  return { root, torso: torso.root, ...face, arms }
}

export const places = Array.from({ length: 6 }, (_, i) => ({
  x: ((i % 3) - 1) * 3.48,
  z: i < 3 ? -1.58 : 1.49,
}))
export function station(parent, agent, i) {
  const { x, z } = places[i]
  const root = group(parent, x, 0, z)
  root.userData.desk = i

  // Contact shadows keep the miniature grounded even in the small unlit preview.
  const contact = painting(128, 128, (ctx) => {
    const gradient = ctx.createRadialGradient(64, 64, 0, 64, 64, 64)
    gradient.addColorStop(0, '#24163898')
    gradient.addColorStop(0.64, '#33215069')
    gradient.addColorStop(1, '#34244b00')
    ctx.fillStyle = gradient
    ctx.fillRect(0, 0, 128, 128)
  })
  for (const [x, z, w, d] of [
    [0, -0.34, 3.68, 2.2],
    [-0.55, 0.56, 1.67, 1.37],
  ]) {
    const shadow = flat(root, x, 0.011, z, w, d, contact, -Math.PI / 2)
    shadow.material.transparent = true
    shadow.material.depthWrite = false
  }
  const clothes = look(agent.id)
  const pulse = desk(root, agent.status, clothes.seed)
  const { root: seat, torso, head, eyes, arms } = person(root, clothes)
  const halo = new T.Mesh(
    new T.RingGeometry(0.675, 0.754, 56),
    new T.MeshBasicMaterial({ color: '#ad82ff', side: T.DoubleSide }),
  )
  halo.rotation.x = -Math.PI / 2
  halo.position.set(-0.52, 0.026, 0.56)
  root.add(halo)
  const phase = (clothes.seed % 323) / 21
  const status = agent.status,
    working = status === 'Running',
    rest = status === 'Idle' || status === 'Stopped'
  const complete = status === 'Completed'
  let waveStart = -10,
    previous = false
  function animate(t, selected, motion) {
    if (selected && !previous && motion) waveStart = t
    previous = selected
    const age = t - waveStart
    const wave = age > 2 || !motion ? 0 : Math.min(1, age * 4, (2 - age) * 4)
    const a = t + phase,
      scan = Math.sin(a * 1.86),
      breath = Math.sin(a * 2.49)
    const turn = Math.max(0, Math.sin(a * 0.79)) ** 4
    const glance = working
      ? 0.095 * scan + 0.36 * turn + 0.1
      : status === 'Waiting'
        ? 0.67 * turn
        : 0.56 * turn
    const idle = complete ? 0.54 : rest ? 0.19 : 0
    seat.rotation.y = 0.81 - idle + (!working ? 0.096 * scan : 0) - 0.24 * wave
    head.rotation.y = -0.51 - glance - (complete ? 0.34 : 0) - 0.48 * wave
    head.rotation.x = 0.044 * scan
    head.rotation.z = rest
      ? -0.24 + 0.065 * breath
      : working
        ? -0.088 + 0.042 * Math.sin(a * 5)
        : 0.045 * breath
    torso.rotation.z = (working ? -0.056 : 0.04) + 0.021 * breath
    torso.position.y = 1.21 + 0.017 * breath
    eyes.scale.y = rest ? 0.19 : 1 - 0.93 * Math.pow(Math.max(0, Math.sin(a * 2.22)), 165)
    arms.forEach((arm, n) => {
      const tap = Math.sin(15 * a + n * Math.PI + 0.32 * scan)
      const greet = n === 1 ? wave : 0
      const reach = working
        ? 0.11 + 0.083 * tap + 0.012 * scan
        : status === 'Waiting' && n === 1
          ? 0.47 + 0.19 * scan
          : complete
            ? -0.3 + 0.044 * scan
            : -0.04
      arm.rotation.z = reach * (1 - greet) + greet * (1.19 + 0.18 * Math.sin(age * 13))
      arm.rotation.y = working ? 0.064 * Math.sin(a * 4.1 + n) + 0.16 : 0.12
      arm.rotation.x = -greet * 0.37
    })
    if (working) pulse.material.color.setScalar(0.65 + 0.35 * scan)
  }
  return { root, halo, animate }
}

export function disposeTree(root) {
  root.traverse((o) => {
    if (o.isMesh) {
      o.geometry.dispose()
      o.material.map?.dispose()
      o.material.dispose()
    }
  })
  root.removeFromParent()
}
