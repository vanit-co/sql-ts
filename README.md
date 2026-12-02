# @vanit-co/sql-ts

[![npm](https://img.shields.io/npm/v/@vanit-co/sql-ts)](https://www.npmjs.com/package/@vanit-co/sql-ts)
[![CI](https://github.com/vanit-co/sql-ts/actions/workflows/ci.yml/badge.svg)](https://github.com/vanit-co/sql-ts/actions/workflows/ci.yml)
[![minzipped size](https://img.shields.io/bundlephobia/minzip/@vanit-co/sql-ts)](https://bundlephobia.com/package/@vanit-co/sql-ts)
![types included](https://img.shields.io/npm/types/@vanit-co/sql-ts)
[![license](https://img.shields.io/npm/l/@vanit-co/sql-ts)](./LICENSE)

**Write plain SQL. Get quoted identifiers, qualified columns and bound parameters for free. Compose queries like data.**

A TypeScript SQL builder using tagged template literals. No DSL to learn, no magic, no ORM. **Zero dependencies, ~2 KB gzipped, ESM and CommonJS.**

Supports **PostgreSQL** (`$n` placeholders, `"` identifiers), **MySQL** (`?` placeholders, `` ` `` identifiers) and **SQLite** (through the MySQL format, see [Result object](#result-object)), all from the same query.

```sh
npm install @vanit-co/sql-ts
```

### In 30 seconds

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
q.sql    // same query for MySQL / SQLite: `u`.`id` ... WHERE `u`.`id` = ?
q.values // [7]

await pg.query(q)  // node-postgres reads { text, values }
```

A typo like `users.emial` is a compile error, and every query is an immutable value you can pass around, `reduce` over or `pipe` through.

### How it compares

|                                         | sql-ts | [sql-template-tag](https://github.com/blakeembrey/sql-template-tag) | [slonik](https://github.com/gajus/slonik) | [kysely](https://kysely.dev) |
|-----------------------------------------|:------:|:----------------:|:------:|:------:|
| Plain SQL is the primary API            | ✅ | ✅ | ✅ | ❌ (method-chain DSL) |
| Identifiers quoted from a typed schema  | ✅ | ❌ | manual `sql.identifier` | ✅ |
| Automatic `alias.column` / `AS alias_column` | ✅ | ❌ | ❌ | ❌ |
| One query → PostgreSQL *and* MySQL/SQLite | ✅ | ✅ | ❌ (PostgreSQL only) | per-dialect instance |
| Composable as a monoid (`concat` / `empty`) | ✅ | partial (`join`, `empty`) | ❌ | ❌ |
| Executes queries itself (wraps the driver) | ❌ (use your driver) | ❌ | ✅ | ✅ |

Pick **sql-ts** if you like SQL, use your driver directly, and want query building that fits functional code. Pick **kysely** or an ORM if you'd rather not write SQL at all.

## Why this library?

Writing raw SQL in TypeScript runs into a set of recurring friction points that this library addresses directly:

- **Automatic identifier quoting** - table and column names are interpolated as properly quoted identifiers (`` `name` `` for MySQL, `"name"` for PostgreSQL), never as bind parameters. No manual quoting, no dialect-specific escaping scattered across your codebase.

- **Table alias and qualified column references** - the `select` tag (and its aliases `groupBy`, `having`, `join`, `orderBy`, `where`) automatically expands schema tables as `"table" "alias"` and columns as `"alias"."column"`, so JOIN-heavy queries stay unambiguous without hand-writing every qualified reference.

- **Column alias expansion** - `selectAs` goes further, rendering each column as `"alias"."column" as "alias_column"`. When querying multiple joined tables, result-set keys no longer collide.

- **`concat` and `empty` as a monoid** - every tagged template and statement builder returns a `Fragment`. `concat` joins two fragments into one, and `empty` is the identity element. This lets you accumulate query fragments conditionally with `reduce`, compose them with `pipe`, or chain them with `.append` - treating query construction as plain data transformation.

- **`all` and `pick` helpers** - expand an entire table's columns or a chosen subset into a comma-separated list inside any tag, so `SELECT ${all(users, posts)}` replaces repetitive column lists without losing type safety.

## Quick example

**sql** tag takes care of quoting the identifiers (tables and columns) with the proper quotes `` ` `` for MySQL and `"` for PostgreSQL.

```ts
import { schema, sql, all } from '@vanit-co/sql-ts'

const users = schema({ table: 'users', columns: ['id', 'email'] })

const query = sql`SELECT ${all(users)} FROM ${users} WHERE ${users.id} = ${42}`

// PostgreSQL
console.log(query.text)   // SELECT "id" ,"email" FROM "users" WHERE "id" = $1

// MySQL
console.log(query.sql)    // SELECT `id` ,`email` FROM `users` WHERE `id` = ?

console.log(query.values) // [42]
```

## Full query example

**select** tag works like **sql** but automatically adds table aliases and column prefixes. The other tags **groupBy**, **having**, **join**, **orderBy** and **where** are just aliases to **select** with the aim of maintaining semantics. The **selectAs** tag besides the column prefixes will also add the column alias using the format `$prefix_$columnName`.

```ts
import { schema, select, selectAs, join, where, all, insert, update, empty } from '@vanit-co/sql-ts'

const users = schema({ table: 'users', columns: ['id', 'email'], alias: 'u' })
const posts = schema({ table: 'posts', columns: ['id', 'user_id', 'title'], alias: 'p' })

const id = 42

// SELECT with JOIN
const query = selectAs`SELECT ${all(users, posts)} FROM ${posts}`
  .append(join`JOIN ${users} ON ${posts.user_id} = ${users.id}`)
  .append(id ? where`WHERE ${users.id} = ${42}` : empty)

query.text
// SELECT "u"."id" as "u_id" ,"u"."email" as "u_email" ,"p"."id" as "p_id" ,"p"."user_id" as "p_user_id" ,"p"."title" as "p_title"
// FROM "posts" "p"
// JOIN "users" "u" ON "p"."user_id" = "u"."id"
// WHERE "u"."id" = $1
query.values // [42]

// INSERT
const ins = insert(users, { id: 1, email: 'alice@example.com' })
ins.text    // insert into "users" ("id" ,"email") values ($1 ,$2)
ins.values  // [1, 'alice@example.com']

// UPDATE
const upd = update(users, { email: 'new@example.com' }).append(sql` where ${users.id} = ${id}`)
upd.text    // update "users" set "email" = $1 where "id" = $2
upd.values  // ['new@example.com', 42]
```

---

## Core concepts

### Schema

Define your tables once. The schema carries table and column metadata used by the template tags to produce properly quoted, prefixed identifiers.

```ts
import { schema } from '@vanit-co/sql-ts'

const users = schema({ table: 'users', columns: ['id', 'email'] })

// With a table alias (useful for self-joins or verbose table names)
const u = schema({ table: 'users', columns: ['id', 'email'], alias: 'u' })
```

`schema` takes:
| field | type | description |
|-------|------|-------------|
| `table` | `string` | The actual table name in the database |
| `columns` | `string[]` | Column names to expose as typed properties |
| `alias` | `string` (optional) | Alias used for prefixing columns; defaults to `table` |

After calling `schema`, the returned object has a typed property for each column (`users.id`, `users.email`, etc.).

#### Multiple aliases for the same table: `alias`

`alias(table, newAlias)` returns a copy of a schema under a different alias, keeping the same table and typed columns. The original schema is left untouched, so it is handy in local scope for self-joins or joining the same table more than once.

```ts
import { schema, alias, selectAs, join, pick } from '@vanit-co/sql-ts'

const users = schema({ table: 'users', columns: ['id', 'email'] })
const posts = schema({ table: 'posts', columns: ['author_id', 'reviewer_id'], alias: 'p' })

const author   = alias(users, 'author')
const reviewer = alias(users, 'reviewer')

const q = selectAs`SELECT ${pick(author.email, reviewer.email)} FROM ${posts}`
  .append(join` JOIN ${author} ON ${posts.author_id} = ${author.id}`)
  .append(join` JOIN ${reviewer} ON ${posts.reviewer_id} = ${reviewer.id}`)

q.text
// SELECT "author"."email" as "author_email" ,"reviewer"."email" as "reviewer_email" FROM "posts" "p"
//   JOIN "users" "author" ON "p"."author_id" = "author"."id"
//   JOIN "users" "reviewer" ON "p"."reviewer_id" = "reviewer"."id"
```

---

### Result object

Every template tag and statement builder returns a `Result` object with three properties:

| property | description |
|----------|-------------|
| `.sql` | Query string in MySQL format (`?` placeholders, backtick-quoted identifiers), also used for SQLite |
| `.text` | Query string in PostgreSQL format (`$n` placeholders, double-quote identifiers) |
| `.values` | Array of bind values in order, ready to pass to your database driver |

Pass these directly to your driver:

```ts
// node-postgres (pg)
await client.query(query)

// mysql2
await connection.query(query)

// better-sqlite3 / node:sqlite
db.prepare(query.sql).all(...query.values)
```

SQLite accepts backtick-quoted identifiers and `?` placeholders, so use `.sql` with it. Do not use `.text`: SQLite reads `$1` as a named parameter, so positional values won't bind.

---

## Template tag functions

### `sql`

The base tag. Interpolated plain values become bind parameters. Interpolated schema tables become their bare name identifier; columns become their bare column name identifier (no table prefix).

```ts
import { sql } from '@vanit-co/sql-ts'

const users = schema({ table: 'users', columns: ['id', 'email'] })

// Plain values → bind parameters
const q1 = sql`SELECT * FROM users WHERE id = ${42}`
q1.text   // SELECT * FROM users WHERE id = $1
q1.values // [42]

// Schema table → quoted identifier (name only)
const q2 = sql`FROM ${users}`
q2.text   // FROM "users"

// Schema column → quoted identifier (name only, no prefix)
const q3 = sql`SELECT ${users.id}`
q3.text   // SELECT "id"
```

### `select` (alias: `s`)

Like `sql`, but schema tables are rendered as `"name" "alias"` and columns are rendered as `"alias"."column"`. Use this for `SELECT`, `FROM`, `JOIN`, and `WHERE` clauses when you want fully qualified column references.

```ts
import { select, s, schema } from '@vanit-co/sql-ts'

const users = schema({ table: 'users', columns: ['id', 'email'] })
const u = schema({ table: 'users', columns: ['id', 'email'], alias: 'u' })

// Table → name + alias
select`FROM ${users}`.text  // FROM "users" "users"
select`FROM ${u}`.text      // FROM "users" "u"

// Column → alias.column
select`SELECT ${users.email}`.text  // SELECT "users"."email"
select`SELECT ${u.email}`.text      // SELECT "u"."email"

// Mix with values
select`SELECT ${users.id} WHERE id = ${7}`.text    // SELECT "users"."id" WHERE id = $1
select`SELECT ${users.id} WHERE id = ${7}`.values  // [7]

// Short alias
s`SELECT ${users.id}`.text  // SELECT "users"."id"
```

### `selectAs` (alias: `sa`)

Same as `select` for tables, but columns are rendered as `"alias"."column" as "alias_column"`. Use this when fetching from multiple joined tables and you want unambiguous aliased column names in the result set.

```ts
import { selectAs, sa, schema } from '@vanit-co/sql-ts'

const users = schema({ table: 'users', columns: ['id', 'email'] })
const u = schema({ table: 'users', columns: ['id', 'email'], alias: 'u' })

selectAs`SELECT ${users.id}`.text   // SELECT "users"."id" as "users_id"
selectAs`SELECT ${users.email}`.text // SELECT "users"."email" as "users_email"

// With alias
sa`SELECT ${u.email}`.text  // SELECT "u"."email" as "u_email"
```

### `groupBy` (alias: `g`), `having` (alias: `h`), `join` (alias: `j`), `orderBy` (alias: `o`) and `where` (alias: `w`)

These are all identical to `select`. They exist as semantic aliases so your query construction reads naturally - each tag signals which SQL clause it belongs to.

```ts
import { select, join, j, where, w, groupBy, g, having, h, orderBy, o, schema } from '@vanit-co/sql-ts'

const posts = schema({ table: 'posts', columns: ['id', 'user_id', 'title'] })
const users = schema({ table: 'users', columns: ['id', 'email'] })

const q = select`SELECT ${posts.title}, ${users.email}`
const fromClause = join` FROM ${posts}`
const joinClause = join` JOIN ${users} ON ${posts.user_id} = ${users.id}`
const whereClause = where` WHERE ${users.id} = ${99}`
const groupClause = groupBy` GROUP BY ${posts.title}`
const havingClause = having` HAVING COUNT(${posts.id}) > ${1}`
const orderClause = orderBy` ORDER BY ${posts.title}`
```

---

## Column helpers: `all` and `pick`

Use these inside any template tag to expand multiple columns at once.

### `all(...tables)`

Expands every column from one or more schema tables.

```ts
import { select, selectAs, schema, all } from '@vanit-co/sql-ts'

const users = schema({ table: 'users', columns: ['id', 'email'] })
const posts = schema({ table: 'posts', columns: ['title', 'body'] })

// Single table
select`SELECT ${all(users)}`.text
// SELECT "users"."id" ,"users"."email"

// Multiple tables
select`SELECT ${all(users, posts)}`.text
// SELECT "users"."id" ,"users"."email" ,"posts"."title" ,"posts"."body"

// With selectAs for aliased columns
selectAs`SELECT ${all(users)}`.text
// SELECT "users"."id" as "users_id" ,"users"."email" as "users_email"
```

### `pick(...columns)`

Expands a specific subset of columns from any tables.

```ts
import { select, selectAs, schema, pick } from '@vanit-co/sql-ts'

const users = schema({ table: 'users', columns: ['id', 'email', 'name'] })
const posts = schema({ table: 'posts', columns: ['title', 'body'] })

// Pick from one table
select`SELECT ${pick(users.id, users.email)}`.text
// SELECT "users"."id" ,"users"."email"

// Pick from different tables
select`SELECT ${pick(users.id, posts.title)}`.text
// SELECT "users"."id" ,"posts"."title"

// With selectAs
selectAs`SELECT ${pick(users.id, users.email)}`.text
// SELECT "users"."id" as "users_id" ,"users"."email" as "users_email"
```

### `as(column)`

Returns the aliased column name as a plain string - the same `prefix_name` string that `selectAs` writes into the SQL `AS` clause. Use this to read a column out of query results by its aliased key without repeating the string manually.

```ts
import { schema, as, selectAs, all } from '@vanit-co/sql-ts'

const users = schema({ table: 'users', columns: ['id', 'email'] })
const u = schema({ table: 'users', columns: ['id', 'email'], alias: 'u' })

as(users.id)     // 'users_id'
as(users.email)  // 'users_email'

as(u.id)         // 'u_id'
as(u.email)      // 'u_email'
```

This is particularly useful when mapping over result rows:

```ts
const rows = await client.query(selectAs`SELECT ${all(users)} FROM ${users}`)

rows.map(row => ({
  id:    row[as(users.id)],    // row['users_id']
  email: row[as(users.email)], // row['users_email']
}))
```

---

## Typed result rows

Pass a type record to `schema` (note the extra `()`) and the library can derive the row type of your queries. This is opt-in: plain `schema({...})` works exactly as before.

```ts
import { schema, selectAs, join, all, as, type SelectAsRow, type Row } from '@vanit-co/sql-ts'

const users = schema<{ id: number; email: string }>()({ table: 'users', columns: ['id', 'email'], alias: 'u' })
const posts = schema<{ id: number; user_id: number; title: string | null }>()({ table: 'posts', columns: ['id', 'user_id', 'title'], alias: 'p' })

// selectAs keys: alias_column
type PostWithAuthor = SelectAsRow<typeof users | typeof posts>
// { u_id: number; u_email: string; p_id: number; p_user_id: number; p_title: string | null }

const q = selectAs`SELECT ${all(users, posts)} FROM ${posts}`
  .append(join` JOIN ${users} ON ${posts.user_id} = ${users.id}`)

const { rows } = await pg.query<RowOf<typeof q>>(q)   // RowOf<typeof q> is PostWithAuthor
rows[0][as(posts.title)]   // string | null, and as(posts.title) is typed as 'p_title'
```

- `SelectAsRow<...>` takes tables or single columns (`typeof users.email | typeof posts.title`), matching `all(...)` and `pick(...)`.
- `Row<typeof users>` gives bare column names (`{ id: number; email: string }`), matching `sql` / `select`.
- `columns` must be keys of the type record, so `columns: ['id', 'emial']` is a compile error.
- `alias(users, 'author')` keeps the types and re-prefixes the keys (`author_id`, ...).

### Inferred rows: `RowOf`

A query carries the row it selects, so you don't have to name it. `RowOf<typeof q>` reads it, for the driver:

```ts
import { selectAs, select, where, all, pick, type RowOf } from '@vanit-co/sql-ts'

const q = selectAs`SELECT ${all(users)} FROM ${users}`
  .append(where` WHERE ${users.id} = ${7}`)
type R = RowOf<typeof q>                // { u_id: number; u_email: string }

const q2 = select`SELECT ${pick(users.email)} FROM ${users}`
type R2 = RowOf<typeof q2>              // { email: string }

const { rows } = await pg.query<RowOf<typeof q>>(q)
rows[0].u_email                          // string
rows[0].u_name                           // compile error: not selected
```

Only some interpolations add to the row, because the same column reads the same in a select list and in a `WHERE`:

- `all(...)` and `pick(...)` of typed tables add their columns: `alias_column` under `selectAs`, the bare name under `sql` and `select`.
- `expr<V>()(fragment, name)` adds `name: V`, whatever the tag (see below).
- Bare columns (`${users.id}`), tables, values and nested fragments add nothing. To select a single column and have it typed, use `pick(users.id)`.
- `append` and `concat` merge both sides, so a `WHERE` or `ORDER BY` appended to a select keeps its row.
- An untyped table in `all(...)` or `pick(...)` leaves the row open (`Record<string, any>`), and a query nothing was inferred for reads as `Record<string, any>`, as before. `Result` on its own is still the untyped result, and every typed one is assignable to it.

### Computed columns: `expr`

`expr<V>()(fragment, name)` renders `(<fragment>) as "name"` and types the column. It is curried like `schema<R>()`, so `V` is given and the name is inferred:

```ts
import { selectAs, select, all, expr, type RowOf } from '@vanit-co/sql-ts'

const postCount = select`select count(*)::int from ${posts} where ${posts.user_id} = ${users.id}`

const q = selectAs`SELECT ${all(users)} ,${expr<number>()(postCount, 'post_count')} FROM ${users}`
q.text
// SELECT "u"."id" as "u_id" ,"u"."email" as "u_email"
//   ,(select count(*)::int from "posts" "p" where "p"."user_id" = "u"."id") as "post_count" FROM "users" "u"
type R = RowOf<typeof q>   // { u_id: number; u_email: string; post_count: number }
```

`V` is what the driver hands back, which is not always what the SQL computes: node-postgres returns `count(*)` (a `bigint`) as a string, hence the `::int` above.

### Generating the type records: `@vanit-co/sql-ts/generate`

The type records can be generated from the database, so they can't drift from the schema. The `generate` subpath has the introspection query and a function that turns its rows into a type. It imports no driver: you run the query with your own.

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

- The types are what node-postgres returns with its default parsers, not what the column holds: `int8`, `numeric` and `money` are `string`, `date` and the timestamps are `Date`, `json`/`jsonb` are `unknown`. Arrays follow the same parsers (`numeric[]` is `number[]`), and an array node-postgres has no parser for, enum arrays included, comes back as its literal (`string`).
- If you set your own parsers, or use another driver, say so with `types`, keyed by `udt_name` (`_name` for an array): `generate(rows, { types: { timestamptz: 'string', int8: 'number' } })`.
- Nullable columns get `| null`, enums become a union of their labels, a domain is read as its base type, and a table is keyed `schema.table` only when more than one schema is read. `typeName` renames the type (`Rows` by default).
- Tables and views are read; materialized views aren't in `information_schema`, so they aren't.

---

## Statement builders: `insert`, `update` and `updateAs`

### `insert(table, ...rows)`

Builds a parameterised `INSERT` statement. Accepts one or more row objects. Column names from the first row are used; table and column names are properly quoted identifiers (never bind params).

```ts
import { schema, insert, raw } from '@vanit-co/sql-ts'

const users = schema({ table: 'users', columns: ['id', 'email'] })

// Single row
const q1 = insert(users, { id: 1, email: 'alice@example.com' })
q1.text    // insert into "users" ("id" ,"email") values ($1 ,$2)
q1.values  // [1, 'alice@example.com']

// Multiple rows
const q2 = insert(users,
  { id: 1, email: 'alice@example.com' },
  { id: 2, email: 'bob@example.com' }
)
q2.text    // insert into "users" ("id" ,"email") values ($1 ,$2) ,($3 ,$4)
q2.values  // [1, 'alice@example.com', 2, 'bob@example.com']

// Raw SQL expressions instead of bind params
const q3 = insert(users, { id: raw("nextval('users_id_seq')"), email: 'alice@example.com' })
q3.text    // insert into "users" ("id" ,"email") values (nextval('users_id_seq') ,$1)
q3.values  // ['alice@example.com']
```

Column objects used as values are resolved to quoted identifiers rather than bound. They render unprefixed, since the statement has no alias in scope. Referencing a column inside `values (...)` is only accepted by MySQL; PostgreSQL and SQLite reject it.

### `update(table, colsVals)`

Builds a parameterised `UPDATE ... SET ...` statement (without a `WHERE` clause - compose that separately using `concat`). The table is written without its alias, so build the `WHERE` with the `sql` tag; to use the `where` tag, use [`updateAs`](#updateastable-colsvals).

```ts
import { schema, update, raw } from '@vanit-co/sql-ts'

const users = schema({ table: 'users', columns: ['id', 'email'] })

const q = update(users, { email: 'new@example.com' })
q.text    // update "users" set "email" = $1
q.values  // ['new@example.com']

// Multiple columns
const q2 = update(users, { id: 99, email: 'updated@example.com' })
q2.text    // update "users" set "id" = $1 ,"email" = $2
q2.values  // [99, 'updated@example.com']

// Raw SQL expressions instead of bind params
const q3 = update(users, { id: raw('id + 1'), email: 'updated@example.com' })
q3.text    // update "users" set "id" = id + 1 ,"email" = $1
q3.values  // ['updated@example.com']

// Column objects as values, resolved to quoted identifiers
const q4 = update(users, { email: users.id })
q4.text    // update "users" set "email" = "id"
q4.values  // []
```

### `updateAs(table, colsVals)`

Same as `update`, but the table carries its alias, so a `WHERE` built with the `where` tag (whose columns are qualified with the alias) resolves against it. Everything else (`raw`, column values, `null` bound, `undefined` dropped) works as in `update`.

```ts
import { schema, updateAs, where } from '@vanit-co/sql-ts'

const users = schema({ table: 'users', columns: ['id', 'email'], alias: 'u' })

const q = updateAs(users, { email: 'new@example.com' })
  .append(where` where ${users.id} = ${42}`)
q.text    // update "users" as "u" set "email" = $1 where "u"."id" = $2
q.sql     // update `users` as `u` set `email` = ? where `u`.`id` = ?
q.values  // ['new@example.com', 42]
```

- The `SET` columns stay unqualified, because PostgreSQL rejects `set "u"."email"`. Columns you append to the `SET` list yourself have to be unqualified as well, so add them with the `sql` tag.
- `as` is written out because SQLite only accepts the alias with it. PostgreSQL and MySQL accept it either way.
- A table without an alias uses its name: `update "users" as "users"`.
- `RETURNING` can name the alias in PostgreSQL (`returning "u"."id"`). SQLite only takes bare column names there, so for SQLite build it with the `sql` tag.

---

## Composing queries (functional by design): `concat` and `empty`

Every tag and statement builder returns an immutable value, and fragments form a monoid: `concat` is associative and `empty` is its identity. Query building becomes ordinary data transformation, so it works with `reduce`, `pipe` (ramda, Effect, fp-ts) or plain `.append` chains.

A fragment can also be interpolated into a tag, and it is spliced in: its text keeps what its own tag rendered, and its values are numbered among the outer ones.

```ts
const byEmail = where`${users.email} = ${'a@b.com'}`
const q = select`SELECT ${users.id} FROM ${users} WHERE ${byEmail} AND ${users.id} > ${10}`
q.text    // SELECT "u"."id" FROM "users" "u" WHERE "u"."email" = $1 AND "u"."id" > $2
q.values  // ['a@b.com', 10]
```

### `concat`

Joins two `Fragment` objects into one. `concat` is curried - `concat(right)(left)` appends `right` after `left`.

```ts
import { select, where, concat, schema } from '@vanit-co/sql-ts'

const users = schema({ table: 'users', columns: ['id', 'email'] })

const base   = select`SELECT ${users.id} FROM ${users}`
const clause = where`WHERE ${users.id} = ${5}`

const full = concat(clause)(base)
full.text    // SELECT "users"."id" FROM "users" "users" WHERE "users"."id" = $1
full.values  // [5]
```

You can also use the `.append` method on a `Result`:

```ts
const full = base.append(where`WHERE ${users.id} = ${5}`)
```


**Composing queries with `pipe`**

Because `concat` is curried, it fits naturally into a `pipe`. Each `concat(fragment)` call becomes one step in the pipeline, appending a fragment to the result of the previous step.

Using **ramda** (`npm install ramda`, not needed by this package itself):

```ts
import { pipe } from 'ramda'
import { schema, selectAs, join, where, concat, all } from '@vanit-co/sql-ts'

const users = schema({ table: 'users', columns: ['id', 'email'], alias: 'u' })
const posts = schema({ table: 'posts', columns: ['id', 'user_id', 'title'], alias: 'p' })

const buildQuery = (userId: number) =>
  pipe(
    concat(join` JOIN ${users} ON ${posts.user_id} = ${users.id}`),
    concat(where` WHERE ${users.id} = ${userId}`)
  )(selectAs`SELECT ${all(users, posts)} FROM ${posts}`)

const q = buildQuery(42)
q.text
// SELECT "u"."id" as "u_id" ,"u"."email" as "u_email"
//        ,"p"."id" as "p_id" ,"p"."user_id" as "p_user_id" ,"p"."title" as "p_title"
// FROM "posts" "p"
//   JOIN "users" "u" ON "p"."user_id" = "u"."id"
//  WHERE "u"."id" = $1
q.values // [42]
```

Using **Effect** (`pipe` is data-first, which many find more readable):

```ts
import { pipe } from 'effect'
import { schema, selectAs, join, where, concat, all } from '@vanit-co/sql-ts'

const q = pipe(
  selectAs`SELECT ${all(users, posts)} FROM ${posts}`,
  concat(join` JOIN ${users} ON ${posts.user_id} = ${users.id}`),
  concat(where` WHERE ${users.id} = ${42}`)
)
```

### `empty`

An empty fragment. Acts as the identity element for `concat` - useful as the starting value when accumulating fragments conditionally.

```ts
import { pipe, reduce } from 'ramda'
import { schema, select, join, where, concat, empty, all } from '@vanit-co/sql-ts'

const users = schema({ table: 'users', columns: ['id', 'email'], alias: 'u' })
const posts = schema({ table: 'posts', columns: ['id', 'user_id', 'title'], alias: 'p' })

type Filters = { userId?: number; titleLike?: string }

const buildPostsQuery = ({ userId, titleLike }: Filters) => {
  const clauses = [
    select`SELECT ${all(users, posts)} FROM ${posts}`,
    join` JOIN ${users} ON ${posts.user_id} = ${users.id}`,
    userId ? where` WHERE ${users.id} = ${userId}` : empty,
    titleLike ? where` AND ${posts.title} LIKE ${titleLike}` : empty,
  ]

  return reduce(
    (acc, clause) => concat(clause)(acc),
    empty,
    clauses
  )
}

const q = buildPostsQuery({ userId: 7, titleLike: '%TypeScript%' })
q.text
// SELECT "u"."id" as "u_id" ,"u"."email" as "u_email"
//        ,"p"."id" as "p_id" ,"p"."user_id" as "p_user_id" ,"p"."title" as "p_title"
// FROM "posts" "p"
//   JOIN "users" "u" ON "p"."user_id" = "u"."id"
//  WHERE "u"."id" = $1
//    AND "p"."title" LIKE $2
q.values // [7, '%TypeScript%']
```

---

## Arrays and `IN` lists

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

---

## Dialect functions: `toMysql` and `toPostgres`

Convert any `Fragment` directly to a dialect-specific result. The template tags already expose `.sql` and `.text` on their return value, but you can call these directly when working with raw fragments.

```ts
import { toMysql, toPostgres } from '@vanit-co/sql-ts'

const result = toPostgres(someFragment)
// { text: 'SELECT ... WHERE id = $1', values: [42] }

const mysqlResult = toMysql(someFragment)
// { sql: 'SELECT ... WHERE id = ?', values: [42] }
```

---

## Escaping and raw SQL: `raw`

By default, every interpolated value is treated as a bind parameter. Use `raw` to inject an unescaped SQL snippet directly into the query string. **Only use `raw` with trusted, static strings.**

```ts
import { sql, raw } from '@vanit-co/sql-ts'

const q = sql`SELECT ${raw('COUNT(*)')} AS total FROM users`
q.text    // SELECT COUNT(*) AS total FROM users
q.values  // []
```

`raw` works anywhere a value is accepted, including the column values passed to `insert`, `update` and `updateAs`.

---

## Prepared statements: `preparedStatementName`

Attach a name to a `Result` for use with named prepared statements (e.g., `pg`'s `{ name, text, values }` query format).

```ts
import { sql, preparedStatementName } from '@vanit-co/sql-ts'

const q = sql`SELECT * FROM ${users} WHERE id = ${1}`
const named = preparedStatementName(q, 'get-user-by-id')

named.name   // 'get-user-by-id'
named.text   // SELECT * FROM users WHERE id = $1
named.values // [1]

// Pass to pg:
await client.query(named)
```

`preparedStatementName` does not mutate the original result - it returns a new object.

---

## License

MIT
