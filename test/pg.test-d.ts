import { describe, it, expectTypeOf } from 'vitest'
import type { Pool, Client, PoolClient } from 'pg'
import { schema, sql, selectAs, select, all, pick, expr, where } from '../src/index'
import { query, type Queried } from '../src/pg'

const users = schema<{ id: number; email: string }>()({ table: 'users', columns: ['id', 'email'], alias: 'u' })
const plain = schema({ table: 'plain', columns: ['id'] })

declare const pool: Pool
declare const client: Client
declare const poolClient: PoolClient
declare const either: Pool | Client | PoolClient

describe('query', () => {
  it('accepts every node-postgres client, and a union of them', () => {
    const q = select`SELECT ${pick(users.id)} FROM ${users}`
    expectTypeOf(query(pool)(q)).toEqualTypeOf<Promise<Queried<{ id: number }>>>()
    expectTypeOf(query(client)(q)).toEqualTypeOf<Promise<Queried<{ id: number }>>>()
    expectTypeOf(query(poolClient)(q)).toEqualTypeOf<Promise<Queried<{ id: number }>>>()
    expectTypeOf(query(either)(q)).toEqualTypeOf<Promise<Queried<{ id: number }>>>()
  })

  it('types the rows with what the query selects, through appends', async () => {
    const q = selectAs`SELECT ${all(users)} ,${expr<number>()(sql`1`, 'n')} FROM ${users}`
      .append(where` WHERE ${users.id} = ${1}`)
    const { rows, rowCount } = await query(pool)(q)
    expectTypeOf(rows[0].u_email).toEqualTypeOf<string>()
    expectTypeOf(rows[0].n).toEqualTypeOf<number>()
    expectTypeOf(rowCount).toEqualTypeOf<number | null>()
    // @ts-expect-error the query does not select it
    rows[0].email
  })

  it('reads an untyped query as an open record, as before', async () => {
    const { rows } = await query(pool)(sql`SELECT ${pick(plain.id)} ,count(*) as n FROM ${plain}`)
    expectTypeOf(rows[0]).toEqualTypeOf<Record<string, any>>()
    const counted = await query(pool)(sql`SELECT count(*) as n`)
    expectTypeOf(counted.rows[0].n).toEqualTypeOf<any>()
  })

  it('takes a query, not a string or a bare object', () => {
    // @ts-expect-error a string is not a query
    query(pool)('select 1')
    // @ts-expect-error nor is a config pg would take
    query(pool)({ text: 'select 1', values: [] })
  })

  it('refuses something that is not a client', () => {
    // @ts-expect-error no query method
    query({})
  })
})
