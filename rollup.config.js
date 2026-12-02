import typescript from '@rollup/plugin-typescript'
import { dts } from 'rollup-plugin-dts'

// the package root and the `./generate` subpath. generate imports nothing from
// the rest, so each entry builds to one file with no shared chunk
const input = { index: './src/index.ts' ,generate: './src/generate.ts' }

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
]

export default config
