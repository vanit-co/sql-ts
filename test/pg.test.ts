import { describe, it, expect } from 'vitest'
import { schema, select, pick, where, preparedStatementName } from '../src/index'
import { query } from '../src/pg'

const users = schema<{ id: number; email: string }>()({ table: 'users', columns: ['id', 'email'], alias: 'u' })

// a client that records what it was handed, the way node-postgres reads it
const recorder = () => {
  const seen: Array<{ text: string; values: Array<any>; name?: string }> = []
  return {
    seen,
    client: {
      query: (q: { text: string; values: Array<any>; name?: string }) => {
        seen.push({ text: q.text, values: q.values, name: q.name })
        return Promise.resolve({ rows: [{ id: 1 }], rowCount: 1 })
      },
    },
  }
}

describe('query', () => {
  it('hands the query to the client as it is, and its result back', async () => {
    const { seen, client } = recorder()
    const q = select`SELECT ${pick(users.id)} FROM ${users}`.append(where` WHERE ${users.id} = ${7}`)
    const result = await query(client)(q)
    expect(seen).toEqual([{ text: 'SELECT "u"."id" FROM "users" "u" WHERE "u"."id" = $1', values: [7], name: undefined }])
    expect(result).toEqual({ rows: [{ id: 1 }], rowCount: 1 })
  })

  it('keeps a prepared statement name', async () => {
    const { seen, client } = recorder()
    await query(client)(preparedStatementName(select`SELECT ${pick(users.id)} FROM ${users}`, 'users-ids'))
    expect(seen[0].name).toBe('users-ids')
  })

  it('passes a rejection through', async () => {
    const failing = { query: () => Promise.reject(new Error('relation "users" does not exist')) }
    await expect(query(failing)(select`SELECT 1`)).rejects.toThrow('relation "users" does not exist')
  })
})
