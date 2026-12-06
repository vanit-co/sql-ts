import * as sym from './symbol'
import { Fragment ,fragment } from './fragment'
import { Column ,SchemaTable ,Table } from './schema'
import type { WriteOf } from './schema'
import { zipLongest } from './list'
import { Result ,result } from './result'
import { identifier } from './identifier'
import type { RowOfBinds } from './row'
import type { Value } from './value'

type Pair = [string, any?]
type PairTransformer = (pair: Pair) => Array<Pair>

// joins whatever string follows it onto the one before: rendering merges a raw
// into the strings, and `values` leaves it out
const glue = { [sym.SYM_RAW]: true ,content: '' }

const isFragment = (x: any): x is Fragment =>
  Array.isArray(x.strings) && Array.isArray(x.binds)

// A fragment interpolated into a tag is spliced in, not bound: its strings join
// the outer ones and its binds, already resolved by its own tag, keep their
// place. The glue joins its last string onto whatever comes after it.
const splice = (s: string ,f: Fragment): Array<Pair> => [
  ...f.binds.map((b ,i): Pair => [i === 0 ? s + f.strings[0] : f.strings[i] ,b])
  ,[f.binds.length === 0 ? s + f.strings[0] : f.strings[f.binds.length] ,glue]
]

const exprColumn = (s: string ,{ fragment ,name }: { fragment: Fragment ,name: string }): Array<Pair> => [
  ...splice(s + '(' ,fragment)
  ,[') as ' ,identifier(name)]
]

const transformer = (table: (s: string ,t: Table) => Array<Pair> ,column: (s: string ,c: Column) => Array<Pair>) => ([ss ,bs]: Pair): Array<Pair> => {

  if(bs === undefined) return [[ss]]

  if(bs === null) return [[ss ,bs]]

  if(bs[sym.SYM_TABLE]) return table(ss ,bs[sym.SYM_TABLE] as Table)

  if(bs[sym.SYM_COLUMN]) return column(ss ,bs[sym.SYM_COLUMN] as Column)

  if(bs[sym.SYM_MULTIPLE_COLUMNS]) return (bs.content as Array<Column>)
    .flatMap((c ,i) => i === 0 ? column(ss ,c) : column(' ,' ,c))

  if(bs[sym.SYM_EXPR]) return exprColumn(ss ,bs.content)

  if(isFragment(bs)) return splice(ss ,bs)

  return [[ss ,bs]]

}

const tableWithAlias = (s: string ,t: Table): Array<Pair> => [
  [s ,identifier(t.name)]
  ,[' ' ,identifier(t.alias)]
]

const prefixedColumn = (s: string ,c: Column): Array<Pair> => [
  [s ,identifier(c.prefix)]
  ,['.' ,identifier(c.name)]
]

const pure = transformer(
  (s ,t) => [[s ,identifier(t.name)]]
  ,(s ,c) => [[s ,identifier(c.name)]]
)

const prefix = transformer(tableWithAlias ,prefixedColumn)

const alias = transformer(
  tableWithAlias
  ,(s ,c) => [
    ...prefixedColumn(s ,c)
    ,[' as ' ,identifier(`${c.prefix}_${c.name}`)]
  ]
)

const dropUndefined = (strings: Array<string> ,binds: Array<any>): [Array<string> ,Array<any>] => {
  const outStrings: Array<string> = []
  const outBinds: Array<any> = []
  let carry = ''

  strings.forEach((s ,i) => {
    if(i === strings.length - 1) outStrings.push(carry + s)
    else if(binds[i] === undefined) carry = carry + s
    else { outStrings.push(carry + s) ;outBinds.push(binds[i]) ;carry = '' }
  })

  return [outStrings ,outBinds]
}

// M is how the tag names the columns it selects: 'as' for selectAs
// (`alias_column`), 'bare' for the rest (`column`). The row it returns is
// inferred from the binds (see row.ts).
const buildTag = <M extends 'as' | 'bare'>(fn: PairTransformer) =>
  <B extends Array<unknown>>(strings: TemplateStringsArray ,...binds: B): Result<RowOfBinds<B, M>> => {
    const [ss ,bs] = dropUndefined(strings as unknown as Array<string> ,binds)
    const pairs = zipLongest(ss ,bs).flatMap(fn)
    const strs = pairs.map(([s]) => s)
    const vals = pairs.slice(0, -1).map(([, v]) => v)
    return result(fragment(strs ,vals))
  }

const sql = buildTag<'bare'>(pure)
const select = buildTag<'bare'>(prefix)
const selectAs = buildTag<'as'>(alias)

const empty: Result = sql``

const value = (v: any): any =>
  v && v[sym.SYM_COLUMN] ? identifier((v[sym.SYM_COLUMN] as Column).name) : v

// the column names of a table, plain or typed
type ColumnsOf<X> = Extract<keyof X, string>

// a value as insert and update write it: of the column's type, a raw
// expression, or another column
type Writable<V> = V | Value | { readonly [k: symbol]: Column }

// A table given its write type W (schema<R, W>()) checks every value: the
// columns W requires are required, the rest may be left out, a column W does
// not have (one postgres computes) can't be named, and `null` goes only where
// W allows it. Without W, anything goes, as before.
type InsertValues<T extends string, W> =
  unknown extends W ? { [K in T]?: any }
  : { [K in T & keyof W as {} extends Pick<W, K> ? never : K]: Writable<W[K]> }
    & { [K in T & keyof W as {} extends Pick<W, K> ? K : never]?: Writable<W[K]> }

// an update leaves alone what it does not name, so every column is optional
type UpdateValues<T extends string, W> =
  unknown extends W ? { [K in T]?: any }
  : { [K in T & keyof W]?: Writable<W[K]> }

const insert = <X extends SchemaTable<string>>(table: X ,...colsVals: Array<InsertValues<ColumnsOf<X>, WriteOf<X>>>): Result => {
  const tableName = table[sym.SYM_TABLE].name
  const rows = colsVals as Array<Record<string, any>>
  const columns = Object.keys(rows[0]).filter(c => rows[0][c] !== undefined)

  const colStrings = columns.map((_, i) => i === 0 ? ' (' : ' ,')
  const colBinds = columns.map(c => identifier(c))

  const [valStrings, valBinds] = rows.reduce<[Array<string>, Array<any>]>(
    ([ss ,bs] ,row ,rowIdx) => {
      const rowStrings = columns.map((_, colIdx) =>
        colIdx === 0 ? (rowIdx === 0 ? ') values (' : ') ,(') : ' ,'
      )
      return [[...ss, ...rowStrings], [...bs, ...columns.map(c => value(row[c]))]]
    }
    ,[[] ,[]]
  )

  return result(fragment(['insert into ', ...colStrings, ...valStrings, ')'], [identifier(tableName), ...colBinds, ...valBinds]))
}

// The set list is the same whatever names the target, so both update builders
// share it and only hand over how the statement opens. Set columns stay
// unqualified: PostgreSQL rejects `set "u"."email"`.
const buildUpdate = (head: (t: Table) => [Array<string> ,Array<any>]) =>
  <X extends SchemaTable<string>>(table: X ,colsVals: UpdateValues<ColumnsOf<X>, WriteOf<X>>): Result => {
    const entries = Object.entries(colsVals as Record<string, any>).filter(([, v]) => v !== undefined)

    // `update "users"` with no set list is invalid in every dialect. Refusing it
    // here names the cause, where the database would only report a syntax
    // error at whatever was appended next
    if(entries.length === 0) throw new Error(`update of "${table[sym.SYM_TABLE].name}": no column to set`)

    const [strings ,binds] = entries.reduce<[Array<string> ,Array<any>]>(
      ([ss ,bs], [colName, v], i) => [[...ss ,i === 0 ? ' set ' : ' ,' ,' = '] ,[...bs ,identifier(colName) ,value(v)]]
      ,head(table[sym.SYM_TABLE])
    )

    return result(fragment([...strings, ''], binds))
  }

const update = buildUpdate(t => [['update '] ,[identifier(t.name)]])

// The target carries the table's alias, so a where built with the `where` tag,
// whose columns are qualified with that alias, resolves against it. `as` is
// spelled out because SQLite only accepts the alias with it.
const updateAs = buildUpdate(t => [['update ' ,' as '] ,[identifier(t.name) ,identifier(t.alias)]])

export {
  empty
  ,sql
  ,select
  ,select as s
  ,selectAs
  ,selectAs as sa
  ,select as groupBy
  ,select as g
  ,select as having
  ,select as h
  ,select as join
  ,select as j
  ,select as orderBy
  ,select as o
  ,select as where
  ,select as w
  ,insert
  ,update
  ,updateAs
}
