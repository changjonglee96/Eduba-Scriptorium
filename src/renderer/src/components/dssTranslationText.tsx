// "[no recoverable text]" and its Korean renderings ([복원 가능한 본문 없음], [복구할 수 있는 글자 없음], …)
const UNRECOVERABLE=/^\[(?:no recoverable text|(?:복원|복구)[^\]]*없[^\]]*)\]$/
/** Open Dead Sea translation (English, or Korean drafted from it): bracketed (restored) wording shown lighter without
 * brackets, as in the DSS text; the unrecoverable-text placeholder becomes a faint ellipsis. No note markers. */
export const dssTranslationText=(text:string)=>{let inside=false;return text.split(/(\[[^\]]*\]|[[\]])/).filter(Boolean).flatMap((part,index)=>{if(UNRECOVERABLE.test(part))return [<span className="dss-lacuna" key={index}>…</span>];if(part.length>2&&part.startsWith('[')&&part.endsWith(']'))return [<span className="dss-recon" key={index}>{part.slice(1,-1)}</span>];if(part==='[')return (inside=true,[]);if(part===']')return (inside=false,[]);return [inside?<span className="dss-recon" key={index}>{part}</span>:part]})}
