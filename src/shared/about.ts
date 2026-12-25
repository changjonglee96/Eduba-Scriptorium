export const APP_DISPLAY_NAME = 'Eduba Scriptorium'

export const ABOUT_TEXT = {
  title: `About ${APP_DISPLAY_NAME}`,
  subtitle:'Biblical & Ancient Near Eastern Research tool',
  lines: [
    'Changjong Lee',
    'PhD student in UT Austin, MELC.',
    'EDUBA is designed for assisting HEB/ANE studies',
    'Email: changjong.lee@utexas.edu',
  ]
}

export const CORPUS_COVERAGE = [
  { name: 'BHS', coverage: '39 books' },
  { name:'Aleppo Codex',coverage:'26 books (including partially preserved books)' },
  { name: 'BDB', coverage: 'Enhanced Brown-Driver-Briggs Hebrew and English Lexicon' },
  { name: 'DSS', coverage: '1,000 documents' },
  { name:'SP',coverage:'5 books' },
  { name:'Targum',coverage:'29 books' },
  { name:'Syriac',coverage:'29 books' },
  {name:'Cairo Geniza',coverage:'2,086 documents'},
  {name:'Inscriptions of Israel',coverage:'2,212 documents'},
  { name:'Mishnah',coverage:'6 Sedarim' },
  { name: 'Ugaritic', coverage: '279 tablets' },
  { name: 'Akkadian/Sumerian', coverage: '164,302 documents' },
  { name: 'Hittite', coverage: '24,654 documents' },
  { name: 'LXX', coverage: '57 books (including edition variants)' },
  { name: 'New Testament', coverage: '27 books' },
  { name: 'Classical Greek', coverage: '1,816 works' },
  { name: 'LSJ', coverage: 'Liddell-Scott-Jones Greek Lexicon' },
  { name: 'Egyptian', coverage: '13,950 documents' }
] as const

export const CORPUS_SOURCES = [
  { corpus:'BHS',sources:[{name:'BHSA',url:'https://github.com/ETCBC/bhsa'}] },
  { corpus:'Aleppo Codex',sources:[{name:'MAM',url:'https://github.com/bdenckla/MAM-basics/blob/main/MAM-parsed'}] },
  { corpus:'DSS',sources:[{name:'CACCHT',url:'https://github.com/etcbc/dss'},{name:'QDR',url:'https://qumran.dev/'}] },
  { corpus:'DSS translation',sources:[{name:'Opendeadsea',url:'https://github.com/apocalypse-press/opendeadsea-mss'}] },
  { corpus:'SP',sources:[{name:'CACCHT',url:'https://github.com/DT-UCPH/sp'}] },
  { corpus:'Targum',sources:[{name:'CACCHT',url:'https://github.com/ETCBC/targum'},{name:'Sefaria',url:'https://github.com/Sefaria/Sefaria-Export'}] },
  { corpus:'Syriac / Peshitta',sources:[{name:'CACCHT',url:'https://github.com/etcbc/syriac'}] },
  {corpus:'Cairo Geniza',sources:[{name:'PGP',url:'https://github.com/princetongenizalab/pgp-text'}]},
  {corpus:'Inscriptions of Israel',sources:[{name:'IIP',url:'https://github.com/Brown-University-Library/iip-texts'},{name:'ETCBC',url:'https://github.com/etcbc/extrabiblical'}]},
  { corpus:'Mishnah',sources:[{name:'Chaver Mishnah source',url:'https://chaver.com/Mishnah-New/'},{name:'Sefaria',url:'https://github.com/Sefaria/Sefaria-Export'}] },
  { corpus:'Ugaritic',sources:[{name:'CACCHT-CUC',url:'https://github.com/dt-ucph/cuc'}] },
  { corpus:'Akkadian/Sumerian',sources:[{name:'ORACC',url:'https://oracc.museum.upenn.edu/json/'},{name:'CDLI',url:'https://github.com/cdli-gh/data'}] },
  { corpus:'Egyptian',sources:[{name:'UD Egyptian-PC',url:'https://github.com/UniversalDependencies/UD_Egyptian-PC'},{name:'AED-TEI',url:'https://github.com/simondschweitzer/aed-tei'},{name:'AES',url:'https://github.com/simondschweitzer/aes'}] },
  { corpus:'Hittite',sources:[{name:'TLHdig',url:'https://zenodo.org/records/15459134'},{name:'HitTB',url:'https://github.com/UniversalDependencies/UD_Hittite-HitTB'},{name:'Glossed Hittite Texts',url:'https://zenodo.org/records/14266302'}] },
  { corpus:'LXX',separator:' / ',sources:[{name:'CenterBLC',url:'https://github.com/CenterBLC/LXX'},{name:'CATSS 1',url:'https://github.com/codykingham/CATSS_parsers'},{name:'CATSS 2',url:'https://github.com/curran-gehring/catss'}] },
  { corpus:'BDB',separator:' / ',sources:[{name:'BDB 1',url:'https://github.com/BibleAquifer/BDBHebrewLexicon'},{name:'BDB 2',url:'https://github.com/openscriptures/HebrewLexicon'}] },
  { corpus:'New Testament',sources:[{name:'macula-greek',url:'https://github.com/Clear-Bible/macula-greek'}] },
  { corpus:'KRV',sources:[{name:'KRV',url:'https://github.com/JeongWhanLee/KoreanRevisedVersion-obsidian'}] },
  { corpus:'WEB',sources:[{name:'WEB',url:'https://ebible.org/details.php?id=engwebp'}] },
  { corpus:'Classical Greek',sources:[{name:'First1KGreek',url:'https://github.com/OpenGreekAndLatin/First1KGreek'},{name:'PerseusDL',url:'https://github.com/PerseusDL/canonical-greekLit'}] },
  { corpus:'LSJ / TBESG',sources:[{name:'STEPBible',url:'https://github.com/STEPBible/STEPBible-Data'}] },
  { corpus:'Hebrew NT',sources:[{name:'Delitzsch',url:'https://github.com/HebrewNewTestament/HebDelitzsch'}] }
] as const

const CC={
  by:'https://creativecommons.org/licenses/by/4.0/',
  bync:'https://creativecommons.org/licenses/by-nc/4.0/',
  bysa:'https://creativecommons.org/licenses/by-sa/4.0/',
  zero:'https://creativecommons.org/publicdomain/zero/1.0/'
}

/** Credits and licences of the original sources (checked against each repository / publisher, 2026-10). `licenseUrl` links the main licence. */
export const SOURCE_CREDITS:ReadonlyArray<{corpus:string;credit:string;license:string;licenseUrl?:string;note?:string}> = [
  {corpus:'BHS',credit:'Biblia Hebraica Stuttgartensia (Amstelodamensis), Eep Talstra Centre for Bible and Computer (ETCBC), Vrije Universiteit Amsterdam; cite doi:10.17026/dans-z6y-skyh. BHS text © Deutsche Bibelgesellschaft.',license:'CC BY-NC 4.0',licenseUrl:CC.bync,note:'Commercial use needs the consent of the German Bible Society.'},
  {corpus:'Aleppo Codex',credit:'Miqra according to the Masorah (MAM), Hebrew Wikisource, ed. Seth (Avi) Kadish; parsed edition by Ben Denckla (MAM-basics). Text of the Aleppo Codex.',license:'CC BY-SA 4.0',licenseUrl:CC.bysa},
  {corpus:'BDB',credit:'Brown–Driver–Briggs Hebrew and English Lexicon: Aquifer edition derived from James Cuénod’s digitization (jcuenod/BDB), the Open Scriptures Hebrew Lexicon (credit: Open Scriptures Hebrew Bible Project) and unfoldingWord/SIL.',license:'CC0 (Aquifer) · CC BY 4.0 (Open Scriptures)',licenseUrl:CC.zero},
  {corpus:'DSS',credit:'CACCHT Dead Sea Scrolls dataset (ETCBC/dss): Jarod Jacobs, Martijn Naaijer, Dirk Roorda; data files provided by Martin G. Abegg Jr. Corpus and lexical materials of Qumran Digital Research (QDR).',license:'CC BY-NC 4.0',licenseUrl:CC.bync,note:'QDR platform code is MIT.'},
  {corpus:'DSS translation',credit:'Open Dead Sea English machine-draft line translations (Apocalypse Press; Jesus People SF), based on the CACCHT/ETCBC transcriptions. The Korean version is an AI-assisted draft made for Eduba from that English draft. Substantial portions of the English and Korean translations have subsequently been revised and refined with AI; review remains incomplete.',license:'CC BY-NC 4.0',licenseUrl:CC.bync},
  {corpus:'SP',credit:'Text-Fabric Dataset of the Samaritan Pentateuch: Christian Canu Højgaard, Martijn Naaijer, Stefan Schorch (2023), doi:10.5281/zenodo.7734632. Text from the Samaritanus project, Halle–Wittenberg (S. Schorch, ed., The Samaritan Pentateuch: A Critical Editio Maior, De Gruyter, 2018–).',license:'CC BY-NC 4.0',licenseUrl:CC.bync},
  {corpus:'Targum',credit:'Neofiti, Pseudo-Jonathan, and Fragment Targums: ETCBC/targum Text-Fabric dataset (doi:10.5281/zenodo.21925395). Onkelos, Jonathan, Writings: Sefaria.',license:'CC BY-NC 4.0 (ETCBC) · Public Domain (Sefaria)',licenseUrl:CC.bync,note:'The Sefaria Targum Text-Fabric conversion and word details were prepared by Eduba using AI.'},
  {corpus:'Syriac / Peshitta',credit:'CACCHT Syriac dataset (ETCBC/syriac), doi:10.5281/zenodo.16966129. Peshitta text from Vetus Testamentum Syriace (Peshitta Institute, Leiden/Amsterdam; Brill), included in the dataset with the editors’ permission; other texts as listed by the dataset.',license:'CC BY-NC 4.0',licenseUrl:CC.bync},
  {corpus:'Cairo Geniza',credit:'Princeton Geniza Project, Center for Digital Humanities at Princeton University (transcriptions, descriptions and metadata). Cite the shelfmark; transcriptions taken from print editions should also acknowledge the original publication.',license:'CC BY 2.0 (site) · CC BY-NC 4.0 (metadata dataset)',licenseUrl:'https://creativecommons.org/licenses/by/2.0/'},
  {corpus:'Inscriptions of Israel',credit:'Inscriptions of Israel/Palestine (IIP), ed. Michael L. Satlow, Brown University, 2002–, doi:10.26300/PZ1D-ST89; ETCBC extrabiblical dataset of non-masoretic texts (Martijn Naaijer, Dirk Roorda; texts prepared by the ETCBC).',license:'CC BY-NC 4.0',licenseUrl:CC.bync,note:'Supplemental Korean and English translations are AI-assisted drafts requiring scholarly review. Pirqe Avot incorporates full-unit translations by Dr. Joshua Kulp (Mishnah Yomit, via Sefaria; CC BY 4.0). Shirata was checked against Rabbi Shraga Silverstein’s Mechilta translation (via Sefaria; CC BY); external section references are comparison candidates, not exact line alignments. Original IIP translation provenance and ETCBC source citations are retained in the external translation database.'},
  {corpus:'Mishnah',credit:'English: Mishnah Yomit by Dr. Joshua Kulp (Conservative Yeshiva), via Sefaria. Hebrew text and alignments: Sefaria (Torat Emet) and Chaver Mishnah. The Korean version is an AI-assisted, unreviewed draft made for Eduba from Kulp’s translation.',license:'CC BY (Kulp)',licenseUrl:CC.by},
  {corpus:'Ugaritic',credit:'Copenhagen Ugaritic Corpus (CUC), CACCHT: Christian Canu Højgaard, Martijn Naaijer and others, with Tania Notarius, Alex Sosnovshchenko and Kseniia Yerofeieva; text of KTU (Die keilalphabetischen Texte aus Ugarit); doi:10.5281/zenodo.10695308.',license:'CC BY-NC 4.0',licenseUrl:CC.bync,note:'Korean and English translations were prepared by Eduba using AI.'},
  {corpus:'Akkadian/Sumerian',credit:'ORACC, the Open Richly Annotated Cuneiform Corpus (oracc.org): each text belongs to its ORACC project (e.g. RINAP, RIAo, RIBo, SAAo, ePSD2) and should be credited to that project and its editors. CDLI, the Cuneiform Digital Library Initiative (cdli.earth): catalogue and ATF text data.',license:'ORACC: CC BY-SA (per project) · CDLI: free scholarly reuse with credit',licenseUrl:CC.bysa},
  {corpus:'Egyptian',credit:'Thesaurus Linguae Aegyptiae / Altägyptisches Wörterbuch data of the Berlin-Brandenburg Academy of Sciences, structured by Simon D. Schweitzer (AED-TEI, AES); UD Egyptian-PC Pyramid Texts treebank (Roberto A. Díaz Hernández, Bruno Guillaume, Daniel Zeman).',license:'CC BY-SA 4.0',licenseUrl:CC.bysa},
  {corpus:'Hittite',credit:'TLHdig, Thesaurus Linguarum Hethaeorum digitalis (Gerfrid Müller, Doris Prechel, Elisabeth Rieken, Daniel Schwemer), doi:10.5281/zenodo.15459134; Glossed Hittite Texts with German Translation for Machine Learning (Emma Yavasan; supervisor Shai Gordin), doi:10.5281/zenodo.14266302; UD Hittite-HitTB (Erik Andersen, Ben Rozonoyer).',license:'CC BY 4.0 (TLHdig, Glossed Hittite Texts) · CC BY-SA 4.0 (HitTB)',licenseUrl:CC.by},
  {corpus:'LXX',credit:'Rahlfs’ Septuaginta (1935) as prepared by the CenterBLC (RLXX1935 by Eliran Wong, from CATSS); CATSS morphology and parallel alignments © Center for Computer Analysis of Texts (CCAT), University of Pennsylvania; parsers by Cody Kingham and database pipeline by Curran Gehring.',license:'CCAT/CATSS User Agreement (Declaration)',licenseUrl:'https://ccat.sas.upenn.edu/gopher/text/religion/biblical/lxxmorph/0-user-declaration.txt',note:'Users agree to the CCAT User Declaration: no commercial use without the owners’ written consent, and anyone who receives a copy must also sign and register the declaration with CCAT (University of Pennsylvania). The converters are MIT / CC BY-NC 4.0.'},
  {corpus:'New Testament',credit:'MACULA Greek Linguistic Datasets © 2022–2024 Biblica, Inc. and Clear Bible, including the Nestle 1904 text and SBLGNT tagging; third-party notices are in the repository.',license:'CC BY 4.0',licenseUrl:CC.by},
  {corpus:'Hebrew NT',credit:'Revised Franz Delitzsch Hebrew New Testament with Niqqud (CrossWire SWORD module HebDelitzsch, 2015-12-18), based on Delitzsch’s translation (1885) and the 2003 Streams in the Negev version.',license:'Terms not stated by the module'},
  {corpus:'KRV',credit:'Korean Revised Version (개역한글판, 1961), whose copyright expired in 2012. Markdown edition: JeongWhanLee/KoreanRevisedVersion-obsidian.',license:'Public domain · repository: Unlicense'},
  {corpus:'WEB',credit:'World English Bible, Protestant edition (WEBP, 2020 stable text), Michael Paul Johnson and eBible.org, from https://ebible.org/details.php?id=engwebp. Used unmodified; “World English Bible” is a trademark of eBible.org. Replaces the NIV used before 1.0.2.',license:'Public domain (not copyrighted)',licenseUrl:'https://ebible.org/web/'},
  {corpus:'Classical Greek',credit:'Perseus Digital Library canonical-greekLit (Gregory Crane, editor-in-chief) and Open Greek and Latin First1KGreek; the editors of each edition are named in its TEI header.',license:'CC BY-SA 4.0',licenseUrl:CC.bysa},
  {corpus:'LSJ / TBESG',credit:'STEP Bible (www.STEPBible.org), based on work at Tyndale House, Cambridge: TBESG and LSJ lexicon data.',license:'CC BY 4.0',licenseUrl:CC.by}
]

export const SOURCE_CREDITS_NOTE = 'Licenses are those stated by each source when the data was obtained. Parallel-passage links, Korean draft translations and annotations are Eduba’s own work; the source texts remain under the licenses above.'
