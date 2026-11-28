import { describe, it, expect } from 'vitest'
import { schema, as, alias } from '../src/schema'
import { SYM_COLUMN, SYM_TABLE } from '../src/symbol'

describe('schema', () => {
  describe('table metadata', () => {
    it('sets table name from params', () => {
      const s = schema({ table: 'users', columns: [] })
      expect(s[SYM_TABLE].name).toBe('users')
    })

    it('defaults alias to table name when not provided', () => {
      const s = schema({ table: 'users', columns: [] })
      expect(s[SYM_TABLE].alias).toBe('users')
    })

    it('uses explicit alias when provided', () => {
      const s = schema({ table: 'users', columns: [], alias: 'u' })
      expect(s[SYM_TABLE].alias).toBe('u')
    })

    it('keeps table name unchanged when alias is provided', () => {
      const s = schema({ table: 'users', columns: [], alias: 'u' })
      expect(s[SYM_TABLE].name).toBe('users')
    })
  })

  describe('column metadata', () => {
    it('creates a column entry for each column', () => {
      const s = schema({ table: 'users', columns: ['id', 'email'] })
      expect(s).toHaveProperty('id')
      expect(s).toHaveProperty('email')
    })

    it('sets column name correctly', () => {
      const s = schema({ table: 'users', columns: ['id', 'email'] })
      expect(s.id[SYM_COLUMN].name).toBe('id')
      expect(s.email[SYM_COLUMN].name).toBe('email')
    })

    it('uses table name as prefix when no alias', () => {
      const s = schema({ table: 'users', columns: ['id', 'email'] })
      expect(s.id[SYM_COLUMN].prefix).toBe('users')
      expect(s.email[SYM_COLUMN].prefix).toBe('users')
    })

    it('uses alias as prefix when alias is provided', () => {
      const s = schema({ table: 'users', columns: ['id', 'email'], alias: 'u' })
      expect(s.id[SYM_COLUMN].prefix).toBe('u')
      expect(s.email[SYM_COLUMN].prefix).toBe('u')
    })

    it('handles empty columns array', () => {
      const s = schema({ table: 'users', columns: [] })
      expect(s[SYM_TABLE].name).toBe('users')
    })

    it('handles a single column', () => {
      const s = schema({ table: 'orders', columns: ['total'] })
      expect(s.total[SYM_COLUMN].name).toBe('total')
      expect(s.total[SYM_COLUMN].prefix).toBe('orders')
    })
  })
})

describe('as', () => {
  it('returns prefix_name format', () => {
    const s = schema({ table: 'users', columns: ['id'] })
    expect(as(s.id)).toBe('users_id')
  })

  it('uses alias as prefix when alias is provided', () => {
    const s = schema({ table: 'users', columns: ['email'], alias: 'u' })
    expect(as(s.email)).toBe('u_email')
  })

  it('uses table name as prefix when no alias', () => {
    const s = schema({ table: 'orders', columns: ['total'] })
    expect(as(s.total)).toBe('orders_total')
  })

  it('works with multiple columns independently', () => {
    const s = schema({ table: 'products', columns: ['id', 'name', 'price'] })
    expect(as(s.id)).toBe('products_id')
    expect(as(s.name)).toBe('products_name')
    expect(as(s.price)).toBe('products_price')
  })
})

describe('alias', () => {
  const users = schema({ table: 'users', columns: ['id', 'email'], alias: 'u' })

  it('keeps table name and sets the new alias', () => {
    const a = alias(users, 'author')
    expect(a[SYM_TABLE].name).toBe('users')
    expect(a[SYM_TABLE].alias).toBe('author')
  })

  it('prefixes columns with the new alias', () => {
    const a = alias(users, 'author')
    expect(a.id[SYM_COLUMN]).toEqual({ name: 'id', prefix: 'author' })
    expect(a.email[SYM_COLUMN]).toEqual({ name: 'email', prefix: 'author' })
  })

  it('does not change the original schema', () => {
    alias(users, 'author')
    expect(users[SYM_TABLE].alias).toBe('u')
    expect(users.id[SYM_COLUMN].prefix).toBe('u')
  })

  it('works with as', () => {
    expect(as(alias(users, 'a').id)).toBe('a_id')
  })

  it('keeps column types', () => {
    const a = alias(users, 'a')
    // @ts-expect-error unknown column
    a.nope
  })
})

describe('typed schema', () => {
  it('schema() without arguments returns the schema builder', () => {
    expect(typeof schema()).toBe('function')
  })

  it('builds the same table as the plain form', () => {
    const params = { table: 'users', columns: ['id', 'email'] as const, alias: 'u' }
    const typed = schema<{ id: number; email: string }>()(params)
    const plain = schema(params)
    expect(typed[SYM_TABLE]).toEqual(plain[SYM_TABLE])
    expect(typed.id[SYM_COLUMN]).toEqual(plain.id[SYM_COLUMN])
    expect(Object.keys(typed)).toEqual(Object.keys(plain))
    expect(as(typed.email)).toBe('u_email')
    expect(as(alias(typed, 'a').id)).toBe('a_id')
  })
})
