import { describe, it, expect } from 'vitest'
import { and, or, joinWith } from '../src/combinator'
import { schema, nullable } from '../src/schema'
import { rename, pick } from '../src/wildcard'
import { empty, sql, select, selectAs, where, update, updateAs } from '../src/statement'

const users = schema<{ id: number; email: string; name: string | null }>()({
  table: 'users', columns: ['id', 'email', 'name'], alias: 'u',
})

describe('and', () => {
  it('wraps each condition and the whole', () => {
    const q = where` WHERE ${and(where`${users.id} = ${1}`, where`${users.email} = ${'a'}`)}`
    expect(q.text).toBe(' WHERE (("u"."id" = $1) and ("u"."email" = $2))')
    expect(q.values).toEqual([1, 'a'])
  })

  it('leaves out undefined and empty conditions', () => {
    const q = where` WHERE ${and(undefined, where`${users.id} = ${1}`, empty, sql`  `)}`
    expect(q.text).toBe(' WHERE (("u"."id" = $1))')
    expect(q.values).toEqual([1])
  })

  it('is true when no condition is present', () => {
    expect(where` WHERE ${and()}`.text).toBe(' WHERE true')
    expect(where` WHERE ${and(undefined, empty)}`.text).toBe(' WHERE true')
  })

  it('keeps an or inside it meaning what it says', () => {
    const q = where` WHERE ${and(where`${users.id} = ${1}`, or(where`${users.name} is null`, where`${users.email} = ${'a'}`))}`
    expect(q.text).toBe(' WHERE (("u"."id" = $1) and ((("u"."name" is null) or ("u"."email" = $2))))')
    expect(q.values).toEqual([1, 'a'])
  })

  it('leaves out a group with nothing in it, rather than reading it as false', () => {
    const q = where` WHERE ${and(where`${users.id} = ${1}`, or(undefined, empty))}`
    expect(q.text).toBe(' WHERE (("u"."id" = $1))')
    expect(where` WHERE ${and(or(), and())}`.text).toBe(' WHERE true')
    expect(where` WHERE ${or(and())}`.text).toBe(' WHERE false')
  })

  it('keeps a true or false written by hand', () => {
    expect(where` WHERE ${and(sql`false`)}`.text).toBe(' WHERE ((false))')
  })

  it('works with the dialect of each fragment', () => {
    const q = where` WHERE ${and(where`${users.id} = ${1}`)}`
    expect(q.sql).toBe(' WHERE ((`u`.`id` = ?))')
  })
})

describe('or', () => {
  it('is false when no condition is present', () => {
    expect(where` WHERE ${or()}`.text).toBe(' WHERE false')
  })

  it('joins a list spread into it', () => {
    const cols = [users.id, users.name]
    const q = where` WHERE ${or(...cols.map(c => where`${c} is not null`))}`
    expect(q.text).toBe(' WHERE (("u"."id" is not null) or ("u"."name" is not null))')
  })
})

describe('joinWith', () => {
  it('puts the separator between the parts present', () => {
    const q = joinWith(' ,')([select`${users.id}`, undefined, empty, select`${users.email}`])
    expect(q.text).toBe('"u"."id" ,"u"."email"')
  })

  it('numbers the values of every part in order', () => {
    const q = joinWith(' and ')([where`${users.id} = ${1}`, where`${users.email} = ${'a'}`])
    expect(q.text).toBe('"u"."id" = $1 and "u"."email" = $2')
    expect(q.values).toEqual([1, 'a'])
  })

  it('joins nothing into the empty fragment', () => {
    expect(joinWith(' ,')([]).text).toBe('')
    expect(joinWith(' ,')([undefined, empty]).text).toBe('')
  })
})

describe('rename', () => {
  it('selects the column qualified, under the name', () => {
    expect(selectAs`SELECT ${rename(users.email, 'login')} FROM ${users}`.text)
      .toBe('SELECT ("u"."email") as "login" FROM "users" "u"')
  })

  it('stays qualified inside the sql tag', () => {
    expect(sql`SELECT ${rename(users.email, 'login')}`.text).toBe('SELECT ("u"."email") as "login"')
  })

  it('renders the same as pick but for the name', () => {
    const q = select`SELECT ${pick(users.id)} ,${rename(users.email, 'login')} FROM ${users}`
    expect(q.text).toBe('SELECT "u"."id" ,("u"."email") as "login" FROM "users" "u"')
  })
})

describe('nullable', () => {
  it('renders a table and a column exactly as before', () => {
    const u = nullable(users)
    expect(selectAs`SELECT ${pick(u.id)} FROM ${u}`.text).toBe(selectAs`SELECT ${pick(users.id)} FROM ${users}`.text)
    expect(select`${nullable(users.email)}`.text).toBe('"u"."email"')
  })
})

describe('update with nothing to set', () => {
  it('throws, naming the table', () => {
    expect(() => update(users, {})).toThrow('update of "users": no column to set')
    expect(() => update(users, { email: undefined })).toThrow('no column to set')
    expect(() => updateAs(users, { name: undefined })).toThrow('no column to set')
  })

  it('still sets null', () => {
    expect(update(users, { name: null }).text).toBe('update "users" set "name" = $1')
  })
})
