import {useEffect,useState} from 'react'
export const LOADING_DELAY_MS=180
export function DelayedLoadingStatus({active, label}: {active: boolean; label: string}) {
  const [visible, setVisible] = useState(false)
  useEffect(() => {
    if (!active) { setVisible(false); return }
    const timer = window.setTimeout(() => setVisible(true), LOADING_DELAY_MS)
    return () => window.clearTimeout(timer)
  }, [active])
  return active&&visible?<>
    <div className="async-loading-status" role="status" aria-live="polite">
      <span>{label}</span>
    </div>
  </>:null
}
