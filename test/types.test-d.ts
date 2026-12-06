import { describe, it, expectTypeOf } from 'vitest'
import {
  schema, as, alias, all, pick, expr, insert, update, updateAs, sql, select, selectAs, where, empty, concat,
  type Row, type SelectAsRow, type SchemaTable, type Result, type RowOf,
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
    const q1 = selectAs`SELECT ${all(users, posts)} FROM ${posts}`
    const q2 = select`SELECT ${pick(users.id, posts.title)}`
    expectTypeOf<RowOf<typeof q1>>().toEqualTypeOf<SelectAsRow<typeof users | typeof posts>>()
    expectTypeOf<RowOf<typeof q2>>().toEqualTypeOf<{ id: number; title: string | null }>()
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

describe('inferred rows', () => {
  const count = expr<number>()(sql`select 1`, 'n')

  it('selectAs + all gives alias_column keys', () => {
    const q = selectAs`SELECT ${all(users)} FROM ${users}`
    expectTypeOf<RowOf<typeof q>>().toEqualTypeOf<SelectAsRow<typeof users>>()
    expectTypeOf<RowOf<typeof q>['u_email']>().toEqualTypeOf<string>()
  })

  it('sql and select + pick give bare keys', () => {
    const q1 = sql`SELECT ${pick(users.id)} FROM ${users}`
    const q2 = select`SELECT ${pick(users.id, users.email)} FROM ${users}`
    expectTypeOf<RowOf<typeof q1>>().toEqualTypeOf<{ id: number }>()
    expectTypeOf<RowOf<typeof q2>>().toEqualTypeOf<{ id: number; email: string }>()
  })

  it('expr adds its own key, whatever the tag', () => {
    const q = selectAs`SELECT ${pick(users.id)} ,${count}`
    expectTypeOf<RowOf<typeof q>>().toEqualTypeOf<SelectAsRow<typeof users.id> & { n: number }>()
    expectTypeOf<RowOf<typeof q>['n']>().toEqualTypeOf<number>()
    expectTypeOf<RowOf<typeof q>['u_id']>().toEqualTypeOf<number>()
  })

  it('bare columns, tables and values add nothing', () => {
    const q = selectAs`SELECT ${all(users)} FROM ${users} WHERE ${users.id} = ${1}`
    expectTypeOf<RowOf<typeof q>>().toEqualTypeOf<SelectAsRow<typeof users>>()
  })

  it('reading a key the query did not select is an error', () => {
    const q = select`SELECT ${pick(users.id)} FROM ${users}`
    const row = {} as RowOf<typeof q>
    // @ts-expect-error email was not selected
    row.email
  })

  // TypeScript compares two instances of one generic alias by the variance it
  // measured for the parameter, and measured on a bare mapped type it read as
  // independent: any row passed for any other of the same alias
  it('a row missing a column does not stand in for one that has it', () => {
    const short = selectAs`select ${pick(users.id)}`
    const full = selectAs`select ${all(users)}`
    expectTypeOf<RowOf<typeof short> extends RowOf<typeof full> ? true : false>().toEqualTypeOf<false>()
    expectTypeOf<RowOf<typeof full> extends RowOf<typeof short> ? true : false>().toEqualTypeOf<true>()
    const bareShort = select`select ${pick(users.id)}`
    const bareFull = select`select ${all(users)}`
    expectTypeOf<RowOf<typeof bareShort> extends RowOf<typeof bareFull> ? true : false>().toEqualTypeOf<false>()
    expectTypeOf<SelectAsRow<typeof users.id> extends SelectAsRow<typeof users> ? true : false>().toEqualTypeOf<false>()
    expectTypeOf<Row<typeof users.id> extends Row<typeof users> ? true : false>().toEqualTypeOf<false>()
    const encode = (row: RowOf<typeof full>) => row.u_email
    // @ts-expect-error the short row has no u_email
    encode(null as unknown as RowOf<typeof short>)
  })

  it('append merges what each side selects and keeps it through a where', () => {
    const q = selectAs`SELECT ${all(users)}`
      .append(selectAs` ,${count}`)
      .append(where` FROM ${users} WHERE ${users.id} = ${1}`)
      .append(empty)
    expectTypeOf<RowOf<typeof q>>().toEqualTypeOf<SelectAsRow<typeof users> & { n: number }>()
  })

  it('concat merges the same way', () => {
    const q = concat(selectAs` ,${count}`)(selectAs`SELECT ${all(users)}`)
    expectTypeOf<RowOf<typeof q>>().toEqualTypeOf<SelectAsRow<typeof users> & { n: number }>()
  })

  it('an untyped table leaves the row open', () => {
    const plain = schema({ table: 'p', columns: ['x'] })
    const q = selectAs`SELECT ${all(users, plain)}`
    expectTypeOf<RowOf<typeof q>>().toEqualTypeOf<Record<string, any>>()
  })

  it('a query that selects nothing known reads as an open record', () => {
    expectTypeOf<RowOf<typeof empty>>().toEqualTypeOf<Record<string, any>>()
    expectTypeOf<RowOf<ReturnType<typeof sql>>>().toEqualTypeOf<Record<string, any>>()
    const q = sql`select count(*) as total from ${users}`
    expectTypeOf<RowOf<typeof q>>().toEqualTypeOf<Record<string, any>>()
    expectTypeOf<RowOf<Result>>().toEqualTypeOf<Record<string, any>>()
  })

  it('a nested fragment adds nothing', () => {
    const q = selectAs`SELECT ${all(users)} ,${select`(select ${pick(posts.id)})`}`
    expectTypeOf<RowOf<typeof q>>().toEqualTypeOf<SelectAsRow<typeof users>>()
  })

  it('a typed query is still a Result', () => {
    const q = selectAs`SELECT ${all(users)} FROM ${users}`
    expectTypeOf(q).toMatchTypeOf<Result>()
    const run = (r: Result) => r.text
    run(q)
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
