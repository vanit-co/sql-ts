// The pg subpath's types must import Result and RowOf from the package root,
// never carry a copy: the row brands are unique symbols, and a second copy
// makes RowOf read every row of a query built with the root as never. 1.3.0
// was published that way, from a build over an existing dist. This runs after
// every build, so a bundle that inlines them again fails before it is packed
import { readFileSync } from 'node:fs'

const expected = { 'dist/pg.d.ts': './index.js' ,'dist/pg.d.mts': './index.mjs' }

const failures = Object.entries(expected).flatMap(([file ,root]) => {
  const text = readFileSync(file ,'utf8')
  const imports = text.includes(`from '${root}'`)
  const inlined = /\btype RowOf\b|\bdeclare const RESULT_ROW\b/.test(text)
  return imports && !inlined ? [] : [`${file}: expected the row types imported from ${root}, not bundled`]
})

if(failures.length) {
  failures.forEach(failure => console.error(failure))
  process.exit(1)
}
