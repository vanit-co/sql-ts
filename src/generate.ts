// Writes the type records `schema<R>()` takes, from what the database says its
// columns are. No driver is imported: run `postgresColumns` with your own and
// hand the rows to `generate`.

// $1 is the list of schemas to read, as text[]. Tables and views: materialized
// views are not in information_schema. A domain reads as its base type. The
// default, identity, generated and updatable columns are what `inserts`
// needs to tell a column that has to be given from one that may, or can't, be.
const postgresColumns = `select c.table_schema ,c.table_name ,c.column_name ,c.ordinal_position ,c.is_nullable ,c.data_type ,c.udt_name
  ,(select array_agg(e.enumlabel::text order by e.enumsortorder)
      from pg_catalog.pg_type t
      join pg_catalog.pg_enum e on e.enumtypid = t.oid
      join pg_catalog.pg_namespace n on n.oid = t.typnamespace
     where n.nspname = c.udt_schema
       and t.typname = case when c.data_type = 'ARRAY' then substr(c.udt_name ,2) else c.udt_name end) as enum_labels
  ,c.column_default ,c.is_identity ,c.identity_generation ,c.is_generated ,c.is_updatable
from information_schema.columns c
where c.table_schema = any($1::text[])
order by c.table_schema ,c.table_name ,c.ordinal_position`

type ColumnInfo = {
  readonly table_schema: string
  readonly table_name: string
  readonly column_name: string
  readonly ordinal_position?: number | string
  // information_schema says 'YES' or 'NO'
  readonly is_nullable: string | boolean
  readonly data_type: string
  readonly udt_name: string
  readonly enum_labels?: ReadonlyArray<string> | null
  // the rest is read by `inserts` only, and absent from rows of the query
  // before 1.4. the default's text, or null for none
  readonly column_default?: string | null
  // 'YES' or 'NO'
  readonly is_identity?: string | boolean
  // 'ALWAYS' or 'BY DEFAULT' for an identity column, null otherwise
  readonly identity_generation?: string | null
  // 'ALWAYS' for a generated column, 'NEVER' otherwise
  readonly is_generated?: string | null
  // 'YES' or 'NO': a column of a view that can't be written says NO
  readonly is_updatable?: string | boolean
}

type GenerateOptions = {
  // TypeScript type by udt_name (`timestamptz`, `_int4` for an array), for a
  // driver or a parser that reads a type differently from the defaults
  readonly types?: Readonly<Record<string, string>>
  readonly typeName?: string
  // also write what an insert takes, per table: `schema<Rows['t'], Inserts['t']>()`
  readonly inserts?: boolean
  readonly insertTypeName?: string
  // the type a value is written as, by udt_name, as `types` is for reads
  readonly writeTypes?: Readonly<Record<string, string>>
  // also write every table's column names, for `schema`'s `columns`
  readonly columns?: boolean
  readonly columnsName?: string
}

// What node-postgres hands back with its default parsers (pg-types). A type it
// has no parser for arrives as the text postgres sent, so that is the fallback.
const scalarTypes: Readonly<Record<string, string>> = {
  int2: 'number' ,int4: 'number' ,oid: 'number' ,float4: 'number' ,float8: 'number'
  ,int8: 'string' ,numeric: 'string' ,money: 'string'
  ,bool: 'boolean'
  ,date: 'Date' ,timestamp: 'Date' ,timestamptz: 'Date'
  ,json: 'unknown' ,jsonb: 'unknown' ,interval: 'unknown'
  ,bytea: 'Buffer'
  ,point: '{ x: number; y: number }'
  ,circle: '{ x: number; y: number; radius: number }'
}

// Only these arrays are parsed; any other comes back as its literal ('{a,b}').
// Not always the scalar's type: numeric[] parses to numbers.
const arrayTypes: Readonly<Record<string, string>> = {
  _bool: 'Array<boolean>'
  ,_int2: 'Array<number>' ,_int4: 'Array<number>' ,_oid: 'Array<number>'
  ,_float4: 'Array<number>' ,_float8: 'Array<number>' ,_numeric: 'Array<number>'
  ,_int8: 'Array<string>'
  ,_bpchar: 'Array<string>' ,_varchar: 'Array<string>' ,_text: 'Array<string>' ,_regproc: 'Array<string>'
  ,_macaddr: 'Array<string>' ,_inet: 'Array<string>' ,_cidr: 'Array<string>' ,_uuid: 'Array<string>'
  ,_money: 'Array<string>' ,_time: 'Array<string>' ,_timetz: 'Array<string>' ,_numrange: 'Array<string>'
  ,_date: 'Array<Date>' ,_timestamp: 'Array<Date>' ,_timestamptz: 'Array<Date>'
  ,_interval: 'Array<unknown>' ,_json: 'Array<unknown>' ,_jsonb: 'Array<unknown>'
  ,_bytea: 'Array<Buffer>'
  ,_point: 'Array<{ x: number; y: number }>'
}

// What node-postgres sends as a parameter, which is wider than what it reads
// back: a number or its text for a numeric, a Date or its text for a time, and
// anything for json, which it stringifies. A JS array becomes a postgres array
// of whatever its elements are, so an array is the element's type in one.
// Anything else goes as text.
const scalarWriteTypes: Readonly<Record<string, string>> = {
  int2: 'number' ,int4: 'number' ,oid: 'number' ,float4: 'number' ,float8: 'number'
  ,int8: 'number | string | bigint' ,numeric: 'number | string' ,money: 'number | string'
  ,bool: 'boolean'
  ,date: 'Date | string' ,timestamp: 'Date | string' ,timestamptz: 'Date | string'
  ,json: 'unknown' ,jsonb: 'unknown'
  ,bytea: 'Buffer'
}

const yes = (v: string | boolean | null | undefined) => v === true || v === 'YES'

const isNullable = (c: ColumnInfo) => yes(c.is_nullable)

const literalUnion = (labels: ReadonlyArray<string>) => labels.map(l => JSON.stringify(l)).join(' | ')

const enumLabels = (c: ColumnInfo) => c.enum_labels && c.enum_labels.length > 0 ? c.enum_labels : undefined

const tsType = (types: Readonly<Record<string, string>>) => (c: ColumnInfo): string => {
  const isArray = c.data_type === 'ARRAY'
  const labels = enumLabels(c)

  const base =
    types[c.udt_name]
    ?? (isArray ? arrayTypes[c.udt_name] : undefined)
    ?? (!isArray && labels ? literalUnion(labels) : undefined)
    ?? (isArray ? 'string' : scalarTypes[c.udt_name] ?? 'string')

  return isNullable(c) ? `${base} | null` : base
}

const writeType = (types: Readonly<Record<string, string>>) => (c: ColumnInfo): string => {
  const isArray = c.data_type === 'ARRAY'
  const element = isArray ? c.udt_name.slice(1) : c.udt_name
  const labels = enumLabels(c)

  const scalar = labels ? literalUnion(labels) : types[element] ?? scalarWriteTypes[element] ?? 'string'
  const base = types[c.udt_name] ?? (isArray ? `Array<${scalar}>` : scalar)

  return isNullable(c) ? `${base} | null` : base
}

// a column no insert can name: postgres computes it, or the view can't take it
const isWritable = (c: ColumnInfo) =>
  c.is_generated !== 'ALWAYS' && c.identity_generation !== 'ALWAYS' && yes(c.is_updatable)

// a column an insert may leave out: postgres fills it with null, its default
// or the next identity
const isOptional = (c: ColumnInfo) =>
  isNullable(c) || (c.column_default !== null && c.column_default !== undefined) || yes(c.is_identity)

const key = (name: string) => /^[A-Za-z_$][A-Za-z0-9_$]*$/.test(name) ? name : JSON.stringify(name)

const byOrdinal = (a: ColumnInfo ,b: ColumnInfo) =>
  Number(a.ordinal_position ?? 0) - Number(b.ordinal_position ?? 0)

const compare = (a: string ,b: string) => a < b ? -1 : a > b ? 1 : 0

// one record per table, its fields one line each; tables with no field are left out
const record = (tables: ReadonlyArray<[string ,Array<string>]>) =>
  tables.filter(([, fields]) => fields.length > 0)
    .map(([t ,fields]) => [`  ${key(t)}: {` ,...fields.map(f => `    ${f}`) ,'  }'].join('\n'))
    .join('\n')

const typeDeclaration = (name: string ,body: string) =>
  [`export type ${name} = {` ,...(body ? [body] : []) ,'}']

// The text of a module exporting one type: table → column → TypeScript type.
// A table is keyed `schema.table` only when the columns span several schemas.
// `inserts` adds a second type, what an insert takes, and `columns` a constant
// with every table's column names.
const generate = (columns: ReadonlyArray<ColumnInfo> ,options: GenerateOptions = {}): string => {
  const typeOf = tsType(options.types ?? {})
  const qualify = new Set(columns.map(c => c.table_schema)).size > 1
  const tableKey = (c: ColumnInfo) => qualify ? `${c.table_schema}.${c.table_name}` : c.table_name

  if(options.inserts && columns.some(c => c.is_updatable === undefined))
    throw new Error('generate: inserts needs the rows of the current postgresColumns, which reads defaults and identities')

  const grouped = columns.reduce<Map<string, Array<ColumnInfo>>>(
    (m ,c) => m.set(tableKey(c) ,[...(m.get(tableKey(c)) ?? []) ,c])
    ,new Map()
  )

  const tables = [...grouped.keys()].sort(compare).map((t): [string ,Array<ColumnInfo>] => [t ,[...grouped.get(t)!].sort(byOrdinal)])

  const rows = typeDeclaration(options.typeName ?? 'Rows' ,record(tables.map(([t ,cs]) => [t ,cs.map(c => `${key(c.column_name)}: ${typeOf(c)}`)])))

  const writeOf = writeType(options.writeTypes ?? {})
  const inserts = options.inserts
    ? ['' ,...typeDeclaration(options.insertTypeName ?? 'Inserts' ,record(tables.map(([t ,cs]) => [
      t
      ,cs.filter(isWritable).map(c => `${key(c.column_name)}${isOptional(c) ? '?' : ''}: ${writeOf(c)}`)
    ])))]
    : []

  const names = options.columns
    ? [
      ''
      ,`export const ${options.columnsName ?? 'columns'} = {`
      ,...tables.map(([t ,cs]) => `  ${key(t)}: [${cs.map(c => JSON.stringify(c.column_name)).join(', ')}],`)
      ,'} as const'
    ]
    : []

  return [
    '// generated by @vanit-co/sql-ts from the database: do not edit'
    ,''
    ,...rows
    ,...inserts
    ,...names
    ,''
  ].join('\n')
}

export type { ColumnInfo ,GenerateOptions }
export { generate ,postgresColumns }
