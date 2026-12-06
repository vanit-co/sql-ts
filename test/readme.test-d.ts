// The README's claims about types, as it writes them. Change one and change the
// other.
import { describe, it, expectTypeOf } from 'vitest'
import {
  schema, alias, as, sql, select, selectAs, where, join, all, pick, expr, rename, nullable, joinWith,
  insert, update, raw,
  type RowOf, type Row, type SelectAsRow,
} from '../src/index'
import { query } from '../src/pg'
import type { Pool } from 'pg'

// what `pg.query<R>(q)` gives back, without the driver
declare const pg: { query: <R>(q: unknown) => Promise<{ rows: Array<R> }> }

// A row with an expr is the intersection of its parts; the README shows it flat
type Flat<T> = { [K in keyof T]: T[K] }

describe('Getting started', () => {
  it('a misspelt column is a compile error', () => {
    const users = schema({ table: 'users', columns: ['id', 'email', 'name'], alias: 'u' })
    // @ts-expect-error: users.emial does not exist
    users.emial
  })
})

describe('Typed result rows', () => {
  const users = schema<{ id: number; email: string }>()({ table: 'users', columns: ['id', 'email'], alias: 'u' })
  const posts = schema<{ id: number; user_id: number; title: string | null }>()({ table: 'posts', columns: ['id', 'user_id', 'title'], alias: 'p' })

  it('RowOf a joined selectAs', async () => {
    const q = selectAs`SELECT ${all(users, posts)} FROM ${posts}`
      .append(join` JOIN ${users} ON ${posts.user_id} = ${users.id}`)

    expectTypeOf<RowOf<typeof q>>().toEqualTypeOf<{ u_id: number; u_email: string; p_id: number; p_user_id: number; p_title: string | null }>()

    const { rows } = await pg.query<RowOf<typeof q>>(q)
    expectTypeOf(rows[0].p_title).toEqualTypeOf<string | null>()
    expectTypeOf(rows[0][as(posts.title)]).toEqualTypeOf<string | null>()
    expectTypeOf(as(posts.title)).toEqualTypeOf<'p_title'>()
  })

  it('columns must be keys of the type record', () => {
    // @ts-expect-error: 'emial' is not a key of the record
    schema<{ id: number; email: string }>()({ table: 'users', columns: ['id', 'emial'] })
  })

  it('alias keeps the types and renames the keys', () => {
    const author = alias(users, 'author')
    expectTypeOf<SelectAsRow<typeof author>>().toEqualTypeOf<{ author_id: number; author_email: string }>()
    expectTypeOf(as(author.id)).toEqualTypeOf<'author_id'>()
  })

  it('row shapes without a query', () => {
    expectTypeOf<SelectAsRow<typeof users | typeof posts.title>>().toEqualTypeOf<{ u_id: number; u_email: string; p_title: string | null }>()
    expectTypeOf<Row<typeof users>>().toEqualTypeOf<{ id: number; email: string }>()
  })

  it('RowOf: what contributes to the row', async () => {
    const q = selectAs`SELECT ${all(users)} FROM ${users}`
      .append(where` WHERE ${users.id} = ${7}`)
    expectTypeOf<RowOf<typeof q>>().toEqualTypeOf<{ u_id: number; u_email: string }>()

    const q2 = select`SELECT ${pick(users.email)} FROM ${users}`
    expectTypeOf<RowOf<typeof q2>>().toEqualTypeOf<{ email: string }>()

    const { rows } = await pg.query<RowOf<typeof q>>(q)
    expectTypeOf(rows[0].u_email).toEqualTypeOf<string>()
    // @ts-expect-error: the query doesn't select it
    rows[0].u_name
  })

  it('expr', () => {
    const postCount = select`select count(*)::int from ${posts} where ${posts.user_id} = ${users.id}`

    const q = selectAs`SELECT ${all(users)} ,${expr<number>()(postCount, 'post_count')} FROM ${users}`
    expectTypeOf<Flat<RowOf<typeof q>>>().toEqualTypeOf<{ u_id: number; u_email: string; post_count: number }>()
  })

  it('a generated Rows type feeds schema', () => {
    type Rows = {
      users: {
        id: number
        email: string
        created_at: Date
      }
    }
    const users = schema<Rows['users']>()({ table: 'users', columns: ['id', 'email', 'created_at'], alias: 'u' })
    const q = selectAs`SELECT ${all(users)} FROM ${users}`
    expectTypeOf<RowOf<typeof q>>().toEqualTypeOf<{ u_id: number; u_email: string; u_created_at: Date }>()
  })

  it('rename takes the column type', () => {
    const q = select`SELECT ${pick(posts.id)} ,${rename(users.email, 'author_email')} FROM ${posts}`
      .append(join` JOIN ${users} ON ${users.id} = ${posts.user_id}`)
    expectTypeOf<Flat<RowOf<typeof q>>>().toEqualTypeOf<{ id: number; author_email: string }>()
  })

  it('nullable adds null to a left-joined table', () => {
    const author = nullable(users)
    const q = selectAs`SELECT ${all(posts, author)} FROM ${posts}`
      .append(join` LEFT JOIN ${author} ON ${author.id} = ${posts.user_id}`)
    expectTypeOf<RowOf<typeof q>>().toEqualTypeOf<{
      p_id: number; p_user_id: number; p_title: string | null; u_id: number | null; u_email: string | null
    }>()
  })

  it('nullable composes with alias and rename', () => {
    const a = nullable(alias(users, 'author'))
    expectTypeOf<SelectAsRow<typeof a>>().toEqualTypeOf<{ author_id: number | null; author_email: string | null }>()
    const q = select`SELECT ${rename(nullable(users.email), 'author_email')}`
    expectTypeOf<RowOf<typeof q>>().toEqualTypeOf<{ author_email: string | null }>()
  })

  it('query types the rows on node-postgres', async () => {
    const pool = {} as Pool
    const q = selectAs`SELECT ${all(users)} FROM ${users}`
      .append(where` WHERE ${users.id} = ${7}`)
    const { rows, rowCount } = await query(pool)(q)
    expectTypeOf(rows[0].u_email).toEqualTypeOf<string>()
    expectTypeOf(rowCount).toEqualTypeOf<number | null>()
    // @ts-expect-error: the query doesn't select it
    rows[0].u_name
  })

  it('typed writes', () => {
    type Rows = { users: { id: number; email: string; name: string | null; created_at: Date } }
    type Inserts = { users: { email: string; name?: string | null; created_at?: Date | string } }
    const users = schema<Rows['users'], Inserts['users']>()({ table: 'users', columns: ['id', 'email', 'name', 'created_at'], alias: 'u' })

    insert(users, { email: 'ada@example.com', created_at: raw('now()') })
    // @ts-expect-error: email is required
    insert(users, { name: 'Ada' })
    // @ts-expect-error: id is generated always
    insert(users, { id: 1, email: 'ada@example.com' })
    // @ts-expect-error: email is not null
    update(users, { email: null })
    update(users, { name: null })
  })

  it('generate inserts and columns feed schema', () => {
    type Rows = { users: { id: number; email: string; created_at: Date } }
    type Inserts = { users: { email: string; created_at?: Date | string } }
    const columns = { users: ['id', 'email', 'created_at'] } as const
    const users = schema<Rows['users'], Inserts['users']>()({ table: 'users', columns: columns.users, alias: 'u' })
    const q = selectAs`SELECT ${all(users)} FROM ${users}`
    expectTypeOf<RowOf<typeof q>>().toEqualTypeOf<{ u_id: number; u_email: string; u_created_at: Date }>()
    insert(users, { email: 'a' })
  })

  it('joinWith keeps the row of each part', () => {
    const columns = joinWith(' ,')([select`${pick(posts.id)}`, undefined, select`${expr<boolean>()(sql`true`, 'ok')}`])
    expectTypeOf<Flat<RowOf<typeof columns>>>().toEqualTypeOf<{ id: number; ok: boolean }>()
  })
})
