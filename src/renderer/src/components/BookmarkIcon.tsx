import {useId} from 'react'

// A Gem paper clip gripping the verse's top edge. The SVG's y=20 line sits exactly on the top of the verse ("the page").
// The clip is ONE continuous wire: dark rim, steel body, thin highlight, each drawn from the same path (no joins, caps or
// offset copies that would look like a second wire at the bends). The part of the inner loop that
// is behind the page is hidden by a mask: below the edge, only the outer loop (in front of the page) shows. Absolutely
// positioned by .passage-bookmark, so it never changes the verse layout.
const EDGE=20
// outer free end x=6 (y 10→54), bottom bend → x=22 (54→8), top bend → x=10 (8→47), inner bend → x=18 (47→24, end)
const WIRE='M6 10V54A8 8 0 0 0 22 54V8A6 6 0 0 0 10 8V47A4 4 0 0 0 18 47V24'
export function BookmarkIcon({compact=false}:{compact?:boolean}){
  const id=useId().replaceAll(':',''),shine=`h${id}`,page=`p${id}`,shade=`s${id}`
  return <svg className={`bookmark-icon${compact?' compact':''}`} viewBox="0 0 28 64" fill="none" aria-hidden="true">
    <defs>
      <linearGradient id={shine} x1="0" y1="0" x2="0" y2="64" gradientUnits="userSpaceOnUse"><stop stopColor="#fff" stopOpacity=".95"/><stop offset=".5" stopColor="#fff" stopOpacity=".55"/><stop offset="1" stopColor="#fff" stopOpacity=".85"/></linearGradient>
      {/* the page hides the inner loop below its edge (the loop lies between the outer legs, above the outer bottom bend) */}
      <mask id={page} maskUnits="userSpaceOnUse" x="-4" y="-4" width="36" height="72"><rect x="-4" y="-4" width="36" height="72" fill="#fff"/><rect x="8.2" y={EDGE} width="11.6" height="33.2" fill="#000"/></mask>
      <filter id={shade} x="-40%" y="-20%" width="180%" height="150%"><feDropShadow dx=".8" dy="1.2" stdDeviation=".7" floodColor="#000" floodOpacity=".28"/></filter>
    </defs>
    <g mask={compact?undefined:`url(#${page})`} filter={compact?undefined:`url(#${shade})`} strokeLinecap="round" strokeLinejoin="round">
      <path d={WIRE} stroke="#3a434c" strokeWidth="2.9"/>
      <path d={WIRE} stroke="#aab2b9" strokeWidth="2.1"/>
      <path d={WIRE} stroke={`url(#${shine})`} strokeWidth=".6"/>
    </g>
  </svg>
}
