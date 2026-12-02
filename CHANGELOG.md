# Changelog

All notable changes to this project are documented here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project uses
[Semantic Versioning](https://semver.org/).

## [Unreleased]

### Added
- `updateAs(table, colsVals)`: an `update` whose table carries its alias
  (`update "users" as "u" set ...`), so a `where` built with the `where` tag
  resolves against it. `update` is unchanged.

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

