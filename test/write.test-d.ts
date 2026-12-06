import { describe, it, expectTypeOf } from 'vitest'
import { schema, alias, nullable, insert, update, updateAs, raw, type Result } from '../src/index'

// as the generator writes them: what a row reads as, and what an insert takes
type Rows = {
  users: { id: number; email: string; name: string | null; balance: string; active: boolean; total: string }
}
type Inserts = {
  // id has a default, total is generated so it is not here
  users: { id?: number; email: string; name?: string | null; balance: number | string; active?: boolean }
}

const users = schema<Rows['users'], Inserts['users']>()({
  table: 'users', columns: ['id', 'email', 'name', 'balance', 'active', 'total'], alias: 'u',
})
const readOnly = schema<Rows['users']>()({ table: 'users', columns: ['id', 'email'], alias: 'u' })
const plain = schema({ table: 'users', columns: ['id', 'email'] })

describe('insert, with a write type', () => {
  it('takes a row with what is required, values of the column types, raw and columns', () => {
    expectTypeOf(insert(users, { email: 'a', balance: 10 })).toEqualTypeOf<Result>()
    insert(users, { email: 'a', balance: '10.50', name: null, active: true, id: raw('default') })
    insert(users, { email: users.name, balance: 0 })
    insert(users, { email: 'a', balance: 1 }, { email: 'b', balance: 2, name: undefined })
  })

  it('requires what the table requires', () => {
    // @ts-expect-error email is required
    insert(users, { balance: 10 })
    // @ts-expect-error a required value may not be undefined
    insert(users, { email: undefined as string | undefined, balance: 10 })
  })

  it('refuses a wrong type, a null where there is none, and a generated column', () => {
    // @ts-expect-error balance is a number or its text
    insert(users, { email: 'a', balance: true })
    // @ts-expect-error email is not null
    insert(users, { email: null, balance: 1 })
    // @ts-expect-error total is generated
    insert(users, { email: 'a', balance: 1, total: '3' })
    // @ts-expect-error no such column
    insert(users, { email: 'a', balance: 1, nope: 1 })
  })

  it('checks every row', () => {
    // @ts-expect-error the second row has no email
    insert(users, { email: 'a', balance: 1 }, { balance: 2 })
  })

  it('keeps the write type through alias and nullable', () => {
    insert(alias(users, 'x'), { email: 'a', balance: 1 })
    insert(nullable(users), { email: 'a', balance: 1 })
    // @ts-expect-error still required after alias
    insert(alias(users, 'x'), { balance: 1 })
    // @ts-expect-error nullable is for reads: email still takes no null
    insert(nullable(users), { email: null, balance: 1 })
  })
})

describe('update, with a write type', () => {
  it('makes every column optional, with the same value types', () => {
    expectTypeOf(update(users, { name: null })).toEqualTypeOf<Result>()
    updateAs(users, { balance: 3, active: false })
    update(users, { email: users.name })
  })

  it('refuses a wrong type, a null where there is none, and a generated column', () => {
    // @ts-expect-error active is a boolean
    update(users, { active: 'yes' })
    // @ts-expect-error email is not null
    updateAs(users, { email: null })
    // @ts-expect-error total is generated
    update(users, { total: '1' })
  })
})

describe('without a write type', () => {
  it('a typed table takes anything for its columns, as before', () => {
    insert(readOnly, { id: 'whatever', email: null })
    update(readOnly, { email: 1 })
    // @ts-expect-error still no such column
    update(readOnly, { nope: 1 })
  })

  it('a plain table takes anything for its columns, as before', () => {
    insert(plain, { id: {}, email: [] })
    updateAs(plain, { email: 1 })
    // @ts-expect-error still no such column
    insert(plain, { nope: 1 })
  })
})
