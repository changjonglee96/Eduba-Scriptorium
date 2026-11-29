import type {ReactNode} from 'react'

/** Navigation never wraps; intrinsic side widths prevent control overlap. */
export function BdbToolbar({children}:{children:ReactNode}){
  return <header className="reader-toolbar bdb-single-row-toolbar">{children}</header>
}
