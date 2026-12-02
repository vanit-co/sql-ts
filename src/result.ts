import { toMysql, toPostgres } from './dialect'
import { Fragment, fragment } from './fragment'
import type { Merge ,Rowed } from './row'
import { SYM_IDENTIFIER, SYM_RAW } from './symbol'

// R is the row the query was inferred to return (see row.ts). `any`, the
// default, means nothing was inferred, so `Result` alone is what it always was
// and every Result<R> is assignable to it.
type Result<R = any> = {
  append: <S = any>(s: Fragment & Rowed<S>) => Result<Merge<R, S>>
  name?: string
  sql: string
  text: string
  values: Array<any>
} & Fragment & Rowed<R>

const preparedStatementName = <R>(r: Result<R> ,n: string): Result<R> => ({ ...r ,name: n })

const concat = <S = any>(right: Fragment & Rowed<S>) => <R = any>(left: Fragment & Rowed<R>): Result<Merge<R, S>> => {
  const lastLeft = left.strings[left.strings.length - 1] ?? ''
  const firstRight = right.strings[0] ?? ''
  return result(fragment(
    [...left.strings.slice(0, -1), lastLeft + firstRight, ...right.strings.slice(1)]
    ,[...left.binds, ...right.binds]
  ))
}

const result = (s: Fragment): Result => ({
  ...s,
  append: (x: Fragment) => concat(x)(s)
  ,get sql() {
    return toMysql(s).sql
  }
  ,get text() {
    return toPostgres(s).text
  }
  ,get values() {
    return s.binds.filter((x: any) => !(x && (x[SYM_RAW] || x[SYM_IDENTIFIER])))
  }
})

export type { Result }
export {
  concat
  ,preparedStatementName
  ,result
}
