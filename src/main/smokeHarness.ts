import type {App} from 'electron'
import type {AppSettings,CorpusId} from '../shared/types'
import type {CorpusPathRegistry} from './database/detector'
import {inspectSchema} from './database/schemaInspector'
import {runReadonlyQuery} from './database/readonlyExecutor'
import {executeSimpleSearch} from './database/simpleSearch'
import {enrichSearchContexts,loadDocumentReader} from './database/contextReader'
import {browseLibrary} from './database/libraryBrowser'
import {presentResearchResult} from '../shared/resultPresentation'
import {translationDatabasePath} from './database/translationLayer'
import {getLxxHebrewProfile} from './database/lxxCatss'
import {getBdbEntriesForBhsWords,loadBdbEntry,searchBdb} from './database/bdb'
import {askCodexDirect,type DirectResearchServices} from './codex/directResearchAgent'
import {assessOraccQuery,oraccIndexMap} from './codex/oraccQueryPolicy'

interface SmokeHarnessContext {app:App;corpusPaths:CorpusPathRegistry;settings:AppSettings;researchServices():DirectResearchServices}

export async function runSmokeHarness({app,corpusPaths,settings,researchServices}:SmokeHarnessContext):Promise<boolean>{
    if(process.env.ANCIENT_SOURCES_LIBRARY_SMOKE==='1'){
      const inputs=['Q0','Q003','Q0032','Q003230'],checks=inputs.map(query=>({query,...browseLibrary(corpusPaths.get('oracc'),{corpusId:'oracc',query,page:1,pageSize:30})})),exact=checks.at(-1)?.entries.find(entry=>entry.label==='Q003230'),p224653=browseLibrary(corpusPaths.get('oracc'),{corpusId:'oracc',query:'P224653',page:1,pageSize:30}).entries.find(entry=>entry.label==='P224653')
      const latin=['rinap','saao','saa','royal','assyrian'].map(query=>({query,...browseLibrary(corpusPaths.get('oracc'),{corpusId:'oracc',query,page:1,pageSize:30})}))
      const egyptian=browseLibrary(corpusPaths.get('egyptian'),{corpusId:'egyptian',level:'root',page:1,pageSize:50})
      const concise=(items:typeof checks)=>items.map(({query,queryMs,total,entries})=>({query,queryMs,total,resultCount:entries.length,first:entries[0]?.label}))
      const ktu11=browseLibrary(corpusPaths.get('ugaritic'),{corpusId:'ugaritic',query:'1.1',page:1,pageSize:30}).entries.find(entry=>entry.label==='KTU 1.1'),ugariticReader=ktu11?.location?await loadDocumentReader(corpusPaths.get('ugaritic'),{corpusId:'ugaritic',location:ktu11.location}):undefined,oraccReader=p224653?.location?await loadDocumentReader(corpusPaths.get('oracc'),{corpusId:'oracc',location:p224653.location}):undefined,oraccAdjacent=oraccReader?.next??oraccReader?.previous,oraccMoved=oraccAdjacent?await loadDocumentReader(corpusPaths.get('oracc'),{corpusId:'oracc',location:oraccAdjacent}):undefined
      const summary={checks:concise(checks),latin:concise(latin),egyptian:{queryMs:egyptian.queryMs,total:egyptian.total,resultCount:egyptian.entries.length},exactLocation:Boolean(exact?.location),p224653:{textId:p224653?.location?.documentId,project:p224653?.metadata?.project,package:p224653?.metadata?.package,designation:p224653?.metadata?.designation,openable:Boolean(p224653?.location)},navigation:{ugariticCurrent:ugariticReader?.title,ugariticNext:ugariticReader?.next?.tablet,oraccCurrent:oraccReader?.title,oraccAdjacent:oraccMoved?.title,oraccProject:oraccMoved?.metadata?.project,oraccPackage:oraccMoved?.metadata?.subproject}}
      const valid=checks.every(item=>item.queryMs<1_000&&item.entries.length<=20)&&latin.every(item=>item.queryMs<1_000&&item.entries.length>0&&item.entries.length<=30)&&egyptian.queryMs<5_000&&egyptian.entries.length>0&&Boolean(exact?.location)&&p224653?.location?.documentId===83548&&p224653.metadata?.project==='atae'&&p224653.metadata?.package==='ctn3'&&ugariticReader?.title==='KTU 1.1'&&ugariticReader.next?.tablet==='KTU 1.2'&&oraccMoved?.metadata?.project==='atae'&&oraccMoved.metadata?.subproject==='ctn3'
      process.stdout.write(`ANCIENT_SOURCES_LIBRARY_SMOKE=${JSON.stringify(summary)}\n`);app.exit(valid?0:1);return true
    }

    if (process.env.ANCIENT_SOURCES_GREEK_SMOKE === '1') {
      const condition={id:'smoke',field:'general' as const,operator:'equals' as const,value:'ψυχή'}
      const ids:CorpusId[]=['lxx','nt','classical_greek']
      const results=await Promise.all(ids.map(id=>executeSimpleSearch(corpusPaths.get(id),inspectSchema(id,corpusPaths.get(id)),id,[condition],1,10,'general')))
      const strictCondition={...condition,field:'lemma' as const}
      const strict=await Promise.all(ids.map(id=>executeSimpleSearch(corpusPaths.get(id),inspectSchema(id,corpusPaths.get(id)),id,[strictCondition],1,10,'strict')))
      process.stdout.write(`ANCIENT_SOURCES_GREEK_SMOKE=${JSON.stringify({general:results.map(item=>({corpusId:item.corpusId,total:item.total,error:item.error})),strict:strict.map(item=>({corpusId:item.corpusId,total:item.total,error:item.error,errorCode:item.errorCode,fallbackField:item.fallbackField}))})}\n`);app.exit(results.every(item=>item.total>0&&!item.error)&&strict[0].total>0&&strict[1].total>0&&strict[2].errorCode==='unsupported_field'?0:1);return true
    }

    if (process.env.ANCIENT_SOURCES_LOCAL_SEARCH_SMOKE === '1') {
      const search=async(id:CorpusId,field:'surface'|'lemma',value:string,source:'selected'|'all_candidates'='selected')=>executeSimpleSearch(corpusPaths.get(id),inspectSchema(id,corpusPaths.get(id)),id,[{id:'smoke',field,operator:'equals',value}],1,10,'strict',{hittiteMorphologySource:source,hittiteLanguage:'Hit'})
      const [paqadu,sharru,lugal,siusInput,bloodInput,siusSelected,siusAll,bloodSelected,bloodAll,ugariticMlk,dssQum,dssQumAll,paqaduAemw]=await Promise.all([
        search('oracc','lemma','paqādu'),search('oracc','lemma','šarru'),search('oracc','surface','LUGAL'),
        search('hittite','lemma','šiuš'),search('hittite','lemma','ēšḫar'),
        search('hittite','lemma','šiu(n)=','selected'),search('hittite','lemma','šiu(n)=','all_candidates'),
        search('hittite','lemma','ešḫ=ar','selected'),search('hittite','lemma','ešḫ=ar','all_candidates'),
        executeSimpleSearch(corpusPaths.get('ugaritic'),inspectSchema('ugaritic',corpusPaths.get('ugaritic')),'ugaritic',[{id:'smoke',field:'surface',operator:'equals',value:'mlk'}],1,10,'strict'),
        executeSimpleSearch(corpusPaths.get('dss'),inspectSchema('dss',corpusPaths.get('dss')),'dss',[{id:'smoke',field:'lemma',operator:'equals',value:'קום'}],1,10,'strict',{dss:{morphologySource:'preferred',corpusScope:'dss'}}),
        executeSimpleSearch(corpusPaths.get('dss'),inspectSchema('dss',corpusPaths.get('dss')),'dss',[{id:'smoke',field:'lemma',operator:'equals',value:'קום'}],1,10,'strict',{dss:{morphologySource:'all',corpusScope:'dss'}}),
        executeSimpleSearch(corpusPaths.get('oracc'),inspectSchema('oracc',corpusPaths.get('oracc')),'oracc',[{id:'smoke',field:'lemma',operator:'equals',value:'paqādu'}],1,10,'strict',{oracc:{projectIds:[7,8,9,10,11,12],subprojectIds:[],languageCodes:[],periods:[]}})
      ])
      const summary={oracc:{paqadu:paqadu.total,sharru:sharru.total,lugal:lugal.total,paqaduAemw:paqaduAemw.total},hittite:{siusInput:{total:siusInput.total,suggestions:siusInput.suggestions},bloodInput:{total:bloodInput.total,suggestions:bloodInput.suggestions},sius:{selected:siusSelected.total,all:siusAll.total},blood:{selected:bloodSelected.total,all:bloodAll.total}},ugaritic:{mlk:ugariticMlk.total,first:ugariticMlk.result?.rows[0]},dss:{preferred:dssQum.total,all:dssQumAll.total}}
      process.stdout.write(`ANCIENT_SOURCES_LOCAL_SEARCH_SMOKE=${JSON.stringify(summary)}\n`)
      const ok=paqadu.total===595&&sharru.total===34353&&lugal.total===29525&&paqaduAemw.total===47&&siusInput.suggestions?.some(item=>item.value==='šiu(n)=')&&bloodInput.suggestions?.some(item=>item.value==='ešḫ=ar')&&siusSelected.total===52&&siusAll.total===191&&bloodSelected.total===21&&bloodAll.total===246&&ugariticMlk.total>0&&Boolean(ugariticMlk.result?.rows[0]?.gloss)&&dssQum.total===638&&dssQumAll.total===638
      app.exit(ok?0:1);return true
    }

    if (process.env.ANCIENT_SOURCES_REVERSE_SEARCH_SMOKE === '1') {
      const condition={id:'reverse-smoke',field:'meaning' as const,operator:'contains' as const,value:'king'}
      const supported:CorpusId[]=['bhs','dss','ugaritic','oracc','hittite','lxx','nt','egyptian'],unsupported:CorpusId[]=['classical_greek'],results=[]
      for(const id of [...supported,...unsupported]){
        const found=await executeSimpleSearch(corpusPaths.get(id),inspectSchema(id,corpusPaths.get(id)),id,[id==='hittite'?{...condition,value:'gehen'}:condition],1,10,'strict',{oracc:{projectIds:[],subprojectIds:[],languageCodes:[],periods:[]},dss:{morphologySource:'preferred',corpusScope:'dss'},hittiteMorphologySource:'selected',hittiteLanguage:'Hit'})
        results.push({corpusId:id,total:found.total,error:found.error,resultUnit:found.resultUnit,first:found.result?.rows[0]})
      }
      const ugaritic=[]
      for(const value of ['god','house','stand'])ugaritic.push({value,result:await executeSimpleSearch(corpusPaths.get('ugaritic'),inspectSchema('ugaritic',corpusPaths.get('ugaritic')),'ugaritic',[{...condition,value}],1,10,'strict')})
      const semitic=[]
      for(const id of ['sp','targum','syriac'] as CorpusId[]){const found=await executeSimpleSearch(corpusPaths.get(id),inspectSchema(id,corpusPaths.get(id)),id,[{...condition,operator:'equals',value:'father'}],1,10,'strict');semitic.push({corpusId:id,total:found.total,first:found.result?.rows.find(row=>row.lemma==='>B'||row.lemma==='>B/')})}
      const summary={results,ugaritic:ugaritic.map(item=>({value:item.value,total:item.result.total,first:item.result.result?.rows[0]})),semitic}
      process.stdout.write(`ANCIENT_SOURCES_REVERSE_SEARCH_SMOKE=${JSON.stringify(summary)}\n`)
      const ok=results.filter(item=>supported.includes(item.corpusId)).every(item=>item.total>0&&item.resultUnit==='lexical_entries'&&item.first?.result_unit==='lexical_entry')&&results.filter(item=>unsupported.includes(item.corpusId)).every(item=>item.error==='Gloss search unavailable for this corpus.')&&ugaritic.every(item=>item.result.total>0)&&semitic.find(item=>item.corpusId==='sp')?.first?.headword==='אב/'&&semitic.find(item=>item.corpusId==='targum')?.first?.headword==='אב'&&semitic.find(item=>item.corpusId==='syriac')?.first?.headword==='>B'
      app.exit(ok?0:1);return true
    }

    if (process.env.ANCIENT_SOURCES_PRESENTATION_SMOKE === '1') {
      const specs:Array<[CorpusId,'surface'|'normalizedSurface'|'lemma',string,Record<string,unknown>?]>=[
        ['bhs','lemma','היה'],['dss','lemma','קום',{dss:{morphologySource:'preferred',corpusScope:'dss'}}],['ugaritic','surface','mlk'],['oracc','lemma','paqādu',{oracc:{projectIds:[],subprojectIds:[],languageCodes:[],periods:[]}}],['hittite','lemma','šiu(n)=',{hittiteMorphologySource:'selected',hittiteLanguage:'Hit'}],['lxx','lemma','ἱλάσκομαι'],['nt','lemma','λέγω'],['classical_greek','surface','μῆνιν'],['egyptian','lemma','sn']
      ]
      const checks=[]
      for(const [id,field,value,options] of specs){
        const found=await executeSimpleSearch(corpusPaths.get(id),inspectSchema(id,corpusPaths.get(id)),id,[{id:'presentation-smoke',field,operator:'equals',value}],1,10,'strict',options as any)
        if(!found.result)throw new Error(`${id} presentation smoke failed: ${found.error??'no result'}`)
        const view=presentResearchResult(id,found.result),labels=view.columns.slice(0,5).map(column=>column.label),first=view.rows[0]
        checks.push({corpusId:id,total:found.total,previewRows:found.result.rowCount,labels,word:first?.values.word,meaning:first?.values.meaning,lemma:first?.values.lemma,reference:first?.values.reference,technicalIdsInTable:view.columns.filter(column=>/_id$|^id$/.test(column.key)).map(column=>column.key)})
      }
      const ok=checks.every(item=>item.total>0&&item.previewRows>0&&item.previewRows<=10&&item.labels.join('|')==='Word|Meaning|Lemma|Morphology|Reference'&&!item.technicalIdsInTable.length)
      process.stdout.write(`ANCIENT_SOURCES_PRESENTATION_SMOKE=${JSON.stringify(checks)}\n`);app.exit(ok?0:1);return true
    }

    if (process.env.ANCIENT_SOURCES_CONTEXT_READER_SMOKE === '1') {
      const specs:Array<[CorpusId,'surface'|'lemma',string,Record<string,unknown>?]>=[
        ['bhs','lemma','קום'],['dss','lemma','קום',{dss:{morphologySource:'preferred',corpusScope:'dss'}}],['ugaritic','surface','mlk'],['oracc','lemma','paqādu',{oracc:{projectIds:[],subprojectIds:[],languageCodes:[],periods:[]}}],['hittite','lemma','šiu(n)=',{hittiteMorphologySource:'selected',hittiteLanguage:'Hit'}],['lxx','lemma','ψυχή'],['nt','lemma','ψυχή'],['classical_greek','surface','μῆνιν'],['egyptian','lemma','sn']
      ]
      const checks=[]
      for(const [id,field,value,options] of specs){
        const searchStarted=Date.now(),found=await executeSimpleSearch(corpusPaths.get(id),inspectSchema(id,corpusPaths.get(id)),id,[{id:'context-reader-smoke',field,operator:'equals',value}],1,5,'strict',options as any),candidateMs=Date.now()-searchStarted
        if(!found.result)throw new Error(`${id} context smoke failed: ${found.error??'no result'}`)
        const contextStarted=Date.now(),enriched=await enrichSearchContexts(corpusPaths.get(id),id,found.result),contextMs=Date.now()-contextStarted,context=enriched.rows[0]?.context as import('../shared/types').CorpusContext|undefined
        if(!context)throw new Error(`${id} returned no context`)
        const readerStarted=Date.now(),reader=await loadDocumentReader(corpusPaths.get(id),{corpusId:id,location:context.location},translationDatabasePath(settings.researchRoot)),readerMs=Date.now()-readerStarted,targetUnit=reader.units.find(unit=>String(unit.id)===String(context.contextUnitId)),targetToken=targetUnit?.tokens.find(token=>String(token.id)===String(context.targetTokenId))
        checks.push({corpusId:id,total:found.total,candidateMs,contextMs,readerMs,contextType:context.type,reference:context.reference,primaryLabel:context.primaryLabel,secondaryLabel:context.secondaryLabel,primaryLength:context.primaryText.length,secondaryLength:context.secondaryText?.length??0,readerPrimaryLength:targetUnit?.primaryText.length??0,readerPrimaryHasCantillation:id==='bhs'?/[\u0591-\u05af]/u.test(targetUnit?.primaryText??''):undefined,readerPrimaryPreview:id==='bhs'?targetUnit?.primaryText.slice(0,100):undefined,unitCount:reader.units.length,targetUnit:Boolean(targetUnit),targetToken:Boolean(targetToken),targetLemma:Boolean(targetToken?.lemma),targetMeaning:Boolean(targetToken?.meaning),targetMorphology:Boolean(targetToken?.morphology),targetScriptForm:Boolean(targetToken?.scriptForm),readerScriptLines:reader.units.filter(unit=>unit.secondaryText&&/[\u{10380}-\u{1039F}]/u.test(unit.secondaryText)).length,translationQueryCount:reader.translationQueryCount??0,parallelTranslationUnits:reader.units.filter(unit=>unit.parallelTranslations?.KRV||unit.parallelTranslations?.WEB).length})
      }
      const ok=checks.length===9&&checks.every(item=>item.total>0&&item.primaryLength>0&&item.readerPrimaryLength>0&&item.targetUnit&&item.targetToken&&item.contextMs<10_000&&item.readerMs<10_000)&&checks.filter(item=>item.corpusId==='ugaritic'||item.corpusId==='dss'||item.corpusId==='hittite').every(item=>item.targetLemma&&item.targetMeaning&&item.targetMorphology)&&checks.filter(item=>item.corpusId==='bhs'||item.corpusId==='nt').every(item=>item.translationQueryCount===1&&item.parallelTranslationUnits>0)&&Boolean(checks.find(item=>item.corpusId==='bhs')?.readerPrimaryHasCantillation)&&Boolean(checks.find(item=>item.corpusId==='ugaritic')?.targetScriptForm)&&Number(checks.find(item=>item.corpusId==='ugaritic')?.readerScriptLines)>0&&Number(checks.find(item=>item.corpusId==='oracc')?.secondaryLength)>0
      process.stdout.write(`ANCIENT_SOURCES_CONTEXT_READER_SMOKE=${JSON.stringify(checks)}\n`);app.exit(ok?0:1);return true
    }

    if (process.env.ANCIENT_SOURCES_EGYPTIAN_SMOKE === '1') {
      const search=(field:'general'|'surface'|'normalizedSurface'|'lemma',value:string,mode:'general'|'strict'='strict')=>executeSimpleSearch(corpusPaths.get('egyptian'),inspectSchema('egyptian',corpusPaths.get('egyptian')),'egyptian',[{id:'smoke',field,operator:'equals',value}],1,10,mode)
      const started=Date.now(),[snSurface,prSurface,snNormalized,prNormalized,snLemma,prLemma,snGeneral,prGeneral]=await Promise.all([search('surface','sn'),search('surface','pr'),search('normalizedSurface','sn'),search('normalizedSurface','pr'),search('lemma','sn'),search('lemma','pr'),search('general','sn','general'),search('general','pr','general')]),durationMs=Date.now()-started
      const summary={durationMs,surface:{sn:snSurface.total,pr:prSurface.total},normalized:{sn:snNormalized.total,pr:prNormalized.total},lemma:{sn:snLemma.total,pr:prLemma.total},general:{sn:snGeneral.total,pr:prGeneral.total}}
      process.stdout.write(`ANCIENT_SOURCES_EGYPTIAN_SMOKE=${JSON.stringify(summary)}\n`)
      const ok=snSurface.total===1514&&prSurface.total===1901&&snNormalized.total===1514&&prNormalized.total===1901&&snLemma.total===1024&&prLemma.total===1047&&snGeneral.total===1833&&prGeneral.total===2105
      app.exit(ok?0:1);return true
    }

    if (process.env.ANCIENT_SOURCES_ORACC_RESEARCH_SMOKE === '1') {
      const schema=inspectSchema('oracc',corpusPaths.get('oracc')),sql='SELECT COUNT(DISTINCT word_id) AS token_count FROM word_analyses WHERE cf = ?',lemmas=['anāku','paqādu','šarru']
      const results=[]
      for(const lemma of lemmas){const assessment=assessOraccQuery(sql,[lemma],schema),result=await runReadonlyQuery(corpusPaths.get('oracc'),{corpusId:'oracc',sql,params:[lemma],maxRows:1,timeoutMs:assessment.timeoutMs}),plan=await runReadonlyQuery(corpusPaths.get('oracc'),{corpusId:'oracc',sql:`EXPLAIN QUERY PLAN ${sql}`,params:[lemma],maxRows:20,timeoutMs:assessment.timeoutMs});results.push({lemma,count:result.rows[0]?.token_count,durationMs:result.durationMs,level:assessment.level,timeoutMs:assessment.timeoutMs,queryPlan:plan.rows})}
      const summary={indexMap:oraccIndexMap(schema),results};process.stdout.write(`ANCIENT_SOURCES_ORACC_RESEARCH_SMOKE=${JSON.stringify(summary)}\n`)
      app.exit(results.every(item=>Number(item.count)>0&&item.level==='exact'&&item.queryPlan.some((row:any)=>String(row.detail).includes('idx_analyses_cf')))?0:1);return true
    }

    if (process.env.ANCIENT_SOURCES_PACKAGED_DB_SMOKE === '1') {
      try {
        const bhs = await runReadonlyQuery(corpusPaths.get('bhs'), { corpusId: 'bhs', sql: 'SELECT COUNT(*) AS morpheme_row_count FROM words WHERE book = ? AND chapter = ? AND verse = ?', params: ['Ruth', 1, 1], maxRows: 1 })
        const dssSchema = inspectSchema('dss', corpusPaths.get('dss'))
        const dssRelation = [...dssSchema.tables, ...dssSchema.views].find(relation => relation.name === 'words') ?? dssSchema.tables[0] ?? dssSchema.views[0]
        if (!dssRelation) throw new Error('DSS has no queryable relation')
        const quotedRelation = `"${dssRelation.name.replaceAll('"', '""')}"`
        const dss = await runReadonlyQuery(corpusPaths.get('dss'), { corpusId: 'dss', sql: `SELECT COUNT(*) AS count FROM ${quotedRelation}`, maxRows: 1 })
        const lxxPath=corpusPaths.get('lxx'),bhsPath=corpusPaths.get('bhs'),lxxSchema=inspectSchema('lxx',lxxPath)
        const lxxSearch=await executeSimpleSearch(lxxPath,lxxSchema,'lxx',[{id:'packaged-lxx',field:'lemma',operator:'equals',value:'ἀρχή'}],1,5,'strict')
        const correspondence=await executeSimpleSearch(lxxPath,lxxSchema,'lxx',[{id:'packaged-catss',field:'lemma',operator:'equals',value:'ברא'}],1,5,'strict',{bhsDatabasePath:bhsPath})
        const profile=await getLxxHebrewProfile(lxxPath,bhsPath,'ברא')
        const gen=browseLibrary(bhsPath,{corpusId:'bhs',query:'Gen 1:2'}).entries[0],pro=browseLibrary(bhsPath,{corpusId:'bhs',query:'Pro 19:10'}).entries[0],lam=browseLibrary(bhsPath,{corpusId:'bhs',query:'Lamentations'}).entries[0]
        const reader=gen?.location?await loadDocumentReader(bhsPath,{corpusId:'bhs',location:gen.location},translationDatabasePath(settings.researchRoot),{lxx:lxxPath}):undefined
        const bdbPath=corpusPaths.get('bdb'),bdbSearch=searchBdb(bdbPath,{id:'packaged-bdb',field:'surface',operator:'equals',value:'שׁלשׁ'},1,5),bdbEntryId=Number(bdbSearch.result?.rows[0]?.entry_id),bdbEntry=bdbEntryId?loadBdbEntry(bdbPath,bdbEntryId):undefined
        const bdbMappings=getBdbEntriesForBhsWords(bdbPath,[15589,4592,298946,33]),mappingHeads=Object.fromEntries([...bdbMappings].map(([wordId,item])=>[wordId,item.entries.map(entry=>entry.headword)]))
        const summary={bhs:bhs.rows[0],dssRelation:dssRelation.name,dss:dss.rows[0],lxx:{total:lxxSearch.total,meaning:lxxSearch.result?.rows[0]?.meaning},catss:{total:correspondence.total,interpretation:correspondence.searchInterpretation,profileDenominator:profile.confidentlyMappedOccurrences},bdb:{total:bdbSearch.total,entryId:bdbEntryId,htmlLength:bdbEntry?.units[0]?.safeHtml?.length??0,mappingHeads},library:{gen:gen?.location,pro:pro?.location,lamLabel:lam?.label},reader:{target:reader?.location.contextUnitId,lxxTokens:reader?.units.find(unit=>String(unit.id)===String(gen?.location?.contextUnitId))?.catssLxxTokens?.length??0}}
        const mappingsOk=JSON.stringify(mappingHeads['15589'])===JSON.stringify(['יְהוּדָה'])&&JSON.stringify(mappingHeads['4592'])===JSON.stringify(['גּוֺי'])&&JSON.stringify(mappingHeads['298946'])===JSON.stringify(['שׁלשׁ'])&&JSON.stringify(mappingHeads['33'])===JSON.stringify(['אָמַר'])
        const ok=lxxSearch.total>0&&correspondence.total>0&&profile.confidentlyMappedOccurrences>0&&bdbSearch.total>0&&Boolean(summary.bdb.htmlLength)&&mappingsOk&&gen?.location?.contextUnitId==='Genesis:1:2'&&pro?.location?.contextUnitId==='Proverbia:19:10'&&lam?.label==='Lamentations'&&Boolean(summary.reader.lxxTokens)
        process.stdout.write(`ANCIENT_SOURCES_PACKAGED_DB_SMOKE=${JSON.stringify(summary)}\n`)
        app.exit(ok?0:1); return true
      } catch (error) {
        process.stderr.write(`ANCIENT_SOURCES_PACKAGED_DB_SMOKE_ERROR=${error instanceof Error ? error.stack ?? error.message : String(error)}\n`)
        app.exit(1); return true
      }
    }

    const codexRegressionPrompt=process.env.ANCIENT_SOURCES_CODEX_ORACC_REGRESSION_PROMPT??process.env.ANCIENT_SOURCES_CODEX_REGRESSION_PROMPT
    if (codexRegressionPrompt) {
      try {
        const now = new Date().toISOString()
        const selectedCorpora: CorpusId[] = process.env.ANCIENT_SOURCES_CODEX_ORACC_REGRESSION_PROMPT?['egyptian','bhs','ugaritic','oracc']:['bhs','dss']
        const response = await askCodexDirect({
          prompt: codexRegressionPrompt,
          selectedCorpora,
          uiLanguage:'ko',session: { id: 'packaged-regression', title: 'Packaged research regression', createdAt: now, updatedAt: now, researchRoot: settings.researchRoot, selectedCorpora, backend: 'codex', messages: [] }
        }, researchServices())
        const regressionOutput = `ANCIENT_SOURCES_CODEX_REGRESSION=${JSON.stringify({
          contentStart: response.content.slice(0, 4000),
          reportsIncomplete: /조사 상태:\s*불완전|\bINCOMPLETE\b/i.test(response.content),
          threadId: response.threadId,
          sourceVerificationRecommended: response.sourceVerificationRecommended,
          evidence: response.evidence.map(item => ({ queryId: item.queryId, corpusId: item.corpusId, sql: item.sql, parameterCount: item.params.length, rowCount: item.rowCount, truncated: item.truncated, error: item.error, firstRow: item.rows[0] }))
        })}\n`
        await new Promise<void>(resolve => process.stdout.write(regressionOutput, () => resolve()))
        app.exit(0); return true
      } catch (error) {
        process.stderr.write(`ANCIENT_SOURCES_CODEX_REGRESSION_ERROR=${error instanceof Error ? error.stack ?? error.message : String(error)}\n`)
        app.exit(1); return true
      }
    }

  return false
}
