import { memo, useId } from 'react'
import { ClaudeMark } from './shared'

// Stable appearances across filters and sorts.
const palettes = [
  ['#a994ff', '#7152b6', '#453477'],
  ['#65e1ce', '#329ba3', '#205870'],
  ['#ffb865', '#db704c', '#854261'],
  ['#f78bbf', '#bf568b', '#763d78'],
  ['#8ebcff', '#587ed4', '#384884'],
]
function seedFor(id) {
  let n = 17
  for (const c of id) n = (Math.imul(n, 31) + c.charCodeAt(0)) >>> 0
  return n
}
function Sky({ seed, from, to, stars = 25 }) {
  const id = useId()
  return (
    <>
      <defs>
        <linearGradient id={id} x2="0" y2="1">
          <stop stopColor={from} />
          <stop offset="1" stopColor={to} />
        </linearGradient>
      </defs>
      <rect width="160" height="80" fill={'url(#' + id + ')'} />
      {Array.from({ length: stars }, (_, i) => (
        <rect
          key={i}
          x={(seed + i * 43) % 160}
          y={((seed % 37) + i * i * 7 + i * 3) % 61}
          width="1"
          height="1"
          fill={i % 3 ? '#ecebff' : '#a3cafa'}
          opacity={0.3 + (i % 5) / 8}
        />
      ))}
      <g className="scene-twinkle" fill="#ffebae">
        <path d="M26 10h1v2h2v1h-2v2h-1v-2h-2v-1h2zM115 21h1v2h2v1h-2v2h-1v-2h-2v-1h2zM61 7h1v1h1v1h-1v1h-1V9h-1V8h1z" />
      </g>
    </>
  )
}
function Leaf({ x, y }) {
  return (
    <g transform={'translate(' + x + ' ' + y + ')'}>
      <path fill="#296271" d="M-2 0v-6h-4v-3h-3v-5h5v2h3v-8h4v4h2v5h5v5H6v2H3v4z" />
      <path fill="#46ad91" d="M0-2v-7h-2v-3h2v-8h3v6h2v3H3v5h2v-3h3v-2h3v5H7v2H3v2z" />
      <path fill="#9de1a3" d="M0-19h2v6H0zM-8-14h4v2h3v3h-3v-2h-4zM8-11h3v2H8z" />
      <path fill="#7e669e" d="M-7-2H7v4H6v7H-5V2h-2z" />
      <path fill="#dfb2aa" d="M-7-2H7v3H-7zM-5 2h7v6h-7z" />
    </g>
  )
}
function Mug({ x, y }) {
  return (
    <g transform={'translate(' + x + ' ' + y + ')'}>
      <path fill="#bd8d70" d="M0 0h9v2h3v5H9v2H0z" />
      <path fill="#ffcf7d" d="M0 0h7v8H0zM9 2h3v1H9zm0 4h3v1H9z" />
      <path fill="#513247" d="M1 0h7v2H1zM9 3h2v3H9z" />
      <path className="scene-steam" fill="#fff1dc" d="M2-3v-4h2v-4h1v5H3v3zm4-1v-3h1v-2h1v3H7v2z" />
    </g>
  )
}
function Keys({ x, y, color }) {
  return (
    <g transform={'translate(' + x + ' ' + y + ')'}>
      <path fill="#201e36" d="M0 0h40v7H0z" />
      <path fill="#797995" d="M0 0h40v5H0z" />
      <path stroke="#bebed6" strokeWidth="2" strokeDasharray="3 1" d="M2 2h36M3 4h34" />
      <path fill={color} d="M2 1h3v2H2zm31 2h5v2h-5z" />
    </g>
  )
}
function Companion({ seed, provider, active, rest, done, colors }) {
  const bot = provider === 'codex'
  const variant = (seed >> 5) & 3
  const [light, mid, deep] = bot ? ['#98e6ee', '#569fce', '#3d548d'] : colors
  return (
    <>
      <Sky seed={seed} from="#24254c" to="#5764a9" />
      <path fill="#17172b" opacity=".5" d="M0 21h11v6h4v19h14v-7h13v13h10v7h58V35h14v5h7V23h14v7h15v41H0z" />
      <path fill="#1f2037" d="M0 58h160v22H0z" />
      <path fill="#545176" d="M0 58h160v3H0zM0 70h160v2H0z" />
      <ellipse cx="80" cy="68" rx="44" ry="7" fill="#111426" opacity=".6" />
      <path stroke={deep} fill="none" strokeWidth="4" d="M0 60h22V44h15m86 0h14v16h23" />
      <g className="scene-breathe">
        <path fill={deep} d="M77 9h5v13h-5zM50 31h59v25H50z" />
        <path fill={colors[0]} d="M76 6h7v6h-7z" />
        <path fill={deep} d="M57 26h5v-5h35v5h6v24h-5v5h-4v9H65v-9h-5v-4h-4z" />
        <path fill={light} d="M57 25h5v-4h35v4h5v22h-5v4H62v-4h-5z" />
        <path fill={mid} d="M58 46h43v3h-4v3H62v-3h-4z" />
        <path fill="#18273e" d="M62 31h4v-3h28v3h4v13h-4v3H66v-3h-4z" />
        <path fill="#fff" opacity=".8" d="M63 23h17v2H63zM59 26h5v2h-5z" />
        <path fill={mid} d="M51 33h5v10h-5zm52 0h5v10h-5z" />

        <g fill="#affaff">
          <g className={rest ? '' : 'scene-blink'}>
            <path
              d={
                rest
                  ? 'M67 38h7v2h-7zm19 0h7v2h-7z'
                  : done
                    ? 'M67 38v-3h2v-2h4v2h2v3h-2v-2h-4v2zm18 0v-3h2v-2h4v2h2v3h-2v-2h-4v2z'
                    : 'M68 33h5v7h-5zm19 0h5v7h-5z'
              }
            />
          </g>
          <path d="M77 40h2v2h3v-2h2v3h-2v1h-4v-1h-1z" />
        </g>
        <path fill="#ff8993" d="M63 41h6v2h-6zm28 0h6v2h-6z" />
        {variant === 1 && (
          <g fill={colors[0]}>
            <path d="M71 24h17v-5h-6v-3h-5v3h-6zM78 16h3v-4h-3z" />
            <path d="M70 23h20v3H70z" fill={colors[2]} />
          </g>
        )}
        {variant === 2 && (
          <path stroke="#d7e8ff" strokeWidth="1.6" fill="none" d="M64 31h12v11H64zM84 31h12v11H84zM76 34h8" />
        )}
        {variant === 3 && <path fill={colors[0]} d="M51 28h5v-4h4v4h4v5h-4v4h-4v-4h-5z" />}
        <path fill={mid} d="M67 53h26v10H67z" />
        <path fill={light} d="M72 53h16v10H72z" />
        <path fill={colors[0]} d="M66 52h28v3H66zm5 3h4v6h-4z" />
      </g>
      <Keys x={60} y={63} color={light} />
      {[0, 1].map((i) => (
        <g key={i} transform={'translate(' + (i ? 90 : 58) + ' 55)'}>
          <g className={active ? (i ? 'scene-type-r' : 'scene-type-l') : ''}>
            <path fill={deep} d="M-2 1h15v8H-2z" />
            <path fill={light} d="M0 0h11v6H0z" />
            <path fill="#ffe7bc" d="M0 5h11v2H0z" />
          </g>
        </g>
      ))}
      <g className="scene-props">
        <Mug x={135} y={61} />
        <Leaf x={25} y={58} />
      </g>
    </>
  )
}

function Space({ seed, active, colors: [light, mid, deep] }) {
  const x = 18 + (seed % 21)
  return (
    <>
      <Sky seed={seed} from="#151638" to="#544692" stars={48} />
      <g transform={'translate(' + x + ' 26) rotate(-22)'}>
        <circle r="13" fill={deep} />
        <path fill={mid} d="M-12 2A12 12 0 0 1 11-4L8 0z" />
        <path fill={light} opacity=".7" d="M-10-5h20l-2-3H-8zM-9 5H8v2H-7z" />
        <path stroke="#f5cbba" strokeWidth="2" fill="none" d="M-13-3C-40 6 40 6 13-3" />
      </g>
      <path d="M0 74L19 66H32L54 72H91L121 55H136L160 63V80H0z" fill="#373562" />
      <path d="M0 78L20 69H34L50 74H112L134 61L160 65V80H0z" fill="#282749" />
      <path fill="#bbb8d5" d="M136 42h2v22h-2z" />
      <path className="scene-flag" fill={light} d="M138 42h15l-4 4 4 4h-15z" />
      <g className="scene-float">
        <g transform="rotate(-18 83 42)">
          {active && (
            <g className="scene-jet">
              <path fill="#f9936d" d="M61 36H51v3H38v3H24v2h15v3h11v3h11z" />
              <path fill="#ffe9a2" d="M60 39H48v2h-8v3h9v3h11z" />
            </g>
          )}
          <path fill={deep} d="M77 35L64 22H53L61 39v10l-8 14h12l13-11z" />
          <path fill={mid} d="M76 34L64 24h-9l9 14v10l-9 12h9l13-10z" />
          <path fill="#5d6081" d="M57 35h10v16H57z" />
          <path fill="#aab1d0" d="M63 32h31l16 9v4l-16 9H63z" />
          <path fill="#e5edff" d="M63 32h31l16 9v4l-16 3H63z" />
          <path fill={light} d="M94 32h4l13 8v6l-13 7h-4z" />
          <path fill={mid} d="M94 47l17-4v4l-13 7h-4z" />
          <circle cx="79" cy="42" r="9" fill={deep} />
          <circle cx="79" cy="42" r="7" fill="#343858" />
          <path className="scene-blink" fill="#a7f9f2" d="M76 40h2v4h-2zm6 0h2v4h-2z" />
          <path fill="#fff" d="M66 34h6v2h-6zM96 35h3v2h-3z" />
        </g>
      </g>
    </>
  )
}

const glyphs = {
  Waiting: 'M2 2h7v2h2v4H8v2H5V7h3V5H4v1H2zm3 9h3v2H5z',
  Failed: 'M5 2h3v7H5zm0 9h3v2H5z',
  Completed: 'M1 6h2v2h2v2h1V8h2V6h2V4h2v4h-2v2H8v2H4v-2H2V8H1z',
  Idle: 'M2 3h9v3H9v2H7v2h4v2H2v-2h2V8h2V6h2V5H2z',
  Stopped: 'M3 4h7v7H3z',
}
const signals = {
  Running: '#6aefd0',
  Completed: '#85e6b1',
  Waiting: '#ffcf88',
  Failed: '#ff889b',
  Idle: '#c7bcfa',
  Stopped: '#a5b0d2',
}
export const Scene = memo(function Scene({ mode, id, provider, status }) {
  const seed = seedFor(id)
  const active = status === 'Running'
  const colors = palettes[seed % palettes.length]
  if (mode === 'pets' && provider === 'claude')
    return (
      <span className="claude-emblem">
        <ClaudeMark size={86} />
      </span>
    )
  const Component = mode === 'space' ? Space : Companion
  return (
    <svg
      aria-hidden="true"
      className={'scene scene-' + mode}
      data-status={status}
      viewBox="0 0 160 80"
      shapeRendering="crispEdges"
      style={{ '--offset': -(seed % 4000) + 'ms' }}
    >
      <Component
        seed={seed}
        provider={provider}
        active={active}
        rest={status === 'Idle' || status === 'Stopped'}
        done={status === 'Completed'}
        colors={colors}
      />
      <g className="scene-bubble" transform={mode === 'space' ? 'translate(110 7)' : 'translate(112 9)'}>
        <g className={active || status === 'Waiting' || status === 'Failed' ? 'scene-signal' : ''}>
          <path fill="#151729" stroke={signals[status]} d="M0 0h14v15H6l-4 3v-3H0z" />
          {active ? (
            <path className="scene-cursor" fill={signals[status]} d="M2 7h2v2H2zm4 0h2v2H6zm4 0h2v2h-2z" />
          ) : (
            <path d={glyphs[status]} fill={signals[status]} />
          )}
        </g>
      </g>
    </svg>
  )
})
