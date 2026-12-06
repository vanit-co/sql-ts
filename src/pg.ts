// Runs a query on node-postgres with the row it was inferred to select.
//
// pg's own `query<R>(config)` cannot infer R from the config it is given, so
// `client.query(q)` hands back `any` rows however well `q` is typed, and
// declaring an extra overload on pg's classes does not help: its QueryConfig
// overload is resolved first. The row has to be read off the query on the way
// in, which is all this does.
//
// No driver is imported. The client is whatever has pg's `query` shape, so a
// Pool, a Client, a PoolClient, or a union of them, all fit.
import type { Result } from './result'
import type { RowOf } from './row'

type Queryable = {
  query: (q: { text: string ,values: Array<any> ,name?: string }) => Promise<{ rows: Array<any> ,rowCount: number | null }>
}

type Queried<R> = {
  rows: Array<R>
  rowCount: number | null
}

// A query nothing was inferred for reads as `Record<string, any>`, as RowOf
// says, so swapping `client.query(q)` for `query(client)(q)` never takes a key
// away that was readable before; it only types the ones it knows.
const query = (client: Queryable) => <Q extends Result<any>>(q: Q): Promise<Queried<RowOf<Q>>> =>
  client.query(q)

export type { Queryable ,Queried }
export { query }
