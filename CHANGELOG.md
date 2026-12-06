# Changelog

All notable changes to this project are documented here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project uses
[Semantic Versioning](https://semver.org/).

## [1.3.1] - 2026-12-06

### Fixed
- `@vanit-co/sql-ts/pg`'s types in 1.3.0 carried their own copy of the row
  brands instead of importing them from the package root, so `query(client)(q)`
  read every row of a query built with the root as `never`. 1.3.0 was built
  over an existing `dist`, and the build read its own output back. A rebuild
  now gives the same files, and the build fails if `pg`'s types bundle the
  row types again.

## [1.3.0] - 2026-12-06

### Added
- `nullable(table)` and `nullable(column)`: a table or column read through a left
  join. It renders exactly as before, and its columns are typed `| null` in every
  row built from it.
- `rename(column, name)`: a column selected under another name,
  `("u"."email") as "name"`, adding `name` to the row with the column's own type.
- `and(...conditions)`, `or(...conditions)` and `joinWith(separator)(parts)`:
  combinators that leave out the parts that are off (`undefined`, `empty`, or a
  group with nothing in it). `and` and `or` wrap each condition and the group.
  With nothing present, they render `true` and `false`.
- `@vanit-co/sql-ts/pg`: `query(client)(q)` runs a query on node-postgres and
  returns `{ rows, rowCount }` with `rows` typed `RowOf<typeof q>`. pg's own
  `query` can't read the row off the query, so it returns `any`. The client is
  typed structurally: any `Pool`, `Client` or `PoolClient` fits, with no
  dependency on `pg`.
- Typed writes: `schema<R, W>()` takes what an insert into the table takes as a
  second type. With it, `insert` requires the columns `W` requires, `insert`
  and `update` check each value against its column's write type (or `raw`, or
  another column), and a column `W` doesn't have can't be named. Without `W`,
  nothing changes.
- `generate`: `inserts: true` also writes `Inserts`. It holds what an insert
  takes, per table: required, optional or left out by nullability, default,
  identity and generation, and typed by what node-postgres sends. `writeTypes`
  overrides by `udt_name` and `insertTypeName` renames the type.
  `columns: true` writes every table's column names, for `schema`'s `columns`.
- `postgresColumns` also reads `column_default`, `is_identity`,
  `identity_generation`, `is_generated` and `is_updatable`, which `inserts`
  needs. The new fields of `ColumnInfo` are optional.

### Changed
- `update` and `updateAs` throw when no column is left to set (every value
  `undefined`), instead of building `update "t"` with no `SET`, which no
  database accepts.

### Fixed
- A row missing a column passed for one that has it. TypeScript compared two
  `SelectAsRow` (or `Row`) instances by the variance it measured for their
  parameter, which read as independent, so `RowOf<typeof q>` of a two-column
  select was accepted where the whole table's row was expected. The rows are
  now compared key by key. Code that compiled only because of this was reading
  columns its query does not return.

## [1.2.0] - 2026-12-02

### Added
- `updateAs(table, colsVals)`: an `update` whose table carries its alias
  (`update "users" as "u" set ...`), so a `where` built with the `where` tag
  resolves against it. `update` is unchanged.
- Inferred result rows: a query carries the row its `all(...)`, `pick(...)` and
  `expr(...)` select, merged through `append` and `concat`, and `RowOf<typeof q>`
  reads it for the driver. `Result` is now `Result<R = any>`; `Result` alone is
  the untyped result it always was.
- `expr<V>()(fragment, name)`: a computed column, rendered `(<fragment>) as "name"`
  and typed `name: V`.
- `@vanit-co/sql-ts/generate`: `postgresColumns` (the introspection query) and
  `generate(columns, options)`, which writes the type records for `schema<R>()`,
  typed the way node-postgres parses each column by default.

### Fixed
- A fragment interpolated into a tag is spliced in. It used to be bound as one
  parameter holding the whole object.

## [1.1.0] - 2026-11-28

### Added
- Native ES module build (`dist/index.mjs`) alongside the CommonJS build, with an
  `exports` map and separate type declarations for `import` and `require`.
- `sideEffects: false` for better tree-shaking.
- Opt-in typed result rows: `schema<{ ... }>()({ ... })` builds a typed table, and the
  new `SelectAsRow<...>` / `Row<...>` types derive row shapes from it. `as()` returns
  the literal key (`'u_id'`) for typed columns. Plain `schema({ ... })` keeps exactly
  the types it had.
- Public type exports: `Fragment`, `Result`, `SchemaTable`, `TypedTable`, `SelectAsRow`, `Row`.

### Changed
- **Zero runtime dependencies**: `ramda` is no longer a dependency. Output is
  unchanged.

## [1.0.4] - 2026-10-28

### Added
- SQLite support documented and tested through `.sql` (`better-sqlite3`, `node:sqlite`).

## [1.0.0] - 2026-07-31

### Added
- `insert` and `update` accept `raw(...)` SQL expressions as values.
- `insert` and `update` accept column references as values, rendered as quoted identifiers.

## [0.9.0] - 2026-06-10

### Changed
- `undefined` interpolations are discarded instead of becoming bind parameters,
  which makes optional values easy to drop.

## [0.7.0] - 2026-05-03

### Security
- Identifiers are escaped (embedded quotes are doubled), fixing SQL injection
  through crafted table or column names.

## [0.5.0] - 2026-04-28

### Added
- `null` accepted as a bind parameter.

## [0.3.0] - 2026-04-06

### Added
- `groupBy`, `having` and `orderBy` tags (semantic aliases of `select`).

## [0.2.0] - 2026-04-02

### Added
- Column helpers, including `as(column)`.

## [0.0.1] - 2026-03-28

### Added
- First release: `schema`, the `sql` / `select` / `selectAs` / `join` / `where`
  tags, `all`, `pick`, `raw`, `insert`, `update`, `concat`, `empty`,
  `toMysql`, `toPostgres` and `preparedStatementName`.

