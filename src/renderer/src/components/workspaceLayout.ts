/** Same drag limits, also applied to potentially stale/corrupt session preferences. */
export function normalizeSplitRatio(value:unknown){
  const number=value===null||value===undefined||value===''?NaN:Number(value)
  return Number.isFinite(number)?Math.min(.75,Math.max(.25,number)):.5
}
