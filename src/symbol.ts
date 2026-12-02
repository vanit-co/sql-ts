// for schema
const SYM_COLUMN = Symbol('sql-ts/column')
const SYM_MULTIPLE_COLUMNS = Symbol('sql-ts/multipleColumns')
const SYM_TABLE = Symbol('sql-ts/table')

// for fragment
const SYM_RAW = Symbol('sql-ts/raw')
const SYM_IDENTIFIER = Symbol('sql-ts/identifier')

// for wildcard
const SYM_EXPR = Symbol('sql-ts/expr')

export {
  SYM_COLUMN
  ,SYM_EXPR
  ,SYM_IDENTIFIER
  ,SYM_MULTIPLE_COLUMNS
  ,SYM_RAW
  ,SYM_TABLE
}
