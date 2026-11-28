import { Fragment, stringfyIdentifierAndRaw } from './fragment'

type MysqlResult = { readonly sql: string; readonly values: ReadonlyArray<unknown> }
type PostgresResult = { readonly text: string; readonly values: ReadonlyArray<unknown> }

const toMysql = (s: Fragment): MysqlResult => {
  const ss = stringfyIdentifierAndRaw('`')(s)
  return { sql: [...ss.strings].join('?'), values: ss.binds }
}

const toPostgres = (s: Fragment): PostgresResult => {
  const ss = stringfyIdentifierAndRaw('"')(s)
  return {
    text: ss.strings[0] + ss.strings.slice(1).map((str, i) => `$${i + 1}${str}`).join(''),
    values: ss.binds
  }
}

export { toMysql, toPostgres }
export type { MysqlResult, PostgresResult }
