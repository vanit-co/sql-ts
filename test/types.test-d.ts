import { describe, it, expectTypeOf } from 'vitest'
import {
  schema, as, alias, all, pick, insert, update, updateAs, sql, select, selectAs, where,
  type Row, type SelectAsRow, type SchemaTable, type Result,
} from '../src/index'

const users = schema<{ id: number; email: string; created_at: Date }>()({
  table: 'users', columns: ['id', 'email'], alias: 'u',
})
const posts = schema<{ id: number; title: string | null }>()({
  table: 'posts', columns: ['id', 'title'],
})

describe('typed schema', () => {
  it('SelectAsRow of tables uses alias_column keys', () => {
    expectTypeOf<SelectAsRow<typeof users | typeof posts>>().toEqualTypeOf<{
      u_id: number
      u_email: string
      posts_id: number
      posts_title: string | null
    }>()
  })

  it('SelectAsRow of picked columns', () => {
    expectTypeOf<SelectAsRow<typeof users.email | typeof posts.title>>().toEqualTypeOf<{
      u_email: string
      posts_title: string | null
    }>()
  })

  it('Row uses bare column names', () => {
    expectTypeOf<Row<typeof users>>().toEqualTypeOf<{ id: number; email: string }>()
  })

  it('as() returns the literal key', () => {
    expectTypeOf(as(users.id)).toEqualTypeOf<'u_id'>()
    expectTypeOf(as(posts.title)).toEqualTypeOf<'posts_title'>()
  })

  it('as() keys index a SelectAsRow', () => {
    const row = {} as SelectAsRow<typeof users>
    expectTypeOf(row[as(users.email)]).toEqualTypeOf<string>()
  })

  it('alias() re-prefixes and keeps value types', () => {
    const author = alias(users, 'author')
    expectTypeOf(as(author.id)).toEqualTypeOf<'author_id'>()
    expectTypeOf<SelectAsRow<typeof author>>().toEqualTypeOf<{ author_id: number; author_email: string }>()
  })

  it('rejects columns missing from the type record', () => {
    // @ts-expect-error 'emial' is not a key of the record
    schema<{ id: number; email: string }>()({ table: 'users', columns: ['id', 'emial'] })
  })

  it('typed tables work with every builder', () => {
    expectTypeOf(selectAs`SELECT ${all(users, posts)} FROM ${posts}`).toEqualTypeOf<Result>()
    expectTypeOf(select`SELECT ${pick(users.id, posts.title)}`).toEqualTypeOf<Result>()
    expectTypeOf(where`WHERE ${users.id} = ${1}`).toEqualTypeOf<Result>()
    expectTypeOf(insert(users, { id: 1, email: 'a' })).toEqualTypeOf<Result>()
    expectTypeOf(update(users, { email: 'b' })).toEqualTypeOf<Result>()
    // @ts-expect-error unknown column in insert
    insert(users, { nope: 1 })
    // @ts-expect-error unknown column in update
    update(users, { nope: 1 })
    expectTypeOf(updateAs(users, { email: 'b' })).toEqualTypeOf<Result>()
    // @ts-expect-error unknown column in updateAs
    updateAs(users, { nope: 1 })
  })
})

describe('untyped schema keeps its previous types', () => {
  const plain = schema({ table: 'users', columns: ['id', 'email'], alias: 'u' })

  it('is a SchemaTable', () => {
    expectTypeOf(plain).toEqualTypeOf<SchemaTable<'id' | 'email'>>()
    expectTypeOf(alias(plain, 'a')).toEqualTypeOf<SchemaTable<'id' | 'email'>>()
  })

  it('as() still returns string', () => {
    expectTypeOf(as(plain.id)).toEqualTypeOf<string>()
    let k = as(plain.id)
    k = 'anything'
    expectTypeOf(k).toEqualTypeOf<string>()
  })

  it('columns of the same table stay interchangeable', () => {
    let c = plain.id
    c = plain.email
    expectTypeOf(c).toEqualTypeOf(plain.id)
  })

  it('row helpers give nothing for untyped tables', () => {
    expectTypeOf<SelectAsRow<typeof plain>>().toEqualTypeOf<{}>()
  })

  it('explicit type argument still works', () => {
    expectTypeOf(schema<'id'>({ table: 't', columns: ['id'] })).toEqualTypeOf<SchemaTable<'id'>>()
  })

  it('typed tables are assignable to SchemaTable', () => {
    expectTypeOf(users).toMatchTypeOf<SchemaTable<'id' | 'email'>>()
    expectTypeOf(sql`SELECT ${users.id}`).toEqualTypeOf<Result>()
  })

  it('updateAs accepts an untyped table', () => {
    expectTypeOf(updateAs(plain, { email: 'b' })).toEqualTypeOf<Result>()
    // @ts-expect-error unknown column in updateAs
    updateAs(plain, { nope: 1 })
  })
})
