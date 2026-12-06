import typescript from '@rollup/plugin-typescript'
import { dts } from 'rollup-plugin-dts'

// the package root and the `./generate` and `./pg` subpaths. generate imports
// nothing from the rest, and pg only types, so each entry builds to one
// JavaScript file with no shared chunk
const input = { index: './src/index.ts' ,generate: './src/generate.ts' ,pg: './src/pg.ts' }

// pg's types name Result and RowOf, whose row brands are unique symbols: a
// second copy bundled into pg.d.ts would carry other symbols, and RowOf would
// no longer read the row of a query built with the package root. So they stay
// imports, of the root's own declarations, in the format each one is for.
// `index.js` and `index.mjs` are on the list too: a build over an existing
// dist reads its own pg.d.ts back, and that one already imports them. 1.3.0
// was published from such a build, and its RowOf read every row as never
const fromIndex = id => /(^|[\\/])(result|row|index\.m?js)$/.test(id)

// one config with both outputs, so tsc's pg.d.ts is read once, before the
// first output overwrites it
const pgTypes = {
  input: { pg: './dist/pg.d.ts' },
  external: fromIndex,
  output: [
    { dir: './dist', entryFileNames: '[name].d.ts', format: 'es', paths: id => fromIndex(id) ? './index.js' : id },
    { dir: './dist', entryFileNames: '[name].d.mts', format: 'es', paths: id => fromIndex(id) ? './index.mjs' : id },
  ],
  plugins: [dts()]
}

const config = [
  {
    input,
    output: [
      { dir: './dist', entryFileNames: '[name].js', format: 'cjs', exports: 'named', sourcemap: true },
      { dir: './dist', entryFileNames: '[name].mjs', format: 'es', sourcemap: true },
    ],
    plugins: [typescript({ tsconfig: './tsconfig.json' })]
  }
  ,{
    input: { index: './dist/index.d.ts' ,generate: './dist/generate.d.ts' },
    output: [
      { dir: './dist', entryFileNames: '[name].d.ts', format: 'es' },
      { dir: './dist', entryFileNames: '[name].d.mts', format: 'es' },
    ],
    plugins: [dts()]
  }
  ,pgTypes
]

export default config
