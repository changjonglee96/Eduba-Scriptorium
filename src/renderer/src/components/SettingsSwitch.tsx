/** Choice labels remain outside the animated sliding switch. */
export function SettingsSwitch({id,label,checked,onChange,onLabel,offLabel}:{id?:string;label:string;checked:boolean;onChange(value:boolean):void;onLabel:string;offLabel:string}){
  return <div className="settings-slider" data-checked={checked}>
    <span className={!checked?'selected':''}>{offLabel}</span>
    <button id={id} type="button" role="switch" aria-label={label} aria-checked={checked} className="settings-switch" onClick={()=>onChange(!checked)} onKeyDown={event=>{
      if(event.key==='ArrowLeft'||event.key==='ArrowRight'){event.preventDefault();onChange(event.key==='ArrowRight')}
    }}><span className="settings-switch-track" aria-hidden="true"><span className="settings-switch-thumb"/></span></button>
    <span className={checked?'selected':''}>{onLabel}</span>
  </div>
}
