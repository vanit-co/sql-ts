import { describe, it, expectTypeOf } from 'vitest'
import {
  schema, alias, all, pick, rename, nullable, and, or, joinWith, sql, select, selectAs, where, empty, expr,
  type Row, type RowOf, type SelectAsRow, type Result,
} from '../src/index'

const users = schema<{ id: number; email: string }>()({ table: 'users', columns: ['id', 'email'], alias: 'u' })
const posts = schema<{ id: number; title: string | null }>()({ table: 'posts', columns: ['id', 'title'], alias: 'p' })
const plain = schema({ table: 'plain', columns: ['id'] })

describe('nullable', () => {
  it('adds null to every column of a table, in all() and pick()', () => {
    const p = nullable(posts)
    const q = selectAs`SELECT ${all(users, p)} FROM ${users}`
    expectTypeOf<RowOf<typeof q>>().toEqualTypeOf<{
      u_id: number; u_email: string; p_id: number | null; p_title: string | null
    }>()
    const q2 = select`SELECT ${pick(p.id)}`
    expectTypeOf<RowOf<typeof q2>>().toEqualTypeOf<{ id: number | null }>()
  })

  it('adds null to one column', () => {
    const q = selectAs`SELECT ${pick(users.id, nullable(posts.id))}`
    expectTypeOf<RowOf<typeof q>>().toEqualTypeOf<{ u_id: number; p_id: number | null }>()
  })

  it('composes with alias, either way round', () => {
    const a = nullable(alias(posts, 'pp'))
    expectTypeOf<SelectAsRow<typeof a>>().toEqualTypeOf<{ pp_id: number | null; pp_title: string | null }>()
    const b = alias(nullable(posts), 'pq')
    expectTypeOf<SelectAsRow<typeof b>>().toEqualTypeOf<{ pq_id: number | null; pq_title: string | null }>()
  })

  it('leaves an untyped table as it was', () => {
    expectTypeOf(nullable(plain)).toEqualTypeOf(plain)
  })
})

describe('rename', () => {
  it('takes the type from the column', () => {
    const q = selectAs`SELECT ${rename(posts.title, 'headline')} ,${rename(users.id, 'user_id')}`
    expectTypeOf<RowOf<typeof q>>().toEqualTypeOf<{ headline: string | null } & { user_id: number }>()
  })

  it('takes null from a nullable column', () => {
    const q = select`SELECT ${rename(nullable(users.email), 'login')}`
    expectTypeOf<RowOf<typeof q>>().toEqualTypeOf<{ login: string | null }>()
  })

  it('merges with the rest of the select list', () => {
    const q = selectAs`SELECT ${all(users)} ,${rename(posts.title, 'headline')}`
    expectTypeOf<RowOf<typeof q>>().toEqualTypeOf<SelectAsRow<typeof users> & { headline: string | null }>()
  })

  it('reads any from an untyped column', () => {
    const q = select`SELECT ${rename(plain.id, 'x')}`
    expectTypeOf<RowOf<typeof q>>().toEqualTypeOf<{ x: any }>()
  })
})

describe('combinators', () => {
  it('conditions add nothing to the row', () => {
    const q = selectAs`SELECT ${all(users)} FROM ${users}`
      .append(where` WHERE ${and(where`${users.id} = ${1}`, undefined, empty, or())}`)
    expectTypeOf<RowOf<typeof q>>().toEqualTypeOf<{ u_id: number; u_email: string }>()
  })

  it('joinWith merges the rows of a select list built from parts', () => {
    const list = joinWith(' ,')([select`${pick(users.id)}`, undefined, select`${expr<boolean>()(sql`true`, 'ok')}`])
    expectTypeOf<RowOf<typeof list>>().toEqualTypeOf<Row<typeof users.id> & { ok: boolean }>()
    expectTypeOf<RowOf<typeof list>['id']>().toEqualTypeOf<number>()
  })

  it('a list of unknown length is untyped, and still a Result', () => {
    const parts: Array<Result> = []
    expectTypeOf(joinWith(' ,')(parts)).toEqualTypeOf<Result>()
    expectTypeOf(and(...parts)).toEqualTypeOf<Result>()
  })

  it('takes fragments and undefined only', () => {
    // @ts-expect-error a value is not a condition
    and(1)
    // @ts-expect-error a string is not a condition
    joinWith(' ,')(['x'])
  })
})
