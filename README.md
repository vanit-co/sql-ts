# @vanit-co/sql-ts

[![npm](https://img.shields.io/npm/v/@vanit-co/sql-ts)](https://www.npmjs.com/package/@vanit-co/sql-ts)
[![CI](https://github.com/vanit-co/sql-ts/actions/workflows/ci.yml/badge.svg)](https://github.com/vanit-co/sql-ts/actions/workflows/ci.yml)
[![minzipped size](https://img.shields.io/bundlephobia/minzip/@vanit-co/sql-ts)](https://bundlephobia.com/package/@vanit-co/sql-ts)
![types included](https://img.shields.io/npm/types/@vanit-co/sql-ts)
[![license](https://img.shields.io/npm/l/@vanit-co/sql-ts)](./LICENSE)

**Write plain SQL. Get quoted identifiers, qualified columns and bound parameters for free. Compose queries like data.**

sql-ts is a small TypeScript library for building SQL with tagged template literals. You keep writing SQL; it takes care of the tedious and risky parts:

- **Safe by default.** Every value you interpolate becomes a bound parameter, and table and column names come from your schema, properly quoted. No string concatenation, no injection.
- **Your SQL, your driver.** sql-ts only builds `{ text, values }`. Run it with node-postgres, mysql2 or SQLite, exactly as you do today. No DSL to learn, no ORM.
- **Composes like data.** Every query is an immutable value. Add a `WHERE` only when a filter is set, share fragments between queries, build them with `reduce` or `pipe`.
- **Typed when you want it.** Typos in column names are compile errors, and with a typed schema each query knows the shape of the rows it returns.

Zero dependencies, under 2 KB minified and gzipped, ESM and CommonJS. Works with **PostgreSQL**, **MySQL** and **SQLite**, all from the same query.

```sh
npm install @vanit-co/sql-ts
```

## In 30 seconds

Without it, you hand-qualify every column, alias every result key to avoid collisions, and track placeholder numbers yourself:

```ts
let text = `SELECT "u"."id" AS "u_id", "u"."email" AS "u_email", "p"."id" AS "p_id", "p"."title" AS "p_title"
            FROM "posts" "p" JOIN "users" "u" ON "p"."user_id" = "u"."id"`
const values = []
if (userId) { values.push(userId); text += ` WHERE "u"."id" = $${values.length}` }
```

With it, you declare the tables once and the rest follows:

```ts
import { schema, selectAs, join, where, all, empty } from '@vanit-co/sql-ts'

const users = schema({ table: 'users', columns: ['id', 'email'], alias: 'u' })
const posts = schema({ table: 'posts', columns: ['id', 'user_id', 'title'], alias: 'p' })

const postsQuery = (userId?: number) =>
  selectAs`SELECT ${all(users, posts)} FROM ${posts}`
    .append(join` JOIN ${users} ON ${posts.user_id} = ${users.id}`)
    .append(userId ? where` WHERE ${users.id} = ${userId}` : empty)

const q = postsQuery(7)
q.text   // SELECT "u"."id" as "u_id" ,"u"."email" as "u_email" ,"p"."id" as "p_id" ... WHERE "u"."id" = $1
q.sql    // the same query for MySQL and SQLite: SELECT `u`.`id` as `u_id` ... WHERE `u`.`id` = ?
q.values // [7]

await pg.query(q)  // node-postgres reads { text, values }
```

A typo like `users.emial` is a compile error, and `q` is a plain value you can pass around and extend.

## Contents

- [Getting started](#getting-started)
- [Which tag do I use?](#which-tag-do-i-use)
- [How it compares](#how-it-compares)
- [Reference](#reference)
  - [Schema](#schema)
  - [The result object](#the-result-object)
  - [Template tags](#template-tags)
  - [Column helpers: `all`, `pick` and `as`](#column-helpers-all-pick-and-as)
  - [Typed result rows](#typed-result-rows)
  - [Statement builders: `insert`, `update` and `updateAs`](#statement-builders-insert-update-and-updateas)
  - [Composing queries: `append`, `concat` and `empty`](#composing-queries-append-concat-and-empty)
  - [Arrays and `IN` lists](#arrays-and-in-lists)
  - [Raw SQL: `raw`](#raw-sql-raw)
  - [Prepared statements: `preparedStatementName`](#prepared-statements-preparedstatementname)
  - [Dialect functions: `toPostgres` and `toMysql`](#dialect-functions-topostgres-and-tomysql)
- [Safety](#safety)
- [Common pitfalls](#common-pitfalls)

---

## Getting started

Six short steps, from describing your tables to writing data. The examples build on each other.

### 1. Describe your tables

A schema says what a table is called, which columns you will use, and the short alias queries refer to it by. You write it once and import it wherever you query that table.

```ts
import { schema } from '@vanit-co/sql-ts'

const users = schema({ table: 'users', columns: ['id', 'email', 'name'], alias: 'u' })
const posts = schema({ table: 'posts', columns: ['id', 'user_id', 'title'], alias: 'p' })

users.email   // a column you can interpolate; users.emial is a compile error
```

### 2. Write a query

Write SQL as usual and interpolate the schema and your values. Tables and columns become quoted names; values become placeholders.

```ts
import { select, where } from '@vanit-co/sql-ts'

const q = select`SELECT ${users.id}, ${users.email} FROM ${users}`
  .append(where` WHERE ${users.email} = ${'ada@example.com'}`)

q.text    // SELECT "u"."id", "u"."email" FROM "users" "u" WHERE "u"."email" = $1
q.sql     // SELECT `u`.`id`, `u`.`email` FROM `users` `u` WHERE `u`.`email` = ?
q.values  // ['ada@example.com']
```

`.text` is the PostgreSQL form (`$1` placeholders, `"` quotes), `.sql` the MySQL and SQLite form (`?` placeholders, `` ` `` quotes), and `.values` the parameters, in order. `.append` adds a fragment at the end, and `where` is the same tag as `select`, named after the clause it builds. Note the space at the start of `` ` WHERE ...` ``: appending joins the text as-is.

### 3. Run it

Hand the query to your driver. sql-ts never opens a connection.

```ts
// node-postgres: reads .text and .values
const { rows } = await client.query(q)

// node-postgres, with the rows typed as the query selects them (see Typed result rows)
import { query } from '@vanit-co/sql-ts/pg'
const { rows } = await query(client)(q)

// mysql2: reads .sql and .values
const [rows] = await connection.query(q)

// SQLite (better-sqlite3, node:sqlite): use .sql and spread the values
const rows = db.prepare(q.sql).all(...q.values)
```

### 4. Read the rows

When you join tables, both may have an `id`. The `selectAs` tag names every column `alias_column` in the result, so nothing collides, and `as(column)` gives you that key back.

```ts
import { selectAs, join, all, as } from '@vanit-co/sql-ts'

const q = selectAs`SELECT ${all(users, posts)} FROM ${posts}`
  .append(join` JOIN ${users} ON ${users.id} = ${posts.user_id}`)

q.text
// SELECT "u"."id" as "u_id" ,"u"."email" as "u_email" ,"u"."name" as "u_name"
//   ,"p"."id" as "p_id" ,"p"."user_id" as "p_user_id" ,"p"."title" as "p_title"
//   FROM "posts" "p" JOIN "users" "u" ON "u"."id" = "p"."user_id"   (wrapped)

const { rows } = await client.query(q)
rows.map(row => ({
  title:  row[as(posts.title)],   // row.p_title
  author: row[as(users.email)],   // row.u_email
}))
```

`all(...)` expands every column of the tables you give it. To have TypeScript know the shape of `rows` too, see [Typed result rows](#typed-result-rows).

### 5. Add conditions

Because a query is a value, optional filters are just `append` with a condition. `empty` is the fragment that adds nothing.

```ts
import { selectAs, where, orderBy, all, empty } from '@vanit-co/sql-ts'

const findPosts = ({ userId, title }: { userId?: number; title?: string }) =>
  selectAs`SELECT ${all(posts)} FROM ${posts}`
    .append(where` WHERE true`)
    .append(userId !== undefined ? where` AND ${posts.user_id} = ${userId}` : empty)
    .append(title !== undefined ? where` AND ${posts.title} ILIKE ${`%${title}%`}` : empty)
    .append(orderBy` ORDER BY ${posts.id} DESC`)

findPosts({ userId: 7 }).text
// SELECT "p"."id" as "p_id" ,"p"."user_id" as "p_user_id" ,"p"."title" as "p_title" FROM "posts" "p"
//   WHERE true AND "p"."user_id" = $1 ORDER BY "p"."id" DESC   (wrapped)

findPosts({ userId: 7, title: 'sql' }).values  // [7, '%sql%']
```

An `undefined` interpolation is dropped, so `${cond ? fragment : undefined}` works as well as `empty`. `null` is different: it is bound, and reaches the database as `NULL`.

### 6. Write data

`insert` and `update` build the statement from an object of column → value. Columns you leave `undefined` are skipped, so a partial update is just a partial object.

```ts
import { insert, updateAs, where, sql } from '@vanit-co/sql-ts'

const add = insert(users, { email: 'ada@example.com', name: 'Ada' })
  .append(sql` RETURNING ${users.id}`)
add.text    // insert into "users" ("email" ,"name") values ($1 ,$2) RETURNING "id"
add.values  // ['ada@example.com', 'Ada']

const rename = updateAs(users, { name: 'Ada Lovelace', email: undefined })
  .append(where` WHERE ${users.id} = ${1}`)
rename.text    // update "users" as "u" set "name" = $1 WHERE "u"."id" = $2
rename.values  // ['Ada Lovelace', 1]
```

`updateAs` gives the table its alias, so the `where` tag's `"u"."id"` resolves. With plain `update`, build the `WHERE` with the `sql` tag instead (see [Common pitfalls](#common-pitfalls)).

That's the whole workflow. The rest of this page is the detail of each piece.

---

## Which tag do I use?

The tags differ only in how they write the tables and columns you interpolate. Values are always bound.

| tag | `${users}` becomes | `${users.email}` becomes | use it for |
|-----|-------------------|-------------------------|------------|
| `sql` | `"users"` | `"email"` | single-table statements, `RETURNING`, the `WHERE` after `update` |
| `select` (`s`) | `"users" "u"` | `"u"."email"` | queries with aliases: `FROM`, `JOIN`, `WHERE`, `ORDER BY` |
| `where` (`w`), `join` (`j`), `orderBy` (`o`), `groupBy` (`g`), `having` (`h`) | `"users" "u"` | `"u"."email"` | the same tag as `select`, named after the clause you are writing |
| `selectAs` (`sa`) | `"users" "u"` | `"u"."email" as "u_email"` | the select list only, when joined tables share column names |

And the helpers you interpolate into them:

- `all(users, posts)` expands every column of the tables; `pick(users.id, posts.title)` the ones you name.
- `as(users.email)` is the result key `selectAs` gives a column: `'u_email'`.
- `expr<number>()(fragment, 'name')` is a computed column, `(...) as "name"`.
- `rename(users.email, 'login')` is a column under another name, typed as the column is.
- `nullable(users)` is a table read through a left join: same SQL, its columns typed `| null`.
- `and(...)`, `or(...)` and `joinWith(sep)([...])` combine conditions and lists, leaving out the ones that are off.
- `raw('now()')` puts trusted SQL text in as-is, never bound.

---

## How it compares

|                                         | sql-ts | [sql-template-tag](https://github.com/blakeembrey/sql-template-tag) | [slonik](https://github.com/gajus/slonik) | [kysely](https://kysely.dev) |
|-----------------------------------------|:------:|:----------------:|:------:|:------:|
| Plain SQL is the primary API            | ✅ | ✅ | ✅ | ❌ (method-chain DSL) |
| Identifiers quoted from a typed schema  | ✅ | ❌ | manual `sql.identifier` | ✅ |
| Automatic `alias.column` / `AS alias_column` | ✅ | ❌ | ❌ | ❌ |
| One query → PostgreSQL *and* MySQL/SQLite | ✅ | ✅ | ❌ (PostgreSQL only) | per-dialect instance |
| Composable as a monoid (`concat` / `empty`) | ✅ | partial (`join`, `empty`) | ❌ | ❌ |
| Executes queries itself (wraps the driver) | ❌ (use your driver) | ❌ | ✅ | ✅ |

Pick **sql-ts** if you like SQL, use your driver directly, and want query building that fits functional code. Pick **kysely** or an ORM if you'd rather not write SQL at all.

---

## Reference

Unless an example declares its own, the examples below use these two tables:

```ts
import { schema } from '@vanit-co/sql-ts'

const users = schema({ table: 'users', columns: ['id', 'email', 'name'], alias: 'u' })
const posts = schema({ table: 'posts', columns: ['id', 'user_id', 'title'], alias: 'p' })
```

### Schema

`schema` describes a table once, for every query that uses it.

| field | type | description |
|-------|------|-------------|
| `table` | `string` | The table's name in the database |
| `columns` | `string[]` | The columns you query; each becomes a property (`users.email`) |
| `alias` | `string` (optional) | The name queries use for the table; defaults to `table` |

Without an alias, the table's own name is used: `"users" "users"` and `"users"."email"`. That works, but a short alias keeps long queries readable.

To have the columns typed, give `schema` a type record (note the extra `()`): `schema<{ id: number; email: string }>()({ ... })`. See [Typed result rows](#typed-result-rows).

#### The same table twice: `alias`

`alias(table, newAlias)` returns a copy of a schema under another alias, for self-joins or joining a table more than once. The original is left as it was.

```ts
import { schema, alias, selectAs, join, pick } from '@vanit-co/sql-ts'

const people = schema({ table: 'users', columns: ['id', 'email'] })
const reviews = schema({ table: 'reviews', columns: ['author_id', 'reviewer_id'], alias: 'r' })

const author   = alias(people, 'author')
const reviewer = alias(people, 'reviewer')

const q = selectAs`SELECT ${pick(author.email, reviewer.email)} FROM ${reviews}`
  .append(join` JOIN ${author} ON ${reviews.author_id} = ${author.id}`)
  .append(join` JOIN ${reviewer} ON ${reviews.reviewer_id} = ${reviewer.id}`)

q.text
// SELECT "author"."email" as "author_email" ,"reviewer"."email" as "reviewer_email" FROM "reviews" "r"
//   JOIN "users" "author" ON "r"."author_id" = "author"."id"
//   JOIN "users" "reviewer" ON "r"."reviewer_id" = "reviewer"."id"   (wrapped)
```

### The result object

Every tag and statement builder returns the same kind of value:

| property | description |
|----------|-------------|
| `.text` | The query for PostgreSQL: `$1` placeholders, `"` quoted names |
| `.sql` | The query for MySQL and SQLite: `?` placeholders, `` ` `` quoted names |
| `.values` | The bound values, in order |
| `.append(fragment)` | A new query with `fragment` added at the end (the original is unchanged) |
| `.name` | Set by [`preparedStatementName`](#prepared-statements-preparedstatementname) |

node-postgres reads `{ text, values }` and mysql2 reads `{ sql, values }`, so you pass the query itself. With SQLite, pass `.sql` and spread `.values`: SQLite reads `$1` as a named parameter, so `.text` would leave the values unbound.

```ts
await client.query(q)                    // node-postgres
await connection.query(q)                // mysql2
db.prepare(q.sql).all(...q.values)       // better-sqlite3, node:sqlite
```

### Template tags

#### `sql`

The base tag: tables and columns become their bare quoted names.

```ts
import { sql } from '@vanit-co/sql-ts'

const q = sql`SELECT ${users.email} FROM ${users} WHERE ${users.id} = ${42}`
q.text    // SELECT "email" FROM "users" WHERE "id" = $1
q.values  // [42]
```

#### `select` (short: `s`)

Tables are written with their alias, and columns qualified by it. Use it whenever a query names more than one table, and for the `WHERE`, `JOIN` and `ORDER BY` of one that does.

```ts
import { select } from '@vanit-co/sql-ts'

select`SELECT ${users.email} FROM ${users}`.text
// SELECT "u"."email" FROM "users" "u"
```

#### `selectAs` (short: `sa`)

Like `select`, and each column is also named `alias_column` in the result, so columns of joined tables don't collide. It belongs in the select list only: anywhere else, the `as` it adds is a syntax error (see [Common pitfalls](#common-pitfalls)).

```ts
import { selectAs } from '@vanit-co/sql-ts'

selectAs`SELECT ${users.email} FROM ${users}`.text
// SELECT "u"."email" as "u_email" FROM "users" "u"
```

#### `where`, `join`, `orderBy`, `groupBy`, `having`

The same tag as `select`, under the name of the clause you are writing, so a query reads the way it runs. Short forms: `w`, `j`, `o`, `g`, `h`.

```ts
import { select, join, where, groupBy, having, orderBy } from '@vanit-co/sql-ts'

const q = select`SELECT ${users.email}, COUNT(*) FROM ${posts}`
  .append(join` JOIN ${users} ON ${users.id} = ${posts.user_id}`)
  .append(where` WHERE ${posts.title} ILIKE ${'%sql%'}`)
  .append(groupBy` GROUP BY ${users.email}`)
  .append(having` HAVING COUNT(*) > ${1}`)
  .append(orderBy` ORDER BY ${users.email}`)

q.text
// SELECT "u"."email", COUNT(*) FROM "posts" "p" JOIN "users" "u" ON "u"."id" = "p"."user_id"
//   WHERE "p"."title" ILIKE $1 GROUP BY "u"."email" HAVING COUNT(*) > $2 ORDER BY "u"."email"   (wrapped)
q.values  // ['%sql%', 1]
```

### Column helpers: `all`, `pick` and `as`

#### `all(...tables)`

Expands every column of one or more tables, written the way the surrounding tag writes columns.

```ts
import { select, selectAs, all } from '@vanit-co/sql-ts'

select`SELECT ${all(users)}`.text
// SELECT "u"."id" ,"u"."email" ,"u"."name"

selectAs`SELECT ${all(users, posts)}`.text
// SELECT "u"."id" as "u_id" ,"u"."email" as "u_email" ,"u"."name" as "u_name"
//   ,"p"."id" as "p_id" ,"p"."user_id" as "p_user_id" ,"p"."title" as "p_title"   (wrapped)
```

#### `pick(...columns)`

Expands only the columns you name, from any tables.

```ts
import { selectAs, pick } from '@vanit-co/sql-ts'

selectAs`SELECT ${pick(users.email, posts.title)}`.text
// SELECT "u"."email" as "u_email" ,"p"."title" as "p_title"
```

#### `as(column)`

The key `selectAs` gives a column in the result, so you read rows without spelling `'u_email'` by hand.

```ts
import { as } from '@vanit-co/sql-ts'

as(users.email)   // 'u_email'
as(posts.title)   // 'p_title'

const { rows } = await client.query(q)
rows.map(row => row[as(users.email)])
```

### Typed result rows

Give `schema` a type record (note the extra `()`) and each query knows the shape of the rows it returns. This is opt-in: a plain `schema({...})` works exactly as before.

```ts
import { schema, selectAs, join, all, as, type RowOf } from '@vanit-co/sql-ts'

const users = schema<{ id: number; email: string }>()({ table: 'users', columns: ['id', 'email'], alias: 'u' })
const posts = schema<{ id: number; user_id: number; title: string | null }>()({ table: 'posts', columns: ['id', 'user_id', 'title'], alias: 'p' })

const q = selectAs`SELECT ${all(users, posts)} FROM ${posts}`
  .append(join` JOIN ${users} ON ${posts.user_id} = ${users.id}`)

type Row = RowOf<typeof q>
// { u_id: number; u_email: string; p_id: number; p_user_id: number; p_title: string | null }

const { rows } = await pg.query<RowOf<typeof q>>(q)
rows[0].p_title            // string | null
rows[0][as(posts.title)]   // the same: as(posts.title) is typed as 'p_title'
```

The examples in this section use these typed `users` and `posts`.

- `columns` must be keys of the type record, so `columns: ['id', 'emial']` is a compile error.
- `alias(users, 'author')` keeps the types and renames the keys (`author_id`, ...).
- You can name a row shape without a query: `SelectAsRow<typeof users | typeof posts.title>` gives `alias_column` keys, `Row<typeof users>` bare column names.

#### What a query's row contains: `RowOf`

`RowOf<typeof q>` is the row the query selects. Only some interpolations add to it, because the same column reads the same in a select list and in a `WHERE`:

- `all(...)` and `pick(...)` of typed tables add their columns: `alias_column` under `selectAs`, the bare name under `sql` and `select`.
- `expr<V>()(fragment, name)` adds `name: V`, and `rename(column, name)` adds `name` with the column's type (see below).
- Bare columns (`${users.id}`), tables, values and nested fragments add nothing. To select one column and have it typed, use `pick(users.id)`.
- `append` and `concat` merge both sides, so a `WHERE` or `ORDER BY` appended to a select keeps its row.

```ts
import { select, selectAs, where, all, pick, type RowOf } from '@vanit-co/sql-ts'

const q = selectAs`SELECT ${all(users)} FROM ${users}`
  .append(where` WHERE ${users.id} = ${7}`)
type R = RowOf<typeof q>     // { u_id: number; u_email: string }

const q2 = select`SELECT ${pick(users.email)} FROM ${users}`
type R2 = RowOf<typeof q2>   // { email: string }

const { rows } = await pg.query<RowOf<typeof q>>(q)
rows[0].u_email   // string
rows[0].u_name    // compile error: the query doesn't select it
```

An untyped table in `all(...)` or `pick(...)` leaves the row open (`Record<string, any>`), and so does a query nothing was inferred for, as before. `Result`, the type of any query, still accepts every typed one.

#### Running it typed on node-postgres: `query`

`pg.query<RowOf<typeof q>>(q)` works, but only where you write the type argument. Leave it out, and node-postgres hands back `any` rows however well `q` is typed: its `query` cannot read the row off the query. The `@vanit-co/sql-ts/pg` entry point does that for you.

```ts
import { query } from '@vanit-co/sql-ts/pg'

const { rows, rowCount } = await query(pool)(q)
rows[0].u_email   // string
rows[0].u_name    // compile error: the query doesn't select it
```

- It takes any client with node-postgres' `query`: a `Pool`, a `Client`, a `PoolClient`, or a union of them. sql-ts still doesn't depend on `pg`.
- It hands the query to the client unchanged and returns `{ rows, rowCount }`, with `rows` typed `RowOf<typeof q>`.
- A query nothing was inferred for still reads as `Record<string, any>`, so moving from `client.query(q)` to `query(client)(q)` never stops a key from being readable. It only types the keys it knows.

#### Computed columns: `expr`

`expr<V>()(fragment, name)` writes `(<fragment>) as "name"` and adds `name: V` to the row. It is curried like `schema<R>()`, so you give `V` and the name is inferred.

```ts
import { selectAs, select, all, expr, type RowOf } from '@vanit-co/sql-ts'

const postCount = select`select count(*)::int from ${posts} where ${posts.user_id} = ${users.id}`

const q = selectAs`SELECT ${all(users)} ,${expr<number>()(postCount, 'post_count')} FROM ${users}`
q.text
// SELECT "u"."id" as "u_id" ,"u"."email" as "u_email"
//   ,(select count(*)::int from "posts" "p" where "p"."user_id" = "u"."id") as "post_count" FROM "users" "u"   (wrapped)
type R = RowOf<typeof q>   // { u_id: number; u_email: string; post_count: number }
```

`V` is what your driver hands back, which isn't always what the SQL computes: node-postgres returns `count(*)`, a `bigint`, as a string. Hence the `::int` above.

#### A column under another name: `rename`

`rename(column, name)` writes `("alias"."column") as "name"` and adds `name` to the row with the column's own type, so you don't restate it the way `expr<V>()` needs. The column is always qualified, whatever tag it lands in.

```ts
import { select, join, pick, rename, type RowOf } from '@vanit-co/sql-ts'

const q = select`SELECT ${pick(posts.id)} ,${rename(users.email, 'author_email')} FROM ${posts}`
  .append(join` JOIN ${users} ON ${users.id} = ${posts.user_id}`)
q.text
// SELECT "p"."id" ,("u"."email") as "author_email" FROM "posts" "p" JOIN "users" "u" ON "u"."id" = "p"."user_id"   (wrapped)
type R = RowOf<typeof q>   // { id: number; author_email: string }
```

#### Left joins: `nullable`

A row's types come from the columns it selects. sql-ts doesn't read your joins, so a column of a left-joined table is typed as its table declares it, even though it reads `null` when nothing matched. `nullable(table)` says so: it returns the same table, rendered exactly the same, with every column typed `| null`. `nullable(column)` does the same for one column.

```ts
import { selectAs, join, all, nullable, type RowOf } from '@vanit-co/sql-ts'

const author = nullable(users)

const q = selectAs`SELECT ${all(posts, author)} FROM ${posts}`
  .append(join` LEFT JOIN ${author} ON ${author.id} = ${posts.user_id}`)
type R = RowOf<typeof q>
// { p_id: number; p_user_id: number; p_title: string | null; u_id: number | null; u_email: string | null }
```

It composes with `alias`, in either order (`nullable(alias(users, 'author'))`), and with `rename` (`rename(nullable(users.email), 'author_email')` is `string | null`).

#### Generating the type records from your database

Writing the type records by hand means keeping them in step with the database. The `@vanit-co/sql-ts/generate` entry point writes them for you: run its query with your own driver, and turn the rows into a type.

```ts
import { writeFileSync } from 'node:fs'
import { postgresColumns, generate } from '@vanit-co/sql-ts/generate'

const { rows } = await pg.query(postgresColumns, [['public']])   // $1: the schemas to read
writeFileSync('src/db/rows.ts', generate(rows))
```

```ts
// src/db/rows.ts, generated
export type Rows = {
  users: {
    id: number
    email: string
    created_at: Date
  }
}

// your schema file
import type { Rows } from './rows'
const users = schema<Rows['users']>()({ table: 'users', columns: ['id', 'email', 'created_at'], alias: 'u' })
```

- The types are what node-postgres returns with its default parsers, which isn't always what the column holds: `int8`, `numeric` and `money` arrive as `string`, `date` and the timestamps as `Date`, `json`/`jsonb` as `unknown`. Arrays follow the same parsers (`numeric[]` arrives as `number[]`), and an array node-postgres has no parser for, enum arrays included, arrives as its text (`string`).
- If you set your own parsers, or use another driver, override by type name (`udt_name`, with a leading `_` for an array): `generate(rows, { types: { timestamptz: 'string', int8: 'number' } })`.
- Nullable columns get `| null`, enums become a union of their labels, and a domain is read as its base type. A table is keyed `schema.table` only when you read more than one schema, and `typeName` renames the type (`Rows` by default).
- Tables and views are read. Materialized views aren't in `information_schema`, so they aren't.

Two options write more from the same rows:

```ts
writeFileSync('src/db/rows.ts', generate(rows, { inserts: true, columns: true }))
```

```ts
// src/db/rows.ts, generated
export type Rows = { ... }   // as above

export type Inserts = {
  users: {
    email: string
    created_at?: Date | string
  }
}

export const columns = {
  users: ["id", "email", "created_at"],
} as const

// your schema file
import { columns, type Inserts, type Rows } from './rows'
const users = schema<Rows['users'], Inserts['users']>()({ table: 'users', columns: columns.users, alias: 'u' })
```

- **`inserts`** writes what an insert takes, per table, and `schema<R, W>()` takes it as its second type, so that [`insert` and `update` check their values](#typed-writes). In the example, `id` is `generated always as identity`, so an insert can't name it, and `created_at` has a default, so an insert may leave it out.
  - **Required:** a `not null` column with no default.
  - **Optional (`?`):** a nullable column, one with a default, or a `by default` identity.
  - **Left out:** a generated column, an `always` identity, and a column of a view that can't be written. A table with nothing left is left out too.
  - **Types are what node-postgres sends,** which is wider than what it reads back:
    - `int8` takes `number | string | bigint`; `numeric` and `money` take `number | string`.
    - Dates and timestamps take `Date | string`; `json`/`jsonb` take `unknown`.
    - An array takes its element's type in an `Array`, and an enum takes its labels.
    - Anything else takes its text, as `string`.
    - `writeTypes` overrides by `udt_name`, as `types` does for reads.
  - `insertTypeName` renames the type (`Inserts` by default). `inserts` needs the rows of this version's `postgresColumns`, which reads defaults and identities, and throws on rows from an older one.
- **`columns`** writes every table's column names, in order, so a column added to the database reaches `all(...)` without anyone touching the list. `columnsName` renames the constant.

### Statement builders: `insert`, `update` and `updateAs`

#### `insert(table, ...rows)`

Builds an `INSERT` from one or more row objects. The columns come from the first row.

```ts
import { insert, raw } from '@vanit-co/sql-ts'

insert(users, { id: 1, email: 'alice@example.com' }).text
// insert into "users" ("id" ,"email") values ($1 ,$2)

const many = insert(users, { id: 1, email: 'alice@example.com' }, { id: 2, email: 'bob@example.com' })
many.text    // insert into "users" ("id" ,"email") values ($1 ,$2) ,($3 ,$4)
many.values  // [1, 'alice@example.com', 2, 'bob@example.com']

// raw SQL instead of a bound value
const q = insert(users, { id: raw("nextval('users_id_seq')"), email: 'alice@example.com' })
q.text    // insert into "users" ("id" ,"email") values (nextval('users_id_seq') ,$1)
q.values  // ['alice@example.com']
```

A column used as a value is written as its name rather than bound. Inside `values (...)` only MySQL accepts that; PostgreSQL and SQLite reject it.

#### `update(table, colsVals)`

Builds `UPDATE ... SET ...`; you append the `WHERE`. The table is written without its alias, so build that `WHERE` with the `sql` tag, or use [`updateAs`](#updateastable-colsvals) to use the `where` tag.

```ts
import { update, sql, raw } from '@vanit-co/sql-ts'

const q = update(users, { email: 'new@example.com' }).append(sql` WHERE ${users.id} = ${7}`)
q.text    // update "users" set "email" = $1 WHERE "id" = $2
q.values  // ['new@example.com', 7]

update(users, { id: raw('id + 1'), email: null }).text
// update "users" set "id" = id + 1 ,"email" = $1        (values: [null])

update(users, { email: users.id }).text
// update "users" set "email" = "id"                     (a column as the value)
```

`undefined` values are left out of the `SET`, and `null` is bound, setting the column to `NULL`. When every value is `undefined`, nothing is left to set, and `update` throws (`update of "users": no column to set`) rather than build `update "users"` with no `SET`, which no database accepts. The same applies to `updateAs`.

#### `updateAs(table, colsVals)`

The same as `update`, but the table carries its alias, so a `WHERE` built with the `where` tag resolves against it.

```ts
import { updateAs, where } from '@vanit-co/sql-ts'

const q = updateAs(users, { email: 'new@example.com' })
  .append(where` WHERE ${users.id} = ${42}`)
q.text    // update "users" as "u" set "email" = $1 WHERE "u"."id" = $2
q.sql     // update `users` as `u` set `email` = ? WHERE `u`.`id` = ?
q.values  // ['new@example.com', 42]
```

- The `SET` columns stay unqualified, because PostgreSQL rejects `set "u"."email"`. Columns you append to the `SET` list yourself have to be unqualified as well, so add them with the `sql` tag.
- `as` is written out because SQLite only accepts the alias with it. PostgreSQL and MySQL accept it either way.
- A table without an alias uses its name: `update "users" as "users"`.
- `RETURNING` can name the alias in PostgreSQL (`returning "u"."id"`). SQLite only takes bare column names there, so for SQLite build it with the `sql` tag.

#### Typed writes

By default, `insert` and `update` check column names but accept any value. Give a table its write type as `schema`'s second type, as [`generate`'s `inserts`](#generating-the-type-records-from-your-database) writes it, and they check the values too:

```ts
import { schema, insert, update, raw } from '@vanit-co/sql-ts'
import type { Inserts, Rows } from './rows'

// Inserts['users'] is { email: string; name?: string | null; created_at?: Date | string }
const users = schema<Rows['users'], Inserts['users']>()({ table: 'users', columns: ['id', 'email', 'name', 'created_at'], alias: 'u' })

insert(users, { email: 'ada@example.com', created_at: raw('now()') })   // fine
insert(users, { name: 'Ada' })                        // compile error: email is required
insert(users, { id: 1, email: 'ada@example.com' })    // compile error: id is generated always
update(users, { email: null })                        // compile error: email is not null
update(users, { name: null })                         // fine: name is nullable
```

- **`insert`** requires every column the write type requires, and lets the others be left out.
- **`update`** lets any column be left out.
- **Values:** each value has to be of its column's write type, a `raw(...)`, or another column. `null` goes only where the column is nullable.
- **Columns:** a column the write type doesn't have, such as a generated one, can't be named.
- Without a write type, `schema<R>()` and plain `schema({...})` accept any value, as before. You can opt in one table at a time.

### Composing queries: `append`, `concat` and `empty`

Queries never change once built: `append` returns a new one. That makes them safe to share. A base query can be extended in different ways without one use leaking into another.

#### `append` and `concat`

`q.append(fragment)` adds a fragment at the end. `concat(fragment)(q)` does the same as a curried function, which fits `pipe`.

```ts
import { select, where, concat } from '@vanit-co/sql-ts'

const base = select`SELECT ${users.id} FROM ${users}`

base.append(where` WHERE ${users.id} = ${5}`).text
// SELECT "u"."id" FROM "users" "u" WHERE "u"."id" = $1

concat(where` WHERE ${users.id} = ${5}`)(base).text
// the same
```

#### `empty`

The fragment that adds nothing: the "no filter" branch of a condition, and the starting value when you build a query from a list.

```ts
import { selectAs, join, where, concat, empty, all } from '@vanit-co/sql-ts'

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
q.text
// SELECT "u"."id" as "u_id" ,"u"."email" as "u_email" ,"u"."name" as "u_name"
//   ,"p"."id" as "p_id" ,"p"."user_id" as "p_user_id" ,"p"."title" as "p_title"
//   FROM "posts" "p" JOIN "users" "u" ON "p"."user_id" = "u"."id"
//   WHERE true AND "u"."id" = $1 AND "p"."title" LIKE $2   (wrapped)
q.values // [7, '%TypeScript%']
```

In math terms, queries form a monoid: `concat` is associative and `empty` is its identity. In practice it means any way of combining fragments (`reduce`, `pipe`, `.append` chains) gives the same query.

#### Conditions: `and`, `or` and `joinWith`

`and(...conditions)` and `or(...conditions)` join the conditions that are present and leave out the ones that are off: `undefined`, `empty`, or a group with nothing in it. That replaces the `WHERE true` + `AND ...` pattern above, and it nests.

```ts
import { selectAs, where, all, and, or } from '@vanit-co/sql-ts'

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

findPosts({ userId: 7, titleLike: '%sql%', untitled: true }).text
// SELECT ... FROM "posts" "p" WHERE (("p"."user_id" = $1) and ((("p"."title" LIKE $2) or ("p"."title" IS NULL))))   (shortened)

findPosts({ userId: 7 }).text
// SELECT ... FROM "posts" "p" WHERE (("p"."user_id" = $1))   (shortened; the empty or is left out)

findPosts({}).text
// SELECT ... FROM "posts" "p" WHERE true   (shortened)
```

- Each condition is wrapped in parentheses, and so is the whole group, so an `or` keeps its meaning inside an `and`.
- A group with nothing present renders `true` for `and` and `false` for `or`, so `WHERE ${and()}` is still valid. Inside another group it is left out, as a filter that is off, rather than read as a `false` that would empty the query.
- To combine a list, spread it: `or(...ids.map(id => where`${posts.id} = ${id}`))`.

`joinWith(separator)(parts)` is the general form: the parts present, with the separator between them, and the empty fragment if none is. The separator is SQL text written as given, like `raw`: only pass strings you wrote yourself.

```ts
import { select, joinWith, pick, expr, sql } from '@vanit-co/sql-ts'

const columns = joinWith(' ,')([select`${pick(posts.id)}`, undefined, select`${expr<boolean>()(sql`true`, 'ok')}`])
columns.text   // "p"."id" ,(true) as "ok"
```

The row of each part is kept, so `RowOf<typeof columns>` is `{ id: number; ok: boolean }`.

#### Fragments inside fragments

A fragment can be interpolated into another tag. It is spliced in: its text keeps what its own tag wrote, and its values are numbered among the outer ones. Handy for a condition you reuse.

```ts
import { select, where } from '@vanit-co/sql-ts'

const byEmail = where`${users.email} = ${'a@b.com'}`

const q = select`SELECT ${users.id} FROM ${users} WHERE ${byEmail} AND ${users.id} > ${10}`
q.text    // SELECT "u"."id" FROM "users" "u" WHERE "u"."email" = $1 AND "u"."id" > $2
q.values  // ['a@b.com', 10]
```

#### With `pipe`

Because `concat` is curried, each `concat(fragment)` is one step of a pipeline. With **ramda** (installed separately; sql-ts doesn't need it):

```ts
import { pipe } from 'ramda'
import { selectAs, join, where, concat, all } from '@vanit-co/sql-ts'

const buildQuery = (userId: number) =>
  pipe(
    concat(join` JOIN ${users} ON ${posts.user_id} = ${users.id}`),
    concat(where` WHERE ${users.id} = ${userId}`)
  )(selectAs`SELECT ${all(users, posts)} FROM ${posts}`)
```

Or with **Effect**, whose `pipe` takes the value first:

```ts
import { pipe } from 'effect'

const q = pipe(
  selectAs`SELECT ${all(users, posts)} FROM ${posts}`,
  concat(join` JOIN ${users} ON ${posts.user_id} = ${users.id}`),
  concat(where` WHERE ${users.id} = ${42}`)
)
```

### Arrays and `IN` lists

An array is bound as a single parameter, which is what the drivers expect:

```ts
const ids = [1, 2, 3]

// PostgreSQL (node-postgres): use = ANY(...)
where`WHERE ${users.id} = ANY(${ids})`.text    // WHERE "u"."id" = ANY($1)   values: [[1, 2, 3]]

// MySQL (mysql2, with .query): IN (?) expands the array
where`WHERE ${users.id} IN (${ids})`.sql       // WHERE `u`.`id` IN (?)     values: [[1, 2, 3]]
```

SQLite drivers don't expand arrays. Bind the list as JSON instead:

```ts
sql`WHERE ${users.id} IN (SELECT value FROM json_each(${JSON.stringify(ids)}))`.sql
// WHERE `id` IN (SELECT value FROM json_each(?))   values: ['[1,2,3]']
```

### Raw SQL: `raw`

`raw` puts a piece of SQL text in exactly as written, never bound. It is how you write what a value can't be: a function call, a sequence, an expression. **Only pass it strings you wrote yourself, never user input.**

```ts
import { sql, raw } from '@vanit-co/sql-ts'

const q = sql`SELECT ${raw('COUNT(*)')} AS total FROM ${users}`
q.text    // SELECT COUNT(*) AS total FROM "users"
q.values  // []
```

`raw` works anywhere a value does, including the values you pass to `insert`, `update` and `updateAs`.

### Prepared statements: `preparedStatementName`

Gives a query a name, for node-postgres' named prepared statements (`{ name, text, values }`). It returns a new query and leaves the original alone.

```ts
import { sql, all, preparedStatementName } from '@vanit-co/sql-ts'

const q = preparedStatementName(sql`SELECT ${all(users)} FROM ${users} WHERE ${users.id} = ${1}`, 'get-user-by-id')
q.name    // 'get-user-by-id'
q.text    // SELECT "id" ,"email" ,"name" FROM "users" WHERE "id" = $1
q.values  // [1]

await client.query(q)
```

### Dialect functions: `toPostgres` and `toMysql`

`.text` and `.sql` are these two functions. Call them directly if you hold a bare `Fragment` (`{ strings, binds }`) rather than a query.

```ts
import { sql, toPostgres, toMysql } from '@vanit-co/sql-ts'

const f = sql`SELECT ${users.id} FROM ${users} WHERE ${users.id} = ${42}`

toPostgres(f)  // { text: 'SELECT "id" FROM "users" WHERE "id" = $1', values: [42] }
toMysql(f)     // { sql: 'SELECT `id` FROM `users` WHERE `id` = ?', values: [42] }
```

---

## Safety

sql-ts is built so that the easy way to write a query is also the safe way:

- **Values are always bound.** Anything you interpolate that isn't a schema table, a column, a helper or another query is sent as a parameter, never as SQL text. A malicious string stays a string.
- **Names are quoted and escaped.** Table and column names come from your schema, and quotes inside them are doubled, so even an odd name can't end the identifier early.
- **`raw` is the only door for text.** It is the one way to put text into the SQL itself, and it is meant for strings you wrote, never for user input.

```ts
const name = "'; DROP TABLE users; --"

const q = sql`SELECT ${users.id} FROM ${users} WHERE ${users.email} = ${name}`
q.text    // SELECT "id" FROM "users" WHERE "email" = $1
q.values  // ["'; DROP TABLE users; --"]   (just a value)
```

---

## Common pitfalls

**Start every appended fragment with a space.** `append` joins the text as-is, so a missing space glues words together:

```ts
select`SELECT ${users.id} FROM ${users}`.append(where`WHERE ${users.id} = ${1}`).text
// SELECT "u"."id" FROM "users" "u"WHERE "u"."id" = $1          ← broken

select`SELECT ${users.id} FROM ${users}`.append(where` WHERE ${users.id} = ${1}`).text
// SELECT "u"."id" FROM "users" "u" WHERE "u"."id" = $1         ← fine
```

**Use `selectAs` for the select list only.** It names every column it writes, so in an `ORDER BY` or a `WHERE` the `as` is a syntax error. Append the rest with `orderBy`, `where` and friends:

```ts
selectAs`SELECT ${all(users)} FROM ${users} ORDER BY ${users.id}`.text
// ... ORDER BY "u"."id" as "u_id"            ← broken

selectAs`SELECT ${all(users)} FROM ${users}`.append(orderBy` ORDER BY ${users.id}`).text
// ... ORDER BY "u"."id"                      ← fine
```

**After `update`, build the `WHERE` with `sql`, or use `updateAs`.** `update` writes the table without its alias, so the `where` tag's `"u"."id"` refers to nothing:

```ts
update(users, { name: 'Ada' }).append(where` WHERE ${users.id} = ${1}`).text
// update "users" set "name" = $1 WHERE "u"."id" = $2                ← broken

update(users, { name: 'Ada' }).append(sql` WHERE ${users.id} = ${1}`).text
// update "users" set "name" = $1 WHERE "id" = $2                    ← fine

updateAs(users, { name: 'Ada' }).append(where` WHERE ${users.id} = ${1}`).text
// update "users" as "u" set "name" = $1 WHERE "u"."id" = $2         ← fine
```

**node-postgres returns big numbers as strings.** `bigint` (including `count(*)`) and `numeric` columns arrive as strings, so they can't lose precision. Cast in SQL (`count(*)::int`) or convert in code.

**With SQLite, use `.sql` and keep `RETURNING` unqualified.** SQLite reads `$1` as a named parameter, so `.text` leaves the values unbound. And its `RETURNING` only takes bare column names, so build it with the `sql` tag.

**`undefined` and `null` are not the same.** An `undefined` interpolation, or an `undefined` column in `insert`/`update`, is left out. `null` is bound and becomes `NULL`.

**Arrays bind as one parameter.** In PostgreSQL write `= ANY(${ids})`, not `IN (${ids})`. See [Arrays and `IN` lists](#arrays-and-in-lists).

---

## License

MIT
