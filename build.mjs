import { build } from 'esbuild'
import { copyFileSync } from 'node:fs'
import './art.mjs'
for (const font of ['inter', 'space-grotesk'])
  copyFileSync(
    'node_modules/@fontsource-variable/' + font + '/files/' + font + '-latin-wght-normal.woff2',
    'public/' + font + '.woff2',
  )
await build({
  entryPoints: ['ui/main.jsx'],
  jsx: 'automatic',
  bundle: true,
  minify: true,
  format: 'esm',
  external: ['/*.woff2', '/*.png'],
  outfile: 'public/app.js',
  define: { 'process.env.NODE_ENV': '"production"' },
})
