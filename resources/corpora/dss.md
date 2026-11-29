# DSS

- Keep DSS TF (`corpora.id = 1` in the current schema), ExtraBiblical TF, QDR, and text-critical layers distinct. A request for “DSS” means DSS TF occurrences by default. Do not include ExtraBiblical TF unless the user explicitly requests it.
- Filter lexical-frequency queries through corpus/document occurrence provenance (`document_occurrences.corpus_id`, or equivalently `dss_word_context.corpus = 'DSS TF'`) and the requested language. For “DSS Hebrew,” require `language = 'Hebrew'`.
- Use Abegg (`annotation_sources.layer_name = 'Abegg'`, primary manual lexical layer) for primary lemma frequency. Frequency is `COUNT(DISTINCT word_id)`, not morphology analysis rows.
- Use ETCBC-derived only for secondary agreement and conflict checks. When Abegg and ETCBC-derived agree, count the underlying word once. When they disagree, report an annotation conflict rather than counting both lemmas.
- ExtraBiblical annotations belong to an independent corpus occurrence and must never inflate DSS TF frequency.
- Preserve biblical/nonbiblical occurrence type, document identity, language, sign/restoration status, and representative line/reference provenance.
- Exact normalized lemma matches are the primary frequency. Orthographic or lemmatization alternatives are a separate, explicitly labeled candidate search and must not be merged automatically.
