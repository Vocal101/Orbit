import * as T from 'three'
import { office, station, disposeTree, places, W, D } from './office-model'

const clamp = (x, min, max) => Math.min(max, Math.max(min, x))
const defaults = () => ({ yaw: 0.614, pitch: 0.55, zoom: 1, x: 0, y: 0 })
export function mountOffice(canvas, mini, callbacks) {
  const renderer = new T.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'low-power' })
  renderer.shadowMap.enabled = !mini
  renderer.shadowMap.type = T.PCFSoftShadowMap
  renderer.shadowMap.autoUpdate = false
  const scene = new T.Scene()
  const camera = new T.OrthographicCamera(-8, 8, 5, -5, 0.1, 90)
  const back = office(scene)
  const sun = new T.DirectionalLight('#ffeddc', 2.06)
  sun.position.set(3, 10, 5)
  sun.castShadow = true
  Object.assign(sun.shadow.camera, { left: -8, right: 8, bottom: -8, top: 8, near: 0.1, far: 28 })
  sun.shadow.mapSize.set(2048, 2048)
  sun.shadow.normalBias = 0.022
  sun.shadow.bias = -0.00022
  const rim = new T.DirectionalLight('#ffc1ef', 1.5)
  rim.position.set(-7, 4, -7)
  scene.add(new T.HemisphereLight('#f8f5ff', '#9995fb', 1.8), sun, rim)

  let desks = [],
    keys = [],
    selected = -1,
    hover = -1
  let view = defaults(),
    width = 0,
    height = 0,
    dirty = true
  let visible = true,
    paused = false,
    disposed = false,
    frame = 0,
    clock = 0,
    last = 0,
    lastShadow = 0
  const reduce = matchMedia('(prefers-reduced-motion: reduce)')
  const ray = new T.Raycaster()
  const cursor = new T.Vector2()
  const point = new T.Vector3()
  const listeners = new AbortController()
  const on = (el, ev, fn, props = {}) => el.addEventListener(ev, fn, { ...props, signal: listeners.signal })
  let pointers = new Map(),
    gesture = null

  function schedule() {
    if (!frame && !disposed && visible && !document.hidden) frame = requestAnimationFrame(draw)
  }
  function refresh() {
    dirty = true
    schedule()
  }
  function draw(now) {
    frame = 0
    if (!visible || disposed || document.hidden) return
    const moving = !paused && !reduce.matches
    const elapsed = now - last
    if (dirty || (moving && elapsed >= (mini ? 70 : 31))) {
      if (moving) clock += Math.min(elapsed, 0.1 * 1000) / 1000
      last = now
      desks.forEach((d, i) => {
        d.animate(clock, selected === i, moving)
        d.halo.visible = !mini && (selected === i || hover === i)
      })
      if (now - lastShadow > 240 || dirty) {
        renderer.shadowMap.needsUpdate = true
        lastShadow = now
      }
      renderer.render(scene, camera)
      dirty = false
    }
    if (moving) schedule()
  }

  function project() {
    if (!width || !height) return
    const { yaw, pitch, zoom, x, y } = view,
      sx = Math.sin(yaw),
      cz = Math.cos(yaw)
    back[0].visible = cz > -0.04
    back[1].visible = sx > -0.04
    camera.position.set(24 * sx * Math.cos(pitch), 24 * Math.sin(pitch), 24 * cz * Math.cos(pitch))
    camera.lookAt(0, 0, 0)
    camera.updateMatrixWorld()
    const spanX = W * Math.abs(cz) + D * Math.abs(sx)
    const spanY = (W * Math.abs(sx) + D * Math.abs(cz)) * Math.sin(pitch) + 3.85 * Math.cos(pitch)
    const pixels = Math.min(width / (spanX + 0.58), height / (spanY + 0.62)) * zoom
    const cx = -x / pixels,
      cy = 1.45 * Math.cos(pitch) + y / pixels
    camera.left = cx - width / (2 * pixels)
    camera.right = cx + width / (2 * pixels)
    camera.top = cy + height / (2 * pixels)
    camera.bottom = cy - height / (2 * pixels)
    camera.updateProjectionMatrix()
    if (!mini) {
      const pos = desks.map((d, i) => {
        const { x, z } = places[i]
        // Float the far row's names above their heads so labels don't obscure closer screens.
        const rear = cz > 0 ? i < 3 : i >= 3
        const depth = rear ? -0.39 : 0.58
        point.set(x - 0.52 + sx * depth, rear ? 2.42 : 0.08, z + 0.56 + cz * depth).project(camera)
        return { x: (width * (1 + point.x)) / 2, y: (height * (1 - point.y)) / 2 + (rear ? -12 : 2) }
      })
      callbacks.position(pos, zoom, width, height)
    }
    refresh()
  }
  function resize() {
    width = canvas.clientWidth
    height = canvas.clientHeight
    if (!width || !height) return
    renderer.setPixelRatio(Math.min(mini ? 1.25 : 2, window.devicePixelRatio || 1))
    renderer.setSize(width, height, false)
    project()
  }
  function pick(e) {
    const rect = canvas.getBoundingClientRect()
    cursor.set(((e.clientX - rect.left) / width) * 2 - 1, 1 - ((e.clientY - rect.top) / height) * 2)
    ray.setFromCamera(cursor, camera)
    const hit = ray.intersectObjects(
      desks.map((d) => d.root),
      true,
    )[0]
    let node = hit?.object
    while (node && node.userData.desk == null) node = node.parent
    return node?.userData.desk ?? -1
  }
  function zoomTo(n, dx = 0, dy = 0) {
    const z = clamp(n, 0.72, 2.8)
    const scale = z / view.zoom
    view.x = clamp(dx + (view.x - dx) * scale, -width * 0.47 * z, width * 0.47 * z)
    view.y = clamp(dy + (view.y - dy) * scale, -height * 0.47 * z, height * 0.47 * z)
    view.zoom = z
  }
  function controls(action) {
    if (action === 'reset') view = defaults()
    if (action === 'near' || action === 'far') zoomTo(view.zoom * (action === 'near' ? 1.23 : 1 / 1.23))
    if (action === 'left' || action === 'right') view.yaw += action === 'left' ? -0.32 : 0.32
    project()
  }
  function captureGesture(e) {
    const [first, second] = Array.from(pointers.values())
    const pinch = second ? first.distanceTo(second) : 0
    gesture = {
      x: first.x,
      y: first.y,
      pinch,
      view: { ...view },
      pan: e.shiftKey || e.button !== 0,
      moved: !!second,
    }
  }
  if (!mini) {
    on(canvas, 'pointerdown', (e) => {
      if (e.button > 1) return
      canvas.setPointerCapture(e.pointerId)
      pointers.set(e.pointerId, new T.Vector2(e.clientX, e.clientY))
      captureGesture(e)
    })
    on(canvas, 'pointermove', (e) => {
      if (!pointers.has(e.pointerId)) {
        const index = pick(e)
        if (index !== hover) {
          hover = index
          canvas.style.cursor = index >= 0 ? 'pointer' : 'grab'
          refresh()
        }
        return
      }
      pointers.get(e.pointerId).set(e.clientX, e.clientY)
      const [first, second] = Array.from(pointers.values())
      const dx = first.x - gesture.x,
        dy = first.y - gesture.y
      if (!gesture.moved && Math.hypot(dx, dy) < 5) return
      gesture.moved = true
      hover = -1
      canvas.style.cursor = 'grabbing'
      const prior = gesture.view
      if (second && gesture.pinch) zoomTo((prior.zoom * first.distanceTo(second)) / gesture.pinch)
      else if (gesture.pan) {
        view.x = clamp(prior.x + dx, -width * 0.5 * view.zoom, width * 0.5 * view.zoom)
        view.y = clamp(prior.y + dy, -height * 0.5 * view.zoom, height * 0.5 * view.zoom)
      } else {
        view.yaw = prior.yaw - dx * 0.008
        view.pitch = clamp(prior.pitch + dy * 0.005, 0.25, 1.35)
      }
      project()
    })
    function release(e) {
      if (!pointers.delete(e.pointerId)) return
      if (!gesture.moved && e.type === 'pointerup') {
        const n = pick(e)
        if (n >= 0) callbacks.pick(n)
      }
      if (pointers.size) {
        captureGesture(e)
        gesture.moved = true
      } else {
        gesture = null
        canvas.style.cursor = 'grab'
      }
    }
    on(canvas, 'pointerup', release)
    on(canvas, 'pointercancel', release)
    on(canvas, 'lostpointercapture', release)
    on(canvas, 'pointerleave', () => {
      hover = -1
      refresh()
    })
    on(
      canvas,
      'wheel',
      (e) => {
        e.preventDefault()
        const bounds = canvas.getBoundingClientRect()
        zoomTo(
          view.zoom * Math.exp(-clamp(e.deltaY, -180, 180) * 0.0017),
          e.clientX - bounds.left - width / 2,
          e.clientY - bounds.top - height / 2,
        )
        project()
      },
      { passive: false },
    )
  }
  const ro = new ResizeObserver(resize)
  const io = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting
    refresh()
  })
  ro.observe(canvas)
  io.observe(canvas)
  on(document, 'visibilitychange', refresh)
  on(reduce, 'change', refresh)
  on(canvas, 'webglcontextrestored', refresh)
  resize()
  return {
    controls,
    update(agents, index, stop) {
      const next = agents.map((a) => a.id + '-' + a.status)
      for (let i = 0; i < Math.max(next.length, keys.length); i++) {
        if (keys[i] === next[i]) continue
        if (desks[i]) disposeTree(desks[i].root)
        if (agents[i]) desks[i] = station(scene, agents[i], i)
      }
      desks.length = next.length
      keys = next
      selected = index
      paused = stop
      project()
    },
    dispose() {
      disposed = true
      cancelAnimationFrame(frame)
      ro.disconnect()
      io.disconnect()
      listeners.abort()
      disposeTree(scene)
      sun.shadow.dispose()
      renderer.dispose()
    },
  }
}
