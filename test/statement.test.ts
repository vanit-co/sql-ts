import { describe, it, expect } from 'vitest'
import { empty ,sql, select, s, selectAs, sa, groupBy, g, having, h, join, j, orderBy, o, where, w, insert, update, updateAs } from '../src/statement'
import { schema, alias } from '../src/schema'
import { all, expr, pick, raw } from '../src/wildcard'

const users = schema({ table: 'users', columns: ['id', 'email'] })
const usersAliased = schema({ table: 'users', columns: ['id', 'email'], alias: 'u' })

describe('sql', () => {
  it('handles a plain string with no interpolations', () => {
    const r = sql`SELECT 1`
    expect(r.sql).toBe('SELECT 1')
    expect(r.text).toBe('SELECT 1')
    expect(r.values).toEqual([])
  })

  it('interpolates a plain value as a bind parameter', () => {
    const r = sql`SELECT * FROM users WHERE id = ${42}`
    expect(r.sql).toBe('SELECT * FROM users WHERE id = ?')
    expect(r.text).toBe('SELECT * FROM users WHERE id = $1')
    expect(r.values).toEqual([42])
  })

  it('interpolates multiple plain values', () => {
    const r = sql`SELECT * FROM users WHERE id = ${1} AND name = ${'Alice'}`
    expect(r.sql).toBe('SELECT * FROM users WHERE id = ? AND name = ?')
    expect(r.text).toBe('SELECT * FROM users WHERE id = $1 AND name = $2')
    expect(r.values).toEqual([1, 'Alice'])
  })

  it('interpolates a Table as an identifier (name only, no alias)', () => {
    const r = sql`FROM ${users}`
    expect(r.sql).toBe('FROM `users`')
    expect(r.text).toBe('FROM "users"')
    expect(r.values).toEqual([])
  })

  it('interpolates a Column as an identifier (name only)', () => {
    const r = sql`SELECT ${users.id}`
    expect(r.sql).toBe('SELECT `id`')
    expect(r.text).toBe('SELECT "id"')
    expect(r.values).toEqual([])
  })

  it('mixes Table identifier and plain bind', () => {
    const r = sql`FROM ${users} WHERE id = ${5}`
    expect(r.sql).toBe('FROM `users` WHERE id = ?')
    expect(r.text).toBe('FROM "users" WHERE id = $1')
    expect(r.values).toEqual([5])
  })
})

describe('null bind values', () => {
  it('sql interpolates null as a bind parameter', () => {
    const r = sql`SELECT * FROM users WHERE id = ${null}`
    expect(r.sql).toBe('SELECT * FROM users WHERE id = ?')
    expect(r.text).toBe('SELECT * FROM users WHERE id = $1')
    expect(r.values).toEqual([null])
  })

  it('sql interpolates null alongside other values', () => {
    const r = sql`SELECT * FROM users WHERE id = ${1} AND name = ${null}`
    expect(r.sql).toBe('SELECT * FROM users WHERE id = ? AND name = ?')
    expect(r.text).toBe('SELECT * FROM users WHERE id = $1 AND name = $2')
    expect(r.values).toEqual([1, null])
  })

  it('select interpolates null as a bind parameter', () => {
    const r = select`SELECT ${users.id} WHERE email = ${null}`
    expect(r.sql).toBe('SELECT `users`.`id` WHERE email = ?')
    expect(r.text).toBe('SELECT "users"."id" WHERE email = $1')
    expect(r.values).toEqual([null])
  })

  it('insert accepts null column values', () => {
    const r = insert(users, { id: 1, email: null })
    expect(r.sql).toBe('insert into `users` (`id` ,`email`) values (? ,?)')
    expect(r.text).toBe('insert into "users" ("id" ,"email") values ($1 ,$2)')
    expect(r.values).toEqual([1, null])
  })

  it('update accepts null column values', () => {
    const r = update(users, { email: null })
    expect(r.sql).toBe('update `users` set `email` = ?')
    expect(r.text).toBe('update "users" set "email" = $1')
    expect(r.values).toEqual([null])
  })

  it('handles multiple null values', () => {
    const r = sql`INSERT INTO t (a, b) VALUES (${null}, ${null})`
    expect(r.sql).toBe('INSERT INTO t (a, b) VALUES (?, ?)')
    expect(r.text).toBe('INSERT INTO t (a, b) VALUES ($1, $2)')
    expect(r.values).toEqual([null, null])
  })
})

describe('undefined bind values', () => {
  it('sql discards an undefined bind parameter', () => {
    const r = sql`SELECT * FROM users WHERE id = ${undefined}`
    expect(r.sql).toBe('SELECT * FROM users WHERE id = ')
    expect(r.text).toBe('SELECT * FROM users WHERE id = ')
    expect(r.values).toEqual([])
  })

  it('sql discards undefined while keeping other values', () => {
    const r = sql`SELECT * FROM users WHERE id = ${1} AND name = ${undefined}`
    expect(r.sql).toBe('SELECT * FROM users WHERE id = ? AND name = ')
    expect(r.text).toBe('SELECT * FROM users WHERE id = $1 AND name = ')
    expect(r.values).toEqual([1])
  })

  it('select discards an undefined bind parameter', () => {
    const r = select`SELECT ${users.id} WHERE email = ${undefined}`
    expect(r.sql).toBe('SELECT `users`.`id` WHERE email = ')
    expect(r.text).toBe('SELECT "users"."id" WHERE email = ')
    expect(r.values).toEqual([])
  })

  it('insert discards undefined column values', () => {
    const r = insert(users, { id: 1, email: undefined })
    expect(r.sql).toBe('insert into `users` (`id`) values (?)')
    expect(r.text).toBe('insert into "users" ("id") values ($1)')
    expect(r.values).toEqual([1])
  })

  it('update discards undefined column values', () => {
    const r = update(users, { id: 1, email: undefined })
    expect(r.sql).toBe('update `users` set `id` = ?')
    expect(r.text).toBe('update "users" set "id" = $1')
    expect(r.values).toEqual([1])
  })

  it('discards multiple undefined values', () => {
    const r = sql`INSERT INTO t (a, b) VALUES (${undefined}, ${undefined})`
    expect(r.sql).toBe('INSERT INTO t (a, b) VALUES (, )')
    expect(r.text).toBe('INSERT INTO t (a, b) VALUES (, )')
    expect(r.values).toEqual([])
  })

  it('keeps null but discards undefined', () => {
    const r = sql`SELECT * WHERE a = ${null} AND b = ${undefined}`
    expect(r.sql).toBe('SELECT * WHERE a = ? AND b = ')
    expect(r.text).toBe('SELECT * WHERE a = $1 AND b = ')
    expect(r.values).toEqual([null])
  })
})

describe('select', () => {
  it('interpolates a Table as name followed by alias (when alias equals table name)', () => {
    const r = select`FROM ${users}`
    expect(r.sql).toBe('FROM `users` `users`')
    expect(r.text).toBe('FROM "users" "users"')
    expect(r.values).toEqual([])
  })

  it('interpolates a Table as name followed by explicit alias', () => {
    const r = select`FROM ${usersAliased}`
    expect(r.sql).toBe('FROM `users` `u`')
    expect(r.text).toBe('FROM "users" "u"')
    expect(r.values).toEqual([])
  })

  it('interpolates a Column as prefix.name', () => {
    const r = select`SELECT ${users.id}`
    expect(r.sql).toBe('SELECT `users`.`id`')
    expect(r.text).toBe('SELECT "users"."id"')
    expect(r.values).toEqual([])
  })

  it('interpolates a Column using the aliased prefix', () => {
    const r = select`SELECT ${usersAliased.email}`
    expect(r.sql).toBe('SELECT `u`.`email`')
    expect(r.text).toBe('SELECT "u"."email"')
    expect(r.values).toEqual([])
  })

  it('mixes Column identifier and plain bind', () => {
    const r = select`SELECT ${users.id} WHERE id = ${7}`
    expect(r.sql).toBe('SELECT `users`.`id` WHERE id = ?')
    expect(r.text).toBe('SELECT "users"."id" WHERE id = $1')
    expect(r.values).toEqual([7])
  })
})

describe('selectAs', () => {
  it('interpolates a Column as prefix.name as prefix_name', () => {
    const r = selectAs`SELECT ${users.id}`
    expect(r.sql).toBe('SELECT `users`.`id` as `users_id`')
    expect(r.text).toBe('SELECT "users"."id" as "users_id"')
    expect(r.values).toEqual([])
  })

  it('uses alias as prefix in the aliased column expression', () => {
    const r = selectAs`SELECT ${usersAliased.email}`
    expect(r.sql).toBe('SELECT `u`.`email` as `u_email`')
    expect(r.text).toBe('SELECT "u"."email" as "u_email"')
    expect(r.values).toEqual([])
  })

  it('interpolates a Table the same as select (prefix transformer not involved for alias)', () => {
    const r = selectAs`FROM ${users}`
    expect(r.sql).toBe('FROM `users` `users`')
    expect(r.text).toBe('FROM "users" "users"')
    expect(r.values).toEqual([])
  })
})

describe('aliases', () => {
  it('s is an alias for select', () => {
    expect(s`SELECT ${users.id}`.sql).toBe(select`SELECT ${users.id}`.sql)
  })

  it('sa is an alias for selectAs', () => {
    expect(sa`SELECT ${users.id}`.sql).toBe(selectAs`SELECT ${users.id}`.sql)
  })

  it('groupBy is an alias for select', () => {
    expect(groupBy`FROM ${users}`.sql).toBe(select`FROM ${users}`.sql)
  })

  it('g is an alias for select', () => {
    expect(g`FROM ${users}`.sql).toBe(select`FROM ${users}`.sql)
  })

  it('having is an alias for select', () => {
    expect(having`FROM ${users}`.sql).toBe(select`FROM ${users}`.sql)
  })

  it('h is an alias for select', () => {
    expect(h`FROM ${users}`.sql).toBe(select`FROM ${users}`.sql)
  })

  it('join is an alias for select', () => {
    expect(join`FROM ${users}`.sql).toBe(select`FROM ${users}`.sql)
  })

  it('j is an alias for select', () => {
    expect(j`FROM ${users}`.sql).toBe(select`FROM ${users}`.sql)
  })

  it('orderBy is an alias for select', () => {
    expect(orderBy`FROM ${users}`.sql).toBe(select`FROM ${users}`.sql)
  })

  it('o is an alias for select', () => {
    expect(o`FROM ${users}`.sql).toBe(select`FROM ${users}`.sql)
  })

  it('where is an alias for select', () => {
    expect(where`SELECT ${users.id}`.sql).toBe(select`SELECT ${users.id}`.sql)
  })

  it('w is an alias for select', () => {
    expect(w`SELECT ${users.id}`.sql).toBe(select`SELECT ${users.id}`.sql)
  })
})

describe('empty', () => {
  it('has a single empty string and no binds', () => {
    expect(empty.strings).toEqual([''])
    expect(empty.binds).toEqual([])
  })
})

const posts = schema({ table: 'posts', columns: ['title', 'body'] })
const postsAliased = schema({ table: 'posts', columns: ['title', 'body'], alias: 'p' })

describe('select with all', () => {
  it('expands all columns of a single table as prefix.name', () => {
    const r = select`SELECT ${all(users)}`
    expect(r.sql).toBe('SELECT `users`.`id` ,`users`.`email`')
    expect(r.text).toBe('SELECT "users"."id" ,"users"."email"')
    expect(r.values).toEqual([])
  })

  it('expands all columns using the alias as prefix', () => {
    const r = select`SELECT ${all(usersAliased)}`
    expect(r.sql).toBe('SELECT `u`.`id` ,`u`.`email`')
    expect(r.text).toBe('SELECT "u"."id" ,"u"."email"')
    expect(r.values).toEqual([])
  })

  it('expands all columns from multiple tables', () => {
    const r = select`SELECT ${all(users, posts)}`
    expect(r.sql).toBe('SELECT `users`.`id` ,`users`.`email` ,`posts`.`title` ,`posts`.`body`')
    expect(r.text).toBe('SELECT "users"."id" ,"users"."email" ,"posts"."title" ,"posts"."body"')
    expect(r.values).toEqual([])
  })

  it('mixes all columns with a plain bind', () => {
    const r = select`SELECT ${all(users)} WHERE id = ${3}`
    expect(r.sql).toBe('SELECT `users`.`id` ,`users`.`email` WHERE id = ?')
    expect(r.text).toBe('SELECT "users"."id" ,"users"."email" WHERE id = $1')
    expect(r.values).toEqual([3])
  })
})

describe('select with pick', () => {
  it('expands picked columns as prefix.name', () => {
    const r = select`SELECT ${pick(users.id, users.email)}`
    expect(r.sql).toBe('SELECT `users`.`id` ,`users`.`email`')
    expect(r.text).toBe('SELECT "users"."id" ,"users"."email"')
    expect(r.values).toEqual([])
  })

  it('expands a single picked column', () => {
    const r = select`SELECT ${pick(users.id)}`
    expect(r.sql).toBe('SELECT `users`.`id`')
    expect(r.text).toBe('SELECT "users"."id"')
    expect(r.values).toEqual([])
  })

  it('expands picked columns from different tables', () => {
    const r = select`SELECT ${pick(users.id, posts.title)}`
    expect(r.sql).toBe('SELECT `users`.`id` ,`posts`.`title`')
    expect(r.text).toBe('SELECT "users"."id" ,"posts"."title"')
    expect(r.values).toEqual([])
  })

  it('mixes picked columns with a plain bind', () => {
    const r = select`SELECT ${pick(users.email)} WHERE id = ${9}`
    expect(r.sql).toBe('SELECT `users`.`email` WHERE id = ?')
    expect(r.text).toBe('SELECT "users"."email" WHERE id = $1')
    expect(r.values).toEqual([9])
  })
})

describe('selectAs with all', () => {
  it('expands all columns as prefix.name as prefix_name', () => {
    const r = selectAs`SELECT ${all(users)}`
    expect(r.sql).toBe('SELECT `users`.`id` as `users_id` ,`users`.`email` as `users_email`')
    expect(r.text).toBe('SELECT "users"."id" as "users_id" ,"users"."email" as "users_email"')
    expect(r.values).toEqual([])
  })

  it('uses alias in aliased column expression for all', () => {
    const r = selectAs`SELECT ${all(usersAliased)}`
    expect(r.sql).toBe('SELECT `u`.`id` as `u_id` ,`u`.`email` as `u_email`')
    expect(r.text).toBe('SELECT "u"."id" as "u_id" ,"u"."email" as "u_email"')
    expect(r.values).toEqual([])
  })
})

describe('selectAs with pick', () => {
  it('expands picked columns as prefix.name as prefix_name', () => {
    const r = selectAs`SELECT ${pick(users.id, users.email)}`
    expect(r.sql).toBe('SELECT `users`.`id` as `users_id` ,`users`.`email` as `users_email`')
    expect(r.text).toBe('SELECT "users"."id" as "users_id" ,"users"."email" as "users_email"')
    expect(r.values).toEqual([])
  })

  it('uses alias in aliased column expression for pick', () => {
    const r = selectAs`SELECT ${pick(postsAliased.title)}`
    expect(r.sql).toBe('SELECT `p`.`title` as `p_title`')
    expect(r.text).toBe('SELECT "p"."title" as "p_title"')
    expect(r.values).toEqual([])
  })
})

describe('sql with all', () => {
  it('expands all columns as name-only identifiers', () => {
    const r = sql`SELECT ${all(users)}`
    expect(r.sql).toBe('SELECT `id` ,`email`')
    expect(r.text).toBe('SELECT "id" ,"email"')
    expect(r.values).toEqual([])
  })
})

describe('sql with pick', () => {
  it('expands picked columns as name-only identifiers', () => {
    const r = sql`SELECT ${pick(users.id, users.email)}`
    expect(r.sql).toBe('SELECT `id` ,`email`')
    expect(r.text).toBe('SELECT "id" ,"email"')
    expect(r.values).toEqual([])
  })
})

describe('insert', () => {
  it('inserts a single row with one column', () => {
    const r = insert(users, { email: 'alice@example.com' })
    expect(r.sql).toBe('insert into `users` (`email`) values (?)')
    expect(r.text).toBe('insert into "users" ("email") values ($1)')
    expect(r.values).toEqual(['alice@example.com'])
  })

  it('inserts a single row with multiple columns', () => {
    const r = insert(users, { id: 1, email: 'alice@example.com' })
    expect(r.sql).toBe('insert into `users` (`id` ,`email`) values (? ,?)')
    expect(r.text).toBe('insert into "users" ("id" ,"email") values ($1 ,$2)')
    expect(r.values).toEqual([1 ,'alice@example.com'])
  })

  it('inserts multiple rows', () => {
    const r = insert(users, { id: 1, email: 'alice@example.com' }, { id: 2, email: 'bob@example.com' })
    expect(r.sql).toBe('insert into `users` (`id` ,`email`) values (? ,?) ,(? ,?)')
    expect(r.text).toBe('insert into "users" ("id" ,"email") values ($1 ,$2) ,($3 ,$4)')
    expect(r.values).toEqual([1, 'alice@example.com', 2, 'bob@example.com'])
  })

  it('inserts three rows', () => {
    const r = insert(users, { id: 1, email: 'a@x.com' }, { id: 2, email: 'b@x.com' }, { id: 3, email: 'c@x.com' })
    expect(r.sql).toBe('insert into `users` (`id` ,`email`) values (? ,?) ,(? ,?) ,(? ,?)')
    expect(r.text).toBe('insert into "users" ("id" ,"email") values ($1 ,$2) ,($3 ,$4) ,($5 ,$6)')
    expect(r.values).toEqual([1, 'a@x.com', 2, 'b@x.com', 3, 'c@x.com'])
  })

  it('uses the table name as an identifier, not a bind param', () => {
    const r = insert(users, { id: 1, email: 'a@b.com' })
    expect(r.values).toEqual([1, 'a@b.com'])
  })

  it('uses column names as identifiers, not bind params', () => {
    const r = insert(users, { id: 7, email: 'x@y.com' })
    expect(r.values).toEqual([7, 'x@y.com'])
  })

  it('uses the table name from the schema, ignoring alias', () => {
    const r = insert(usersAliased, { id: 1, email: 'alias@example.com' })
    expect(r.sql).toBe('insert into `users` (`id` ,`email`) values (? ,?)')
    expect(r.text).toBe('insert into "users" ("id" ,"email") values ($1 ,$2)')
    expect(r.values).toEqual([1, 'alias@example.com'])
  })

  it('inlines a raw column value instead of binding it', () => {
    const r = insert(users, { id: raw('nextval(\'users_id_seq\')'), email: 'a@b.com' })
    expect(r.sql).toBe('insert into `users` (`id` ,`email`) values (nextval(\'users_id_seq\') ,?)')
    expect(r.text).toBe('insert into "users" ("id" ,"email") values (nextval(\'users_id_seq\') ,$1)')
    expect(r.values).toEqual(['a@b.com'])
  })

  it('inlines raw column values across multiple rows', () => {
    const r = insert(users, { id: raw('default'), email: 'a@x.com' }, { id: raw('default'), email: 'b@x.com' })
    expect(r.sql).toBe('insert into `users` (`id` ,`email`) values (default ,?) ,(default ,?)')
    expect(r.text).toBe('insert into "users" ("id" ,"email") values (default ,$1) ,(default ,$2)')
    expect(r.values).toEqual(['a@x.com', 'b@x.com'])
  })

  it('resolves a column object value as an identifier, not a bind param', () => {
    const r = insert(users, { id: 1, email: users.id })
    expect(r.sql).toBe('insert into `users` (`id` ,`email`) values (? ,`id`)')
    expect(r.text).toBe('insert into "users" ("id" ,"email") values ($1 ,"id")')
    expect(r.values).toEqual([1])
  })

  it('resolves a column object value without its alias prefix', () => {
    const r = insert(usersAliased, { id: 1, email: usersAliased.id })
    expect(r.sql).toBe('insert into `users` (`id` ,`email`) values (? ,`id`)')
    expect(r.text).toBe('insert into "users" ("id" ,"email") values ($1 ,"id")')
    expect(r.values).toEqual([1])
  })

  it('resolves column object values across multiple rows', () => {
    const r = insert(users, { id: 1, email: users.id }, { id: 2, email: users.id })
    expect(r.sql).toBe('insert into `users` (`id` ,`email`) values (? ,`id`) ,(? ,`id`)')
    expect(r.text).toBe('insert into "users" ("id" ,"email") values ($1 ,"id") ,($2 ,"id")')
    expect(r.values).toEqual([1, 2])
  })
})

describe('update', () => {
  it('updates a single column', () => {
    const r = update(users, { email: 'new@example.com' })
    expect(r.sql).toBe('update `users` set `email` = ?')
    expect(r.text).toBe('update "users" set "email" = $1')
    expect(r.values).toEqual(['new@example.com'])
  })

  it('updates multiple columns', () => {
    const r = update(users, { id: 99, email: 'updated@example.com' })
    expect(r.sql).toBe('update `users` set `id` = ? ,`email` = ?')
    expect(r.text).toBe('update "users" set "id" = $1 ,"email" = $2')
    expect(r.values).toEqual([99, 'updated@example.com'])
  })

  it('uses the table name as an identifier, not a bind param', () => {
    const r = update(users, { email: 'x@x.com' })
    expect(r.values).toEqual(['x@x.com'])
  })

  it('uses column names as identifiers, not bind params', () => {
    const r = update(users, { id: 1, email: 'a@b.com' })
    expect(r.values).toEqual([1, 'a@b.com'])
  })

  it('uses the table name from the schema, ignoring alias', () => {
    const r = update(usersAliased, { email: 'alias@example.com' })
    expect(r.sql).toBe('update `users` set `email` = ?')
    expect(r.text).toBe('update "users" set "email" = $1')
    expect(r.values).toEqual(['alias@example.com'])
  })

  it('inlines a raw column value instead of binding it', () => {
    const r = update(users, { id: raw('id + 1'), email: 'new@example.com' })
    expect(r.sql).toBe('update `users` set `id` = id + 1 ,`email` = ?')
    expect(r.text).toBe('update "users" set "id" = id + 1 ,"email" = $1')
    expect(r.values).toEqual(['new@example.com'])
  })

  it('inlines a raw column value as the only assignment', () => {
    const r = update(users, { id: raw('id + 1') })
    expect(r.sql).toBe('update `users` set `id` = id + 1')
    expect(r.text).toBe('update "users" set "id" = id + 1')
    expect(r.values).toEqual([])
  })

  it('resolves a column object value as an identifier, not a bind param', () => {
    const r = update(users, { email: users.id })
    expect(r.sql).toBe('update `users` set `email` = `id`')
    expect(r.text).toBe('update "users" set "email" = "id"')
    expect(r.values).toEqual([])
  })

  it('resolves a column object value without its alias prefix', () => {
    const r = update(usersAliased, { email: usersAliased.id })
    expect(r.sql).toBe('update `users` set `email` = `id`')
    expect(r.text).toBe('update "users" set "email" = "id"')
    expect(r.values).toEqual([])
  })

  it('mixes a column object value with a bind param', () => {
    const r = update(users, { id: 99, email: users.id })
    expect(r.sql).toBe('update `users` set `id` = ? ,`email` = `id`')
    expect(r.text).toBe('update "users" set "id" = $1 ,"email" = "id"')
    expect(r.values).toEqual([99])
  })
})

describe('nested fragments', () => {
  const posts = schema({ table: 'posts', columns: ['id', 'user_id'], alias: 'p' })

  it('splices a fragment instead of binding it', () => {
    const r = sql`select ${sql`1`}`
    expect(r.text).toBe('select 1')
    expect(r.values).toEqual([])
  })

  it('numbers the nested binds among the outer ones', () => {
    const r = sql`select ${1} ,${sql`${2} + ${users.id}`} ,${3}`
    expect(r.text).toBe('select $1 ,$2 + "id" ,$3')
    expect(r.sql).toBe('select ? ,? + `id` ,?')
    expect(r.values).toEqual([1, 2, 3])
  })

  it('keeps how the nested tag rendered its columns', () => {
    const r = select`select ${usersAliased.email} from ${usersAliased} where ${where`${usersAliased.id} = ${5}`}`
    expect(r.text).toBe('select "u"."email" from "users" "u" where "u"."id" = $1')
    expect(r.values).toEqual([5])
  })

  it('splices into a selectAs list', () => {
    const r = selectAs`select ${all(usersAliased)} ,${sql`(select 1) as one`} from ${usersAliased}`
    expect(r.text).toBe('select "u"."id" as "u_id" ,"u"."email" as "u_email" ,(select 1) as one from "users" "u"')
  })

  it('splices an empty fragment as nothing', () => {
    expect(sql`a${empty}b`.text).toBe('ab')
    expect(sql`a ${empty} ${1}`.text).toBe('a  $1')
  })

  it('keeps nested raw values inline', () => {
    const r = sql`x ${sql`${raw('now()')} ,${1}`}`
    expect(r.text).toBe('x now() ,$1')
    expect(r.values).toEqual([1])
  })

  it('splices at any depth and at the end', () => {
    const r = sql`a ${sql`b ${sql`c ${1}`}`} ${2}`
    expect(r.text).toBe('a b c $1 $2')
    expect(r.values).toEqual([1, 2])
    expect(sql`a ${sql`b`}`.text).toBe('a b')
  })

  it('splices an appended result', () => {
    const inner = sql`${1}`.append(sql` + ${2}`)
    expect(sql`select ${inner} ,${3}`.text).toBe('select $1 + $2 ,$3')
  })
})

describe('expr', () => {
  const posts = schema({ table: 'posts', columns: ['id', 'user_id'], alias: 'p' })

  it('renders a computed column under its name', () => {
    const count = select`select count(*) from ${posts} where ${posts.user_id} = ${usersAliased.id}`
    const r = selectAs`select ${all(usersAliased)} ,${expr<number>()(count, 'n')} from ${usersAliased}`
    expect(r.text).toBe(
      'select "u"."id" as "u_id" ,"u"."email" as "u_email"'
      + ' ,(select count(*) from "posts" "p" where "p"."user_id" = "u"."id") as "n"'
      + ' from "users" "u"'
    )
    expect(r.sql).toBe(
      'select `u`.`id` as `u_id` ,`u`.`email` as `u_email`'
      + ' ,(select count(*) from `posts` `p` where `p`.`user_id` = `u`.`id`) as `n`'
      + ' from `users` `u`'
    )
  })

  it('binds the values of its fragment in order', () => {
    const r = sql`select ${1} ,${expr<number>()(sql`${5} + 1`, 'six')} ,${2}`
    expect(r.text).toBe('select $1 ,($2 + 1) as "six" ,$3')
    expect(r.values).toEqual([1, 5, 2])
  })

  it('renders the same in every tag', () => {
    const e = expr<number>()(sql`1`, 'one')
    expect(sql`select ${e}`.text).toBe('select (1) as "one"')
    expect(select`select ${e}`.text).toBe('select (1) as "one"')
    expect(selectAs`select ${e}`.text).toBe('select (1) as "one"')
  })

  it('quotes its name as an identifier', () => {
    expect(sql`select ${expr<number>()(sql`1`, 'we"ird')}`.text).toBe('select (1) as "we""ird"')
  })
})

describe('updateAs', () => {
  it('names the target with the table alias', () => {
    const r = updateAs(usersAliased, { email: 'new@example.com' })
    expect(r.sql).toBe('update `users` as `u` set `email` = ?')
    expect(r.text).toBe('update "users" as "u" set "email" = $1')
    expect(r.values).toEqual(['new@example.com'])
  })

  it('updates multiple columns', () => {
    const r = updateAs(usersAliased, { id: 99, email: 'updated@example.com' })
    expect(r.sql).toBe('update `users` as `u` set `id` = ? ,`email` = ?')
    expect(r.text).toBe('update "users" as "u" set "id" = $1 ,"email" = $2')
    expect(r.values).toEqual([99, 'updated@example.com'])
  })

  it('uses the table name as the alias when the schema gives none', () => {
    const r = updateAs(users, { email: 'x@x.com' })
    expect(r.text).toBe('update "users" as "users" set "email" = $1')
    expect(r.values).toEqual(['x@x.com'])
  })

  it('lets a where tag qualify its columns with the alias', () => {
    const r = updateAs(usersAliased, { email: 'x@x.com' }).append(where` where ${usersAliased.id} = ${7}`)
    expect(r.sql).toBe('update `users` as `u` set `email` = ? where `u`.`id` = ?')
    expect(r.text).toBe('update "users" as "u" set "email" = $1 where "u"."id" = $2')
    expect(r.values).toEqual(['x@x.com', 7])
  })

  it('keeps set columns and column values unqualified', () => {
    const r = updateAs(usersAliased, { email: usersAliased.id })
    expect(r.text).toBe('update "users" as "u" set "email" = "id"')
    expect(r.values).toEqual([])
  })

  it('binds null, discards undefined and inlines raw values', () => {
    const r = updateAs(usersAliased, { id: raw('id + 1'), email: null })
    expect(r.text).toBe('update "users" as "u" set "id" = id + 1 ,"email" = $1')
    expect(r.values).toEqual([null])
    expect(updateAs(usersAliased, { id: 1, email: undefined }).text).toBe('update "users" as "u" set "id" = $1')
  })

  it('escapes quotes in the table name and the alias', () => {
    const odd = schema({ table: 'we"ird`table', columns: ['id'], alias: 'a"b`c' })
    const r = updateAs(odd, { id: 1 })
    expect(r.text).toBe('update "we""ird`table" as "a""b`c" set "id" = $1')
    expect(r.sql).toBe('update `we"ird``table` as `a"b``c` set `id` = ?')
  })

  it('leaves update as it was', () => {
    expect(update(usersAliased, { email: 'x@x.com' }).text).toBe('update "users" set "email" = $1')
  })
})

describe('self join with alias', () => {
  it('renders the same table under two aliases', () => {
    const posts = schema({ table: 'posts', columns: ['author_id', 'reviewer_id'], alias: 'p' })
    const author = alias(users, 'author')
    const reviewer = alias(users, 'reviewer')
    const r = selectAs`SELECT ${pick(author.email, reviewer.email)} FROM ${posts}`
      .append(join` JOIN ${author} ON ${posts.author_id} = ${author.id}`)
      .append(join` JOIN ${reviewer} ON ${posts.reviewer_id} = ${reviewer.id}`)
    expect(r.text).toBe(
      'SELECT "author"."email" as "author_email" ,"reviewer"."email" as "reviewer_email" FROM "posts" "p"'
      + ' JOIN "users" "author" ON "p"."author_id" = "author"."id"'
      + ' JOIN "users" "reviewer" ON "p"."reviewer_id" = "reviewer"."id"'
    )
  })
})
