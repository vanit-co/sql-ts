import * as sym from './symbol'

type Table = {
  readonly name: string
  readonly alias: string
}

type Column = {
  readonly name: string
  readonly prefix: string
}

type SchemaColumn<T extends string> = { [K in T]: { [KC in symbol]: Column } }

type SchemaTable<T extends string> = {
  readonly [KT in symbol]: Table
} & SchemaColumn<T>

type Params<T extends string> = {
  readonly table: string
  readonly columns: ReadonlyArray<T>
  readonly alias?: string
}

// Type-only brands: they never exist at runtime. COL carries the prefix, name and
// value type of a typed column, ROW the row record of a typed table, and WRITE
// what an insert into it takes, `unknown` when nobody said.
declare const COL: unique symbol
declare const ROW: unique symbol
declare const WRITE: unique symbol

type ColumnMeta<P extends string = string, N extends string = string, V = unknown> = {
  readonly prefix: P
  readonly name: N
  readonly type: V
}

type TypedColumn<P extends string, N extends string, V> = {
  [KC in symbol]: Column & { readonly [COL]: ColumnMeta<P, N, V> }
}

// Table built with schema<R, W>()({...}). Assignable to SchemaTable<T>, so it
// works everywhere a plain table does.
type TypedTable<T extends string, A extends string, R, W = unknown> = {
  readonly [KT in symbol]: Table & { readonly [ROW]: R ,readonly [WRITE]: W }
} & {
  [K in T]: TypedColumn<A, K, K extends keyof R ? R[K] : unknown>
}

// what an insert into a table takes, as schema<R, W>() was given it
type WriteOf<X> = X extends { readonly [k: symbol]: { readonly [WRITE]: infer W } } ? W : unknown

type TypedParams<T extends string, N extends string, A extends string> = {
  readonly table: N
  readonly columns: ReadonlyArray<T>
  readonly alias?: A
}

type TypedSchema<R, W = unknown> = <T extends keyof R & string, N extends string, A extends string = N>(
  params: TypedParams<T, N, A>
) => TypedTable<T, A, R, W>

// Metadata of a typed column, or of every column of a typed table; never for untyped input
type ColumnMetaOf<C> = C extends { readonly [k: symbol]: { readonly [COL]: infer M } }
  ? M extends ColumnMeta ? M : never
  : never

type Metas<X> = X extends unknown ? ColumnMetaOf<X> | ColumnMetaOf<X[Exclude<keyof X, symbol>]> : never

// Both rows below are conditional types on purpose. Two instances of one
// generic alias are compared by the variance TypeScript measured for its
// parameter, and it measures with marker types that are no column: a bare
// mapped type comes out {} for any of them, the parameter reads as
// independent, and a two-column row passed for the whole table's. A
// conditional resolves to a mapped type of no alias, compared key by key.

// Row shape returned by selectAs: keys are `prefix_column`
type SelectAsRow<X> = [X] extends [never] ? {} : { [M in Metas<X> as `${M['prefix']}_${M['name']}`]: M['type'] }

// Row shape returned by sql / select: keys are the bare column names
type Row<X> = [X] extends [never] ? {} : { [M in Metas<X> as M['name']]: M['type'] }

const makeColumns = <T extends string>(prefix: string ,cols: ReadonlyArray<T>): SchemaColumn<T> =>
  cols.reduce(
    (a, key) => ({ ...a ,[key]: { [sym.SYM_COLUMN]: { name: key ,prefix } }  })
    ,{} as SchemaColumn<T>
  )

// R is the row a table reads as. W, optional, is what an insert into it takes
// (generated as `Inserts`), and makes insert and update check their values
function schema<R extends object, W = unknown>(): TypedSchema<R, W>
function schema<T extends string>(params: Params<T>): SchemaTable<T>
function schema<T extends string>(params?: Params<T>): SchemaTable<T> | TypedSchema<object> {
  if(params === undefined) return schema as unknown as TypedSchema<object>
  const { table ,columns ,alias } = params
  const resolvedAlias = alias ?? table
  return {
    [sym.SYM_TABLE]: { name: table, alias: resolvedAlias }
    , ...makeColumns(resolvedAlias, columns)
  } as SchemaTable<T>
}

function as<P extends string, N extends string>(col: TypedColumn<P, N, unknown>): `${P}_${N}`
function as(col: { [K in symbol]: Column }): string
function as(col: { [K in symbol]: Column }): string {
  const c = col[sym.SYM_COLUMN] as Column
  return c.prefix + '_' + c.name
}

function alias<T extends string, R, W, NA extends string>(t: TypedTable<T, string, R, W>, newAlias: NA): TypedTable<T, NA, R, W>
function alias<T extends string>(t: SchemaTable<T> ,newAlias: string): SchemaTable<T>
function alias<T extends string>(t: SchemaTable<T> ,newAlias: string): SchemaTable<T> {
  return schema({
    table: t[sym.SYM_TABLE].name
    ,columns: Object.keys(t) as Array<T>
    ,alias: newAlias
  })
}

// A table read through a left join, or one column of it: nothing matched reads
// null, which the table's type record does not say. The value is returned
// untouched, so it renders exactly as before; only its columns' types gain
// `| null`, and every row built from it carries them.
type Nullable<R> = { [K in keyof R]: R[K] | null }

function nullable<T extends string, A extends string, R, W>(t: TypedTable<T, A, R, W>): TypedTable<T, A, Nullable<R>, W>
function nullable<P extends string, N extends string, V>(c: TypedColumn<P, N, V>): TypedColumn<P, N, V | null>
function nullable<X>(x: X): X
function nullable<X>(x: X): X {
  return x
}

export type { SchemaTable ,SchemaColumn ,Table ,Column ,TypedTable ,TypedColumn ,SelectAsRow ,Row ,Metas ,ColumnMetaOf ,WriteOf }
export { schema ,as ,alias ,nullable }
