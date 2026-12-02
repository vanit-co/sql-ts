import type { Metas ,Row ,SelectAsRow } from './schema'

// Type-only brands, like COL and ROW in schema.ts: they never exist at runtime.
// RESULT_ROW carries the row a query was inferred to return, COLUMNS what an
// all() or pick() selects, EXPR the name and type of an expr() column.
declare const RESULT_ROW: unique symbol
declare const COLUMNS: unique symbol
declare const EXPR: unique symbol

type IsAny<T> = 0 extends 1 & T ? true : false

// `any` is the row of a fragment that selects nothing we know of, so it is the
// identity: a where or a from appended to a select leaves its row alone.
type Merge<A, B> = IsAny<A> extends true ? B : IsAny<B> extends true ? A : A & B

type Rowed<R> = { readonly [RESULT_ROW]?: R }

// What all() and pick() return: the runtime value the tags expand, and the
// tables or columns it came from
type Columns<X> = {
  readonly content: any
  readonly [COLUMNS]: X
}

type Expr<N extends string, V> = {
  readonly content: any
  readonly [EXPR]: { readonly name: N ,readonly type: V }
}

// An untyped table or column has no metadata, and one of them is enough to
// leave the row open: its keys can't be known.
type HasUntyped<X> = true extends (X extends unknown ? ([Metas<X>] extends [never] ? true : false) : never) ? true : false

type ColumnsRow<X, M> =
  HasUntyped<X> extends true ? Record<string, any>
  : M extends 'as' ? SelectAsRow<X>
  : Row<X>

type Contribution<E, M> =
  E extends { readonly [COLUMNS]: infer X } ? ColumnsRow<X, M>
  : E extends { readonly [EXPR]: { readonly name: infer N extends string ,readonly type: infer V } } ? { [K in N]: V }
  : any

// The row of a tag: what its all(), pick() and expr() interpolations select.
// Bare columns, tables, values and nested fragments add nothing, because the
// same column reads the same in a select list and in a where.
type RowOfBinds<B extends ReadonlyArray<unknown>, M> =
  B extends readonly [infer H, ...infer T] ? Merge<Contribution<H, M>, RowOfBinds<T, M>> : any

// The row of a query, for the driver: `pg.query<RowOf<typeof q>>(q)`. A query
// nothing was inferred for reads as an open record, as before.
type RowOf<Q> =
  Q extends Rowed<infer R> ? (IsAny<Exclude<R, undefined>> extends true ? Record<string, any> : Exclude<R, undefined>)
  : never

export type { Columns ,Expr ,Merge ,RowOf ,RowOfBinds ,Rowed }
