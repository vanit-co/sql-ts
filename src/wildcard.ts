import * as sym from './symbol'
import { Value } from './value'
import { SchemaTable, Column } from './schema'
import type { ColumnMetaOf } from './schema'
import { select } from './statement'
import type { Fragment } from './fragment'
import type { Columns ,Expr } from './row'

// The runtime value is the same as ever; the return type also carries what was
// passed, so the tags can infer the row a query selects (see row.ts).
const all = <T extends Array<SchemaTable<string>>>(...tables: T): Columns<T[number]> => ({
  [sym.SYM_MULTIPLE_COLUMNS]: true
  ,content: tables.flatMap(t => Object.values(t).map(x => x[sym.SYM_COLUMN]))
}) as unknown as Columns<T[number]>

const pick = <C extends Array<{ [key: symbol]: Column }>>(...columns: C): Columns<C[number]> => ({
  [sym.SYM_MULTIPLE_COLUMNS]: true
  ,content: columns.map(x => x[sym.SYM_COLUMN])
}) as unknown as Columns<C[number]>

// A computed column: `(<fragment>) as "name"`, and `name: V` in the inferred
// row. Curried like schema<R>() so V is given and the name is inferred.
const expr = <V>() => <N extends string>(fragment: Fragment ,name: N): Expr<N, V> => ({
  [sym.SYM_EXPR]: true
  ,content: { fragment ,name }
}) as unknown as Expr<N, V>

// the value type of a typed column; an untyped one could hold anything
type ValueOf<C> = [ColumnMetaOf<C>] extends [never] ? any : ColumnMetaOf<C>['type']

// A column selected under another name, `("u"."email") as "name"`, typed as the
// column is, so the type is not restated by hand the way expr<V>() needs it.
// The column is written qualified whatever tag it lands in, as the select tag
// writes it: a column only needs a new name where tables are joined.
const rename = <C extends { [key: symbol]: Column }, N extends string>(column: C ,name: N): Expr<N, ValueOf<C>> =>
  expr<ValueOf<C>>()(select`${column}` ,name)

const raw = (content: string): Value => ({
  [sym.SYM_RAW]: true
  ,content
})

export {
  all
  ,expr
  ,pick
  ,raw
  ,rename
}
