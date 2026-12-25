import { memo, useId } from 'react'

// All three scenes use the same pixel grid. The seed keeps each worker's
// appearance stable as the list is filtered, sorted and polled.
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
function Studio({ seed, active, done, colors: [light, mid, deep] }) {
  const hair = ['#392537', '#2b2331', '#69394a', '#bc6645', '#273048'][seed % 5]
  const skin = ['#f5b17f', '#9c594d', '#ffd3ac', '#c6815b'][(seed >> 4) & 3]
  return (
    <>
      <Sky seed={seed} from="#282354" to={seed % 2 ? '#ffb281' : '#d88fbc'} />
      <path
        fill="#504a83"
        d="M0 17h8v-4h7v10h7V9h10v10h11v-4h7v9h16V11h7v9h9v-6h11v6h11v-8h8v12h8V7h11v16h7V12h13v6h9v17H0z"
      />
      <path
        stroke="#fac890"
        strokeDasharray="2 4"
        strokeWidth="2"
        d="M1 25h155M23 21h8M121 12h10M139 17h11M67 16h6"
      />
      <path fill="#282743" d="M0 27h160v6H0zM18 0h4v28h-4zm40 0h4v28h-4zm40 0h4v28h-4zm40 0h4v28h-4z" />
      <path fill="#494464" d="M0 32h160v28H0z" />
      <path fill="#5e587c" d="M0 31h160v2H0z" />
      <path fill="#29283f" d="M0 25h4v55H0zM156 25h4v55h-4zM4 60h152v20H4z" />
      <path fill="#81779c" d="M1 26h2v54H1zm156 0h2v54h-2z" />
      <path fill="#f7cf81" d="M22 37h9v8h-9z" />
      <path fill={light} d="M33 39h7v7h-7z" />
      <path fill="#ae7658" d="M4 57h152v9H4z" />
      <path fill="#e5a674" d="M4 57h152v5H4z" />
      <path fill="#52394e" d="M10 66h24v14H10zm112 0h29v14h-29z" />
      <path fill="#a7756e" d="M124 68h25v5h-25zM124 74h25v6h-25z" />
      <path stroke="#483049" strokeWidth="2" d="M133 70h8m-8 6h8" />
      <Leaf x={15} y={50} />
      <Mug x={35} y={51} />
      <path fill="#25243e" d="M94 51h7v5h8v3H86v-3h8zM77 28h44v26H77z" />
      <path fill="#9799be" d="M76 26h45v27H76z" />
      <path fill="#202740" d="M78 28h41v22H78z" />
      <path fill="#363557" d="M78 28h41v4H78zm0 4h7v18h-7z" />
      {done ? (
        <path stroke="#77edc3" strokeWidth="3" d="M94 40l5 5 10-10" fill="none" />
      ) : (
        <>
          <path stroke={light} strokeWidth="2" d="M80 30h3m4 5h9m-6 4h6m-6 4h12m-15 4h7" />
          <path stroke="#69dfc1" strokeWidth="2" d="M98 35h10m-10 4h15m-9 4h5" />
        </>
      )}
      <path className={active ? 'scene-cursor' : ''} fill="#ffce87" d="M96 46h2v3h-2z" />
      <path fill="#2e2941" d="M137 56h-5V39h-4v-3h7v3h2zm-8 0h12v3h-12z" />
      <path fill={mid} d="M122 36h9v2h3v5h-15v-5h3z" />
      <path fill="#ffdf8f" d="M120 43h13v2h-13z" />
      <path fill="#ffcf7d" opacity=".18" d="M120 45h13l9 13h-31z" />
      <Keys x={69} y={58} color={light} />
      <g className={active ? 'scene-type-l' : ''}>
        <path fill={skin} d="M63 53h20v-2h10v5H63z" />
      </g>
      <path fill={deep} d="M45 55h23v24H45z" />
      <path fill={mid} d="M47 53h20v4h6v9h-6v12H47z" />
      <g className={active ? 'scene-type-r' : ''}>
        <path fill={skin} d="M64 57h13v-2h8v5h-4v2H64z" />
        <path fill={light} d="M60 55h11v8H60z" />
      </g>
      <g className="scene-breathe">
        <path fill={skin} d="M45 32h22v5h3v7h3v4h-3v5h-8v4H50v-7h-5z" />
        <path fill={hair} d="M41 47V33h3v-4h5v-3h14v2h6v4h3v6H61v4h-5v9h-4v4h-8v-8z" />
        {seed % 2 === 0 ? (
          <path fill={hair} d="M40 25h9v3h2v8h-3v2h-9v-3h-2v-7h3z" />
        ) : (
          <path fill={hair} d="M39 30h5v-4h11v3h-6v4H39z" />
        )}
        <path fill="#ffffff" opacity=".17" d="M44 33h3v-3h8v2h-6v3h-5z" />
        <path className="scene-blink" fill="#272135" d="M65 41h2v4h-2z" />
        <path fill="#e4756c" d="M62 46h4v2h-4z" />
        <path fill={deep} d="M49 27h3v-2h5v3h-3v12h4v11H47V40h3z" />
        <path fill={light} d="M49 40h8v9h-8zM51 27h2v12h-2z" />
        <path fill={mid} d="M50 42h5v5h-5z" />
      </g>
      <path fill="#211f36" d="M36 61h4v-3h19v2h3v15h-3v3h-6v2h-8v-2h-6v-3h-3z" />
      <path fill="#514d6f" d="M39 62h20v12H39z" />
      <path fill="#72698a" d="M40 60h17v2H40zm5 6h8v2h-8z" />
    </>
  )
}

function Companion({ seed, provider, active, rest, done, colors }) {
  const fox = provider === 'claude',
    bot = provider === 'codex'
  const variant = (seed >> 5) & 3
  const [light, mid, deep] = fox
    ? ['#ffbc80', '#f6865e', '#b65255']
    : bot
      ? ['#98e6ee', '#569fce', '#3d548d']
      : colors
  return (
    <>
      <Sky seed={seed} from={fox ? '#492944' : '#24254c'} to={fox ? '#ac5c58' : '#5764a9'} />
      <path fill="#17172b" opacity=".5" d="M0 21h11v6h4v19h14v-7h13v13h10v7h58V35h14v5h7V23h14v7h15v41H0z" />
      <path fill="#1f2037" d="M0 58h160v22H0z" />
      <path fill="#545176" d="M0 58h160v3H0zM0 70h160v2H0z" />
      <ellipse cx="80" cy="68" rx="44" ry="7" fill="#111426" opacity=".6" />
      <path stroke={deep} fill="none" strokeWidth="4" d="M0 60h22V44h15m86 0h14v16h23" />
      <g className="scene-breathe">
        {fox ? (
          <g className="scene-tail">
            <path fill={deep} d="M96 49h15v-6h6V32h6v-4h7v5h4v19h-4v6h-8v5H99z" />
            <path fill={mid} d="M101 50h13v-4h6V35h11v15h-5v6h-8v4h-17z" />
            <path fill="#ffe1ac" d="M118 34h5v-5h6v5h3v10h-6v-3h-8z" />
          </g>
        ) : (
          <path fill={deep} d="M77 9h5v13h-5zM50 31h59v25H50z" />
        )}
        {!fox && <path fill={colors[0]} d="M76 6h7v6h-7z" />}
        <path fill={deep} d="M57 26h5v-5h35v5h6v24h-5v5h-4v9H65v-9h-5v-4h-4z" />
        {fox ? (
          <>
            <path fill={mid} d="M57 30V12h6v4h5v4h5v4h13v-4h6v-4h4v-4h6v20h4v15H54V30z" />
            <path fill="#9b4857" d="M61 19h3v4h5v4h-8zm37 0h-3v4h-5v4h8z" />
            <path fill={light} d="M58 29h44v13H58z" />
            <path fill="#ffeacd" d="M55 40h13v4h7v-5h10v5h7v-4h13v8h-6v4H61v-4h-6z" />
          </>
        ) : (
          <>
            <path fill={light} d="M57 25h5v-4h35v4h5v22h-5v4H62v-4h-5z" />
            <path fill={mid} d="M58 46h43v3h-4v3H62v-3h-4z" />
            <path fill="#18273e" d="M62 31h4v-3h28v3h4v13h-4v3H66v-3h-4z" />
            <path fill="#fff" opacity=".8" d="M63 23h17v2H63zM59 26h5v2h-5z" />
            <path fill={mid} d="M51 33h5v10h-5zm52 0h5v10h-5z" />
          </>
        )}
        <g fill={fox ? '#462339' : '#affaff'}>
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
          <path
            stroke={fox ? '#653345' : '#d7e8ff'}
            strokeWidth="1.6"
            fill="none"
            d="M64 31h12v11H64zM84 31h12v11H84zM76 34h8"
          />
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
  const Component = mode === 'office' ? Studio : mode === 'space' ? Space : Companion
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
      <g
        className="scene-bubble"
        transform={
          mode === 'office' ? 'translate(124 7)' : mode === 'space' ? 'translate(110 7)' : 'translate(112 9)'
        }
      >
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
