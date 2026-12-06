import { fragment } from './fragment'
import type { Fragment } from './fragment'
import { concat ,result } from './result'
import type { Result } from './result'
import { toPostgres } from './dialect'
import type { Merge ,Rowed } from './row'

// what the combinators take: a fragment, or nothing, as a condition that is off
type Part = (Fragment & Rowed<unknown>) | undefined

// the rows of the parts merged, as append merges them; a list whose length is
// not known, or a part that is not a fragment, adds nothing
type RowOfParts<P extends ReadonlyArray<unknown>> =
  P extends readonly [infer H, ...infer T]
    ? Merge<H extends Rowed<infer R> ? Exclude<R, undefined> : any, RowOfParts<T>>
    : any

const text = (s: string): Result => result(fragment([s]))

// what an `and` or an `or` with no condition present renders: true or false,
// so `where ${and()}` stays valid SQL. Inside another group it is a filter
// that is off, not a `false` that would empty the whole query, so the groups
// know it by identity and leave it out like `empty`
const identities = new WeakSet<object>()

const identity = (s: 'true' | 'false'): Result => {
  const r = text(s)
  identities.add(r)
  return r
}

// `empty`, any fragment that renders to nothing, and a group with nothing in
// it are parts that are off: joining one would leave a separator with nothing
// on one side
const isPresent = (part: Part): part is Fragment =>
  part !== undefined
  && !identities.has(part)
  && !(part.binds.length === 0 && toPostgres(part).text.trim() === '')

// The parts that are present, with the separator between them. The separator
// is SQL text, written as given and never bound: like raw, it is for strings
// you wrote, never for input. Nothing present joins to the empty fragment.
const joinWith = (separator: string) => <const P extends ReadonlyArray<Part>>(parts: P): Result<RowOfParts<P>> =>
  parts.filter(isPresent).reduce<Result>(
    (joined ,part ,i) => i === 0 ? concat(part)(joined) : concat(part)(concat(text(separator))(joined))
    ,text('')
  )

// Each condition is wrapped, and so is the whole, so a condition that is itself
// an `or` keeps its meaning inside an `and`, and the result keeps its own
// wherever it is put. No condition present renders the operator's identity
// (see `identity` above).
const group = (operator: 'and' | 'or' ,unit: 'true' | 'false') =>
  <P extends Array<Part>>(...conditions: P): Result<RowOfParts<P>> => {
    const present = conditions.filter(isPresent).map(c => concat(text(')'))(concat(c)(text('('))))
    return present.length === 0
      ? identity(unit)
      : concat(text(')'))(concat(joinWith(` ${operator} `)(present))(text('(')))
  }

const and = group('and' ,'true')
const or = group('or' ,'false')

export {
  and
  ,joinWith
  ,or
}
