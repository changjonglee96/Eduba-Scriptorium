import { ABOUT_TEXT, CORPUS_COVERAGE, CORPUS_SOURCES, SOURCE_CREDITS, SOURCE_CREDITS_NOTE } from '../../../shared/about'
import appIcon from '../assets/about-icon.png'

export function AboutDialog({ open=true, version, onClose }: { open?:boolean; version: string; onClose(): void }) {
  return open?<><div className="modal-backdrop" role="presentation" onMouseDown={onClose}>
    <section className="modal about" role="dialog" aria-modal="true" aria-labelledby="about-title" onMouseDown={event => event.stopPropagation()}>
      <img className="about-app-icon" src={appIcon} alt="Eduba Scriptorium icon" width="96" height="96" />
      <h2 id="about-title">{ABOUT_TEXT.title}</h2>
      <p className="about-subtitle"><em>{ABOUT_TEXT.subtitle}</em></p>
      <div className="about-information">{ABOUT_TEXT.lines.map((line, index) => <p key={index}>{line}</p>)}</div>
      <section className="version-information"><h3>Version Information</h3><p className="muted">Version {version}</p></section>
      <section className="corpus-sources" aria-labelledby="corpus-sources-title"><h3 id="corpus-sources-title">Corpus Sources</h3>{CORPUS_SOURCES.map(item=><div className="source-row" key={item.corpus}><strong>{item.corpus}</strong><span>{item.sources.map((source,index)=><span key={source.url}>{index>0&&<span className="source-separator">{'separator' in item?item.separator:' · '}</span>}<a href={source.url} onClick={event=>{event.preventDefault();void window.ancientSources.openExternal(source.url)}}>{source.name}</a></span>)}</span></div>)}</section>
      <section className="source-credits" aria-labelledby="source-credits-title"><h3 id="source-credits-title">Credits &amp; Licenses</h3>{SOURCE_CREDITS.map(item=><div className="source-row source-credit" key={item.corpus}><strong>{item.corpus}</strong><span>{item.credit} <span className="source-license">{item.licenseUrl?<a href={item.licenseUrl} onClick={event=>{event.preventDefault();void window.ancientSources.openExternal(item.licenseUrl!)}}>{item.license}</a>:item.license}</span>{item.note&&<span className="muted">{item.note}</span>}</span></div>)}<p className="muted">{SOURCE_CREDITS_NOTE}</p></section>
      <section className="corpus-coverage" aria-labelledby="corpus-coverage-title">
        <h3 id="corpus-coverage-title">Corpus Coverage</h3>
        <div className="coverage-table">{CORPUS_COVERAGE.map(item=><div className="coverage-row" key={item.name}><strong>{item.name}</strong><span>{item.coverage}</span></div>)}</div>
        <p className="muted">Counts represent documents with available textual content in each corpus.</p>
      </section>
      <footer><button onClick={onClose}>Close</button></footer>
    </section>
  </div></>:null
}
