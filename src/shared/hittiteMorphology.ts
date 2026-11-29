// TLHdig morphology (Hittite `morphology_analyses.morphology_raw`) in dictionary abbreviations.
// Standard glossing abbreviations (NOM, ACC, SG, PL, PRS, MP …) stay as written; only TLHdig's own compound codes are spelled
// out in the same abbreviated style, and the "{ a → … }" alternatives are listed: "PN(m).NOM.SG.C", "CONN -nu=REFL", "NOM.SG / ACC.SG".
const CODES:Record<string,string>={
  CONNn:'CONN -nu',CONNt:'CONN -ta',CONNs:'CONN -šu',OBPs:'PTCL -šan',OBPk:'PTCL -kan',OPBk:'PTCL -kan',OBPst:'PTCL -ašta',
  QUANcar:'card. num.',QUANall:'QUANT (all)',QUANmul:'mult. num.',PPROa:'PPRO (stressed)',DEM1:'DEM (near)',DEM2:'DEM (far)',DEMadv:'DEM.ADV',
  INDFany:'INDF (any)',INDFevr:'INDF (every)',INDFevrACC:'INDF (every).ACC',INDoth:'INDF (other)',INDCL:'indecl.',INTadv:'INT.ADV',CNJadd:'CNJ (add.)',ADJG:'ADJ.GEN',
  PNm:'PN(m)',PNf:'PN(f)',STF:'stem form',HURR:'Hurr.',HITT:'Hitt.',LUW:'Luw.',HATT:'Hatt.'
}
const code=(value:string)=>value.replace(/[A-Za-z]+/g,word=>CODES[word]??word)
export function readableHittiteMorphology(value:unknown):string|undefined{
  const text=typeof value==='string'?value.trim():''
  if(!text)return undefined
  const alternatives=[...new Set([...text.matchAll(/\{\s*[^}→]*→\s*([^}]*)\}/g)].map(match=>code(match[1].trim())).filter(Boolean))]
  return alternatives.length?alternatives.join(' / '):code(text)
}
