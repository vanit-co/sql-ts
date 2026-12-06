// The README's examples, copied as the README writes them, with the outputs it
// shows. Change one and change the other: a failure here is a wrong example in
// the README. An output the README wraps is one line here.
import { describe, it, expect } from 'vitest'
import { DatabaseSync } from 'node:sqlite'
import {
  schema, alias, sql, select, selectAs, where, join, orderBy, groupBy, having,
  all, pick, as, expr, insert, update, updateAs, empty, concat, raw,
  rename, nullable, and, or, joinWith,
  preparedStatementName, toPostgres, toMysql,
} from '../src/index'
import { query } from '../src/pg'
import { generate } from '../src/generate'

describe('In 30 seconds', () => {
  const users = schema({ table: 'users', columns: ['id', 'email'], alias: 'u' })
  const posts = schema({ table: 'posts', columns: ['id', 'user_id', 'title'], alias: 'p' })

  const postsQuery = (userId?: number) =>
    selectAs`SELECT ${all(users, posts)} FROM ${posts}`
      .append(join` JOIN ${users} ON ${posts.user_id} = ${users.id}`)
      .append(userId ? where` WHERE ${users.id} = ${userId}` : empty)

  it('builds the query for both dialects', () => {
    const q = postsQuery(7)
    expect(q.text).toMatch(/^SELECT "u"\."id" as "u_id" ,"u"\."email" as "u_email" ,"p"\."id" as "p_id" .* WHERE "u"\."id" = \$1$/)
    expect(q.sql).toMatch(/^SELECT `u`\.`id` as `u_id` .* WHERE `u`\.`id` = \?$/)
    expect(q.values).toEqual([7])
  })
})

describe('Getting started', () => {
  // 1. Describe your tables
  const users = schema({ table: 'users', columns: ['id', 'email', 'name'], alias: 'u' })
  const posts = schema({ table: 'posts', columns: ['id', 'user_id', 'title'], alias: 'p' })

  it('2. write a query', () => {
    const q = select`SELECT ${users.id}, ${users.email} FROM ${users}`
      .append(where` WHERE ${users.email} = ${'ada@example.com'}`)

    expect(q.text).toBe('SELECT "u"."id", "u"."email" FROM "users" "u" WHERE "u"."email" = $1')
    expect(q.sql).toBe('SELECT `u`.`id`, `u`.`email` FROM `users` `u` WHERE `u`.`email` = ?')
    expect(q.values).toEqual(['ada@example.com'])
  })

  it('3. run it (SQLite: .sql and the spread values)', () => {
    const db = new DatabaseSync(':memory:')
    db.exec('create table users (id integer primary key, email text, name text)')
    db.prepare("insert into users values (1, 'ada@example.com', 'Ada')").run()
    const q = select`SELECT ${users.id}, ${users.email} FROM ${users}`
      .append(where` WHERE ${users.email} = ${'ada@example.com'}`)
    const rows = db.prepare(q.sql).all(...q.values)
    expect(rows.map(r => ({ ...r }))).toEqual([{ id: 1, email: 'ada@example.com' }])
  })

  it('4. read the rows', () => {
    const q = selectAs`SELECT ${all(users, posts)} FROM ${posts}`
      .append(join` JOIN ${users} ON ${users.id} = ${posts.user_id}`)

    expect(q.text).toBe(
      'SELECT "u"."id" as "u_id" ,"u"."email" as "u_email" ,"u"."name" as "u_name"'
      + ' ,"p"."id" as "p_id" ,"p"."user_id" as "p_user_id" ,"p"."title" as "p_title"'
      + ' FROM "posts" "p" JOIN "users" "u" ON "u"."id" = "p"."user_id"'
    )
    expect(as(posts.title)).toBe('p_title')
    expect(as(users.email)).toBe('u_email')
  })

  it('5. add conditions', () => {
    const findPosts = ({ userId, title }: { userId?: number; title?: string }) =>
      selectAs`SELECT ${all(posts)} FROM ${posts}`
        .append(where` WHERE true`)
        .append(userId !== undefined ? where` AND ${posts.user_id} = ${userId}` : empty)
        .append(title !== undefined ? where` AND ${posts.title} ILIKE ${`%${title}%`}` : empty)
        .append(orderBy` ORDER BY ${posts.id} DESC`)

    expect(findPosts({ userId: 7 }).text).toBe(
      'SELECT "p"."id" as "p_id" ,"p"."user_id" as "p_user_id" ,"p"."title" as "p_title" FROM "posts" "p"'
      + ' WHERE true AND "p"."user_id" = $1 ORDER BY "p"."id" DESC'
    )
    expect(findPosts({ userId: 7, title: 'sql' }).values).toEqual([7, '%sql%'])
  })

  it('5. undefined is dropped, null is bound', () => {
    const cond = false
    const q = select`SELECT ${users.id} FROM ${users}${cond ? where` WHERE true` : undefined}`
    expect(q.text).toBe('SELECT "u"."id" FROM "users" "u"')
    expect(sql`SELECT ${null}`.values).toEqual([null])
  })

  it('6. write data', () => {
    const add = insert(users, { email: 'ada@example.com', name: 'Ada' })
      .append(sql` RETURNING ${users.id}`)
    expect(add.text).toBe('insert into "users" ("email" ,"name") values ($1 ,$2) RETURNING "id"')
    expect(add.values).toEqual(['ada@example.com', 'Ada'])

    const rename = updateAs(users, { name: 'Ada Lovelace', email: undefined })
      .append(where` WHERE ${users.id} = ${1}`)
    expect(rename.text).toBe('update "users" as "u" set "name" = $1 WHERE "u"."id" = $2')
    expect(rename.values).toEqual(['Ada Lovelace', 1])
  })
})

describe('Which tag do I use?', () => {
  const users = schema({ table: 'users', columns: ['id', 'email', 'name'], alias: 'u' })
  const posts = schema({ table: 'posts', columns: ['id', 'user_id', 'title'], alias: 'p' })

  it('renders tables and columns per tag', () => {
    expect(sql`${users} ${users.email}`.text).toBe('"users" "email"')
    expect(select`${users} ${users.email}`.text).toBe('"users" "u" "u"."email"')
    for (const tag of [where, join, orderBy, groupBy, having])
      expect(tag`${users} ${users.email}`.text).toBe('"users" "u" "u"."email"')
    expect(selectAs`${users} ${users.email}`.text).toBe('"users" "u" "u"."email" as "u_email"')
  })

  it('helpers', () => {
    expect(as(users.email)).toBe('u_email')
    expect(selectAs`${pick(users.id, posts.title)}`.text).toBe('"u"."id" as "u_id" ,"p"."title" as "p_title"')
    expect(sql`${expr<number>()(sql`1`, 'name')}`.text).toBe('(1) as "name"')
    expect(sql`${raw('now()')}`.text).toBe('now()')
  })
})

describe('Reference', () => {
  const users = schema({ table: 'users', columns: ['id', 'email', 'name'], alias: 'u' })
  const posts = schema({ table: 'posts', columns: ['id', 'user_id', 'title'], alias: 'p' })

  describe('Schema', () => {
    it('defaults the alias to the table name', () => {
      const plain = schema({ table: 'users', columns: ['email'] })
      expect(select`${plain} ${plain.email}`.text).toBe('"users" "users" "users"."email"')
    })

    it('alias: the same table twice', () => {
      const people = schema({ table: 'users', columns: ['id', 'email'] })
      const reviews = schema({ table: 'reviews', columns: ['author_id', 'reviewer_id'], alias: 'r' })

      const author   = alias(people, 'author')
      const reviewer = alias(people, 'reviewer')

      const q = selectAs`SELECT ${pick(author.email, reviewer.email)} FROM ${reviews}`
        .append(join` JOIN ${author} ON ${reviews.author_id} = ${author.id}`)
        .append(join` JOIN ${reviewer} ON ${reviews.reviewer_id} = ${reviewer.id}`)

      expect(q.text).toBe(
        'SELECT "author"."email" as "author_email" ,"reviewer"."email" as "reviewer_email" FROM "reviews" "r"'
        + ' JOIN "users" "author" ON "r"."author_id" = "author"."id"'
        + ' JOIN "users" "reviewer" ON "r"."reviewer_id" = "reviewer"."id"'
      )
      expect(select`${people.email}`.text).toBe('"users"."email"')
    })
  })

  describe('The result object', () => {
    it('append leaves the original unchanged', () => {
      const base = sql`SELECT 1`
      base.append(sql` FROM ${users}`)
      expect(base.text).toBe('SELECT 1')
    })
  })

  describe('Template tags', () => {
    it('sql', () => {
      const q = sql`SELECT ${users.email} FROM ${users} WHERE ${users.id} = ${42}`
      expect(q.text).toBe('SELECT "email" FROM "users" WHERE "id" = $1')
      expect(q.values).toEqual([42])
    })

    it('select', () => {
      expect(select`SELECT ${users.email} FROM ${users}`.text).toBe('SELECT "u"."email" FROM "users" "u"')
    })

    it('selectAs', () => {
      expect(selectAs`SELECT ${users.email} FROM ${users}`.text).toBe('SELECT "u"."email" as "u_email" FROM "users" "u"')
    })

    it('where, join, orderBy, groupBy, having', () => {
      const q = select`SELECT ${users.email}, COUNT(*) FROM ${posts}`
        .append(join` JOIN ${users} ON ${users.id} = ${posts.user_id}`)
        .append(where` WHERE ${posts.title} ILIKE ${'%sql%'}`)
        .append(groupBy` GROUP BY ${users.email}`)
        .append(having` HAVING COUNT(*) > ${1}`)
        .append(orderBy` ORDER BY ${users.email}`)

      expect(q.text).toBe(
        'SELECT "u"."email", COUNT(*) FROM "posts" "p" JOIN "users" "u" ON "u"."id" = "p"."user_id"'
        + ' WHERE "p"."title" ILIKE $1 GROUP BY "u"."email" HAVING COUNT(*) > $2 ORDER BY "u"."email"'
      )
      expect(q.values).toEqual(['%sql%', 1])
    })
  })

  describe('Column helpers', () => {
    it('all', () => {
      expect(select`SELECT ${all(users)}`.text).toBe('SELECT "u"."id" ,"u"."email" ,"u"."name"')
      expect(selectAs`SELECT ${all(users, posts)}`.text).toBe(
        'SELECT "u"."id" as "u_id" ,"u"."email" as "u_email" ,"u"."name" as "u_name"'
        + ' ,"p"."id" as "p_id" ,"p"."user_id" as "p_user_id" ,"p"."title" as "p_title"'
      )
    })

    it('pick', () => {
      expect(selectAs`SELECT ${pick(users.email, posts.title)}`.text).toBe('SELECT "u"."email" as "u_email" ,"p"."title" as "p_title"')
    })

    it('as', () => {
      expect(as(users.email)).toBe('u_email')
      expect(as(posts.title)).toBe('p_title')
    })
  })

  describe('Typed result rows', () => {
    const users = schema<{ id: number; email: string }>()({ table: 'users', columns: ['id', 'email'], alias: 'u' })
    const posts = schema<{ id: number; user_id: number; title: string | null }>()({ table: 'posts', columns: ['id', 'user_id', 'title'], alias: 'p' })

    it('expr', () => {
      const postCount = select`select count(*)::int from ${posts} where ${posts.user_id} = ${users.id}`

      const q = selectAs`SELECT ${all(users)} ,${expr<number>()(postCount, 'post_count')} FROM ${users}`
      expect(q.text).toBe(
        'SELECT "u"."id" as "u_id" ,"u"."email" as "u_email"'
        + ' ,(select count(*)::int from "posts" "p" where "p"."user_id" = "u"."id") as "post_count" FROM "users" "u"'
      )
    })

    it('rename', () => {
      const q = select`SELECT ${pick(posts.id)} ,${rename(users.email, 'author_email')} FROM ${posts}`
        .append(join` JOIN ${users} ON ${users.id} = ${posts.user_id}`)
      expect(q.text).toBe('SELECT "p"."id" ,("u"."email") as "author_email" FROM "posts" "p" JOIN "users" "u" ON "u"."id" = "p"."user_id"')
    })

    it('nullable', () => {
      const author = nullable(users)
      const q = selectAs`SELECT ${all(posts, author)} FROM ${posts}`
        .append(join` LEFT JOIN ${author} ON ${author.id} = ${posts.user_id}`)
      expect(q.text).toBe(
        'SELECT "p"."id" as "p_id" ,"p"."user_id" as "p_user_id" ,"p"."title" as "p_title" ,"u"."id" as "u_id" ,"u"."email" as "u_email"'
        + ' FROM "posts" "p" LEFT JOIN "users" "u" ON "u"."id" = "p"."user_id"'
      )
    })

    it('query hands the query to the client unchanged', async () => {
      const seen: Array<unknown> = []
      const pool = { query: (q: { text: string; values: Array<any> }) => (seen.push(q.text), Promise.resolve({ rows: [], rowCount: 0 })) }
      const q = selectAs`SELECT ${all(users)} FROM ${users}`.append(where` WHERE ${users.id} = ${7}`)
      expect(await query(pool)(q)).toEqual({ rows: [], rowCount: 0 })
      expect(seen).toEqual(['SELECT "u"."id" as "u_id" ,"u"."email" as "u_email" FROM "users" "u" WHERE "u"."id" = $1'])
    })

    it('generate with inserts and columns', () => {
      const base = { table_schema: 'public', table_name: 'users', data_type: 'x', enum_labels: null, is_identity: 'NO', identity_generation: null, is_generated: 'NEVER', is_updatable: 'YES' }
      const text = generate([
        { ...base, column_name: 'id', ordinal_position: 1, is_nullable: 'NO', udt_name: 'int4', column_default: null, is_identity: 'YES', identity_generation: 'ALWAYS' }
        , { ...base, column_name: 'email', ordinal_position: 2, is_nullable: 'NO', udt_name: 'text', column_default: null }
        , { ...base, column_name: 'created_at', ordinal_position: 3, is_nullable: 'NO', udt_name: 'timestamptz', column_default: 'now()' }
      ], { inserts: true, columns: true })
      expect(text).toContain([
        'export type Inserts = {'
        , '  users: {'
        , '    email: string'
        , '    created_at?: Date | string'
        , '  }'
        , '}'
        , ''
        , 'export const columns = {'
        , '  users: ["id", "email", "created_at"],'
        , '} as const'
      ].join('\n'))
    })
  })

  describe('Statement builders', () => {
    it('insert', () => {
      expect(insert(users, { id: 1, email: 'alice@example.com' }).text)
        .toBe('insert into "users" ("id" ,"email") values ($1 ,$2)')

      const many = insert(users, { id: 1, email: 'alice@example.com' }, { id: 2, email: 'bob@example.com' })
      expect(many.text).toBe('insert into "users" ("id" ,"email") values ($1 ,$2) ,($3 ,$4)')
      expect(many.values).toEqual([1, 'alice@example.com', 2, 'bob@example.com'])

      const q = insert(users, { id: raw("nextval('users_id_seq')"), email: 'alice@example.com' })
      expect(q.text).toBe(`insert into "users" ("id" ,"email") values (nextval('users_id_seq') ,$1)`)
      expect(q.values).toEqual(['alice@example.com'])
    })

    it('update', () => {
      const q = update(users, { email: 'new@example.com' }).append(sql` WHERE ${users.id} = ${7}`)
      expect(q.text).toBe('update "users" set "email" = $1 WHERE "id" = $2')
      expect(q.values).toEqual(['new@example.com', 7])

      const r = update(users, { id: raw('id + 1'), email: null })
      expect(r.text).toBe('update "users" set "id" = id + 1 ,"email" = $1')
      expect(r.values).toEqual([null])

      expect(update(users, { email: users.id }).text).toBe('update "users" set "email" = "id"')

      expect(() => update(users, { email: undefined })).toThrow('update of "users": no column to set')
    })

    it('updateAs', () => {
      const q = updateAs(users, { email: 'new@example.com' })
        .append(where` WHERE ${users.id} = ${42}`)
      expect(q.text).toBe('update "users" as "u" set "email" = $1 WHERE "u"."id" = $2')
      expect(q.sql).toBe('update `users` as `u` set `email` = ? WHERE `u`.`id` = ?')
      expect(q.values).toEqual(['new@example.com', 42])

      const plain = schema({ table: 'users', columns: ['email'] })
      expect(updateAs(plain, { email: 'x' }).text).toBe('update "users" as "users" set "email" = $1')
    })
  })

  describe('Composing queries', () => {
    it('append and concat', () => {
      const base = select`SELECT ${users.id} FROM ${users}`

      expect(base.append(where` WHERE ${users.id} = ${5}`).text).toBe('SELECT "u"."id" FROM "users" "u" WHERE "u"."id" = $1')
      expect(concat(where` WHERE ${users.id} = ${5}`)(base).text).toBe('SELECT "u"."id" FROM "users" "u" WHERE "u"."id" = $1')
    })

    it('empty', () => {
      type Filters = { userId?: number; titleLike?: string }

      const buildPostsQuery = ({ userId, titleLike }: Filters) =>
        [
          selectAs`SELECT ${all(users, posts)} FROM ${posts}`,
          join` JOIN ${users} ON ${posts.user_id} = ${users.id}`,
          where` WHERE true`,
          userId ? where` AND ${users.id} = ${userId}` : empty,
          titleLike ? where` AND ${posts.title} LIKE ${titleLike}` : empty,
        ].reduce((query, clause) => concat(clause)(query), empty)

      const q = buildPostsQuery({ userId: 7, titleLike: '%TypeScript%' })
      expect(q.text).toBe(
        'SELECT "u"."id" as "u_id" ,"u"."email" as "u_email" ,"u"."name" as "u_name"'
        + ' ,"p"."id" as "p_id" ,"p"."user_id" as "p_user_id" ,"p"."title" as "p_title"'
        + ' FROM "posts" "p" JOIN "users" "u" ON "p"."user_id" = "u"."id"'
        + ' WHERE true AND "u"."id" = $1 AND "p"."title" LIKE $2'
      )
      expect(q.values).toEqual([7, '%TypeScript%'])
    })

    it('and and or', () => {
      type Filters = { userId?: number; titleLike?: string; untitled?: boolean }

      const findPosts = ({ userId, titleLike, untitled }: Filters) =>
        selectAs`SELECT ${all(posts)} FROM ${posts}`
          .append(where` WHERE ${and(
            userId !== undefined ? where`${posts.user_id} = ${userId}` : undefined,
            or(
              titleLike !== undefined ? where`${posts.title} LIKE ${titleLike}` : undefined,
              untitled ? where`${posts.title} IS NULL` : undefined,
            ),
          )}`)

      const all3 = findPosts({ userId: 7, titleLike: '%sql%', untitled: true })
      expect(all3.text).toMatch(/ FROM "posts" "p" WHERE \(\("p"\."user_id" = \$1\) and \(\(\("p"\."title" LIKE \$2\) or \("p"\."title" IS NULL\)\)\)\)$/)
      expect(all3.values).toEqual([7, '%sql%'])
      expect(findPosts({ userId: 7 }).text).toMatch(/ FROM "posts" "p" WHERE \(\("p"\."user_id" = \$1\)\)$/)
      expect(findPosts({}).text).toMatch(/ FROM "posts" "p" WHERE true$/)
    })

    it('joinWith', () => {
      const typedPosts = schema<{ id: number }>()({ table: 'posts', columns: ['id'], alias: 'p' })
      const columns = joinWith(' ,')([select`${pick(typedPosts.id)}`, undefined, select`${expr<boolean>()(sql`true`, 'ok')}`])
      expect(columns.text).toBe('"p"."id" ,(true) as "ok"')
    })

    it('fragments inside fragments', () => {
      const byEmail = where`${users.email} = ${'a@b.com'}`

      const q = select`SELECT ${users.id} FROM ${users} WHERE ${byEmail} AND ${users.id} > ${10}`
      expect(q.text).toBe('SELECT "u"."id" FROM "users" "u" WHERE "u"."email" = $1 AND "u"."id" > $2')
      expect(q.values).toEqual(['a@b.com', 10])
    })

    it('pipe, by hand', () => {
      const pipe = <A>(...fs: Array<(a: any) => any>) => (a: A) => fs.reduce((x, f) => f(x), a)
      const buildQuery = (userId: number) =>
        pipe(
          concat(join` JOIN ${users} ON ${posts.user_id} = ${users.id}`),
          concat(where` WHERE ${users.id} = ${userId}`)
        )(selectAs`SELECT ${all(users, posts)} FROM ${posts}`)
      expect(buildQuery(42).text).toMatch(/FROM "posts" "p" JOIN "users" "u" ON "p"\."user_id" = "u"\."id" WHERE "u"\."id" = \$1$/)
    })
  })

  describe('Arrays and IN lists', () => {
    const ids = [1, 2, 3]

    it('binds an array as one parameter', () => {
      const pg = where`WHERE ${users.id} = ANY(${ids})`
      expect(pg.text).toBe('WHERE "u"."id" = ANY($1)')
      expect(pg.values).toEqual([[1, 2, 3]])

      const my = where`WHERE ${users.id} IN (${ids})`
      expect(my.sql).toBe('WHERE `u`.`id` IN (?)')
      expect(my.values).toEqual([[1, 2, 3]])
    })

    it('SQLite: binds the list as JSON', () => {
      const q = sql`WHERE ${users.id} IN (SELECT value FROM json_each(${JSON.stringify(ids)}))`
      expect(q.sql).toBe('WHERE `id` IN (SELECT value FROM json_each(?))')
      expect(q.values).toEqual(['[1,2,3]'])

      const db = new DatabaseSync(':memory:')
      db.exec('create table users (id integer primary key, email text, name text)')
      db.exec('insert into users (id) values (1), (2), (5)')
      const select = sql`SELECT ${users.id} FROM ${users} `.append(q)
      expect(db.prepare(select.sql).all(...select.values).map(r => r.id)).toEqual([1, 2])
    })
  })

  describe('Raw SQL', () => {
    it('raw', () => {
      const q = sql`SELECT ${raw('COUNT(*)')} AS total FROM ${users}`
      expect(q.text).toBe('SELECT COUNT(*) AS total FROM "users"')
      expect(q.values).toEqual([])
    })
  })

  describe('Prepared statements', () => {
    it('preparedStatementName', () => {
      const q = preparedStatementName(sql`SELECT ${all(users)} FROM ${users} WHERE ${users.id} = ${1}`, 'get-user-by-id')
      expect(q.name).toBe('get-user-by-id')
      expect(q.text).toBe('SELECT "id" ,"email" ,"name" FROM "users" WHERE "id" = $1')
      expect(q.values).toEqual([1])
    })
  })

  describe('Dialect functions', () => {
    it('toPostgres and toMysql', () => {
      const f = sql`SELECT ${users.id} FROM ${users} WHERE ${users.id} = ${42}`

      expect(toPostgres(f)).toEqual({ text: 'SELECT "id" FROM "users" WHERE "id" = $1', values: [42] })
      expect(toMysql(f)).toEqual({ sql: 'SELECT `id` FROM `users` WHERE `id` = ?', values: [42] })
    })
  })
})

describe('Safety', () => {
  const users = schema({ table: 'users', columns: ['id', 'email', 'name'], alias: 'u' })

  it('binds a malicious value as a value', () => {
    const name = "'; DROP TABLE users; --"

    const q = sql`SELECT ${users.id} FROM ${users} WHERE ${users.email} = ${name}`
    expect(q.text).toBe('SELECT "id" FROM "users" WHERE "email" = $1')
    expect(q.values).toEqual(["'; DROP TABLE users; --"])
  })

  it('doubles quotes inside names', () => {
    const odd = schema({ table: 'my"ta`ble', columns: ['c'] })
    expect(sql`${odd}`.text).toBe('"my""ta`ble"')
    expect(sql`${odd}`.sql).toBe('`my"ta``ble`')
  })
})

describe('Common pitfalls', () => {
  const users = schema({ table: 'users', columns: ['id', 'email', 'name'], alias: 'u' })

  it('a missing leading space glues words', () => {
    expect(select`SELECT ${users.id} FROM ${users}`.append(where`WHERE ${users.id} = ${1}`).text)
      .toBe('SELECT "u"."id" FROM "users" "u"WHERE "u"."id" = $1')
    expect(select`SELECT ${users.id} FROM ${users}`.append(where` WHERE ${users.id} = ${1}`).text)
      .toBe('SELECT "u"."id" FROM "users" "u" WHERE "u"."id" = $1')
  })

  it('selectAs outside the select list', () => {
    expect(selectAs`SELECT ${all(users)} FROM ${users} ORDER BY ${users.id}`.text).toMatch(/ ORDER BY "u"\."id" as "u_id"$/)
    expect(selectAs`SELECT ${all(users)} FROM ${users}`.append(orderBy` ORDER BY ${users.id}`).text).toMatch(/ ORDER BY "u"\."id"$/)
  })

  it('the WHERE after update', () => {
    expect(update(users, { name: 'Ada' }).append(where` WHERE ${users.id} = ${1}`).text)
      .toBe('update "users" set "name" = $1 WHERE "u"."id" = $2')
    expect(update(users, { name: 'Ada' }).append(sql` WHERE ${users.id} = ${1}`).text)
      .toBe('update "users" set "name" = $1 WHERE "id" = $2')
    expect(updateAs(users, { name: 'Ada' }).append(where` WHERE ${users.id} = ${1}`).text)
      .toBe('update "users" as "u" set "name" = $1 WHERE "u"."id" = $2')
  })

  it('undefined columns are left out, null is bound', () => {
    const q = insert(users, { email: 'a', name: undefined, id: null })
    expect(q.text).toBe('insert into "users" ("email" ,"id") values ($1 ,$2)')
    expect(q.values).toEqual(['a', null])
  })
})
