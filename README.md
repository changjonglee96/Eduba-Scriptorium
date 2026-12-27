# Eduba Scriptorium

![Original Eduba Scriptorium artwork from the macOS 1.0.2 launch](docs/screenshots/launch-artwork.png)

macOS research software for searching Hebrew Bible and Ancient Near Eastern corpora.

Installers are available under [Releases](https://github.com/changjonglee96/Eduba-Scriptorium/releases).

Database can be downloaded from [Google Drive](https://drive.google.com/drive/folders/1rVnVgqVUg9NZuGSxQNyvzxTa-qUrANBZ)

> [!IMPORTANT]
> **Upgrading from a version earlier than 3.0.0? Replace your entire database folder. We strongly recommend deleting the old copy after verifying the new one.** The ZIP at the [same Google Drive link](https://drive.google.com/drive/folders/1rVnVgqVUg9NZuGSxQNyvzxTa-qUrANBZ) has been updated. Installing the DMG alone updates only the app.
>
> 1. Quit Eduba Scriptorium with Command–Q. To keep your personal notes and highlights, copy `Memo and Highlight.sqlite` from your current database folder to a safe location outside it.
> 2. Download the new ZIP and extract it into a separate folder. Copy only the saved `Memo and Highlight.sqlite` into the new database folder, replacing the file of that name if present.
> 3. Open the app and select the new folder as your Research Root in Settings. Check your texts, notes and highlights before deleting the old database folder.

## Requirements and installation

### Install the app on an Apple Silicon Mac

1. Open [GitHub Releases](https://github.com/changjonglee96/Eduba-Scriptorium/releases/latest). Under **Assets**, download the macOS **DMG**. The accompanying **SHA-256** file lets you verify the download.
2. If Eduba Scriptorium is running, quit it with **Command–Q**. Open the DMG in Finder, then drag **Eduba Scriptorium.app** into **Applications**. If Finder asks about an existing copy, choose **Replace**. Eject the disk image after copying.
3. Open Eduba Scriptorium from **Applications**. The Ad-hoc build has not been notarized by Apple. macOS blocks the first launch because it cannot verify the app or developer. Then go to **System Settings → Privacy & Security → Security → Open Anyway**, confirm the prompt, and authenticate if asked.
4. On first launch, select the folder containing the separately downloaded corpus databases as your **Research Root**. Use the database download link at the top of this README.

### Build from source

- macOS (Apple Silicon is the current tested target)
- Node.js 18 or newer
- Official Codex CLI for Codex mode

```sh
npm install
npm run dev
```

Build the production Electron bundles with:

```sh
npm run build
```

Build the Apple Silicon installer DMG with:

```sh
npm run dist
```

The first launch asks for the corpus research root. It is remembered in the app's local settings and can be changed in Settings. Select the folder containing your downloaded corpus databases.

As of 2.3.5, Eduba checks GitHub Releases after startup and offers a download once per new stable Mac version. To check again, select **Check for updates** at the bottom of **Settings**. The download button opens the GitHub release page.

To install the update, download the newer DMG, quit the running app, and drag **Eduba Scriptorium.app** onto Applications, choosing Replace when Finder asks. The stable bundle identifier is `com.changjonglee.ancientcorpuslibrary`; the bundle ID and profile path are retained across the 0.5.14 display-name change.

The application was renamed from Ancient Corpus Library in 0.5.14. Quit the old app before opening Eduba Scriptorium; the renamed bundle may coexist in Applications until you remove the old app. Do not delete its Application Support folder.

Persistent state is stored outside the app bundle under `~/Library/Application Support/Ancient Corpus Library/`. On the first launch after upgrading from the legacy application identity, the app copies the existing `~/Library/Application Support/Ancient Sources/` profile into the new location without deleting the legacy profile. This preserves the Research Root, settings, theme, selected corpora, conversation history, recent searches, and export preference when the application binary is replaced. Official Codex CLI credentials remain owned by Codex and are never copied by this migration.

## Local Search

Choose one or more corpora in the sidebar and search their local SQLite databases. **General Word Search** is a quick way to find a word. Use **Strict Field Search** to choose a field such as the written form, lemma, or root, depending on what the corpus records. Where available, use the corpus options to narrow the search to a biblical book, manuscript, or project.

![Local Search for מלך across multiple corpora, with BHS results and verse context](docs/screenshots/local-search.png)

### Hebrew forms and lemmas

Start with an unpointed query such as `מלך` to search by consonants. Use **Lemma** to find occurrences grouped under a dictionary headword. For an exact pointed BHS form, enter the word with its vowels under **Form**, or click a word in the Reader and choose **Search this form**. The pointed-form search preserves vowel distinctions and ignores cantillation and dagesh.

### Hebrew–Greek correspondence in the Septuagint

Search for a Hebrew word in **LXX** to see its Greek correspondences. The correspondence profile shows how the Greek renderings are distributed. Select a correspondence to inspect its occurrences. Opening one shows the BHS passage with LXX enabled, or opens the LXX reader if that Greek word is absent from the BHS view. Coverage follows the available CATSS alignments.

### Hebrew input for Syriac and Ugaritic

You can type Hebrew letters when searching the **Syriac** and **Ugaritic** corpora. Eduba maps the input letters one by one to the search alphabet used by each corpus. This is a way to enter a query in another script. It does not identify cognates or infer an etymological relationship.

### Akkadian and Sumerian

Search using either **transliteration** or **transcription**, where those forms are available in the corpus. You can omit or vary vowel length and circumflex marks (`a ā â`, `e ē ê`, `i ī î`, `u ū û`). Consonant distinctions still matter. Enter `š`, `ṣ`, `ṭ`, and `ḫ` as written, since `š/s`, `ṣ/s`, `ṭ/t`, and `ḫ/h` are distinct.

### Meaning and results

Choose **Meaning** to find words associated with an English gloss, for example `king` in Hebrew or Akkadian. Use German glosses for Hittite. Enter the exact English or German term used in the corpus or linked lexicon. Synonyms and words without glosses may produce no results.

Results show references and context alongside available lexical information. Use **Open Document** to go to the matching passage. Search runs offline, and results can be exported as CSV, Markdown, or PDF.

## Library

Browse the corpora directly and open a book, chapter, manuscript, tablet, or other document in the Reader. Use **Go to…** to jump to a reference or catalogue designation.

### Jump to a passage or document

Enter a reference or document identifier in **Go to…** at the top of the Reader, then press `Enter`. Bible book names and abbreviations are both accepted. Separate the chapter and verse with a colon or a space. For example, `Genesis 1:1`, `Gen 1:1`, `Gen 1 1`, `창세기 1:1`, `창 1:1`, and `창 1 1` all open Genesis 1:1.

| Corpus | Examples and behavior |
| --- | --- |
| BHS and New Testament | Enter `Gen 1:1` or `Matt 5:3`. From either Reader, a reference to the other testament opens the corresponding corpus if it is installed. |
| ORACC Akkadian/Sumerian | Enter a publication designation such as `EA 185` or an ORACC identifier such as `P271160`. Both identify the same document. If a designation matches several editions or projects, choose the intended entry in the Library. |
| Ugaritic | Enter `KTU 1.2` or `1.2` to open the tablet. Enter `KTU 1.2:IV.5` to go directly to column IV, line 5. If the tablet is already open, enter `IV 5`. |
| Other corpora | Use a manuscript siglum such as `11Q5` for DSS, a tablet designation such as `KUB 13.4` for Hittite, or a shelfmark such as `T-S 12.689` for Cairo Geniza. Use the identifier shown in the Library. |

### Copy passages

**Copy verse.** Right-click a verse and choose **Copy verse** to copy its displayed source text, witnesses, and translations with a reference. For a range, click the first verse, `Shift`-click the last, then right-click inside the selection and choose **Copy all verses**. Range copying groups the text by edition, omits individual verse numbers and per-verse line breaks, and adds the range reference at the end.

**Copy selected editions.** Open **Copy selected editions** from the right-click menu and choose the displayed layers you want to copy. For example, you can copy the BHS Hebrew and LXX together or choose only the English translation. For a range, **By edition** keeps each text together, while **By verse** places each verse alongside its selected witnesses or translations. You can also include verse numbers or add a line break for each verse.

These formatting options apply to **Copy selected editions**. In tablet and inscription Readers, select lines in the same way. Menu labels can vary by corpus.

### Compare biblical texts and look up words

In **BHS**, use the Reader toggles to display the Aleppo Codex, Samaritan Pentateuch (**SP**), Dead Sea Scrolls (**DSS**), Targum (**TG**), Septuagint (**LXX**), Korean, or English alongside the base text where available. Red underlines mark differences from the BHS base text where the comparison layer provides that information. Enable **LXX** and click a word to inspect linked Hebrew and Greek readings where word-level alignment is available.

Click a word in the Reader to open **Word Detail**. It shows the form in the text, lemma or root, part of speech, morphological analysis, and meaning or gloss, where the corpus supplies them. You can also start a new search from the displayed form or lemma. BHS links to the **Brown–Driver–Briggs Hebrew and English Lexicon (BDB)**. LXX and the Greek New Testament link to the **Liddell–Scott–Jones Greek Lexicon (LSJ)**.

![Deuteronomy in the BHS Reader with manuscript witnesses, the Septuagint, an English translation, and a margin memo](docs/screenshots/bhs-witnesses.png)

### Read manuscript and tablet notation

In corpora such as **DSS**, **Ugaritic**, **Akkadian/Sumerian**, and **Egyptian**, the Reader uses colour and editorial marks to distinguish readings where the source records damage, restoration, uncertainty, or scribal changes. The notation varies by corpus. Ugaritic and Akkadian/Sumerian can display cuneiform together with transliteration. Akkadian/Sumerian also displays transcription, translations, and sign readings where recorded.

![Ugaritic tablet KTU 1.17 with cuneiform, faded readings, and word detail](docs/screenshots/ugaritic-word-detail.png)

![Akkadian/Sumerian tablet with transliteration, cuneiform, transcription, and a sign-reading popup](docs/screenshots/cuneiform-signs.png)

### Follow parallels and annotate

Turn on **Parallels** to see related references to the right of the passage. Click a reference to preview the related text or open it in the Reader or Split View. Use **Memo** to write notes in the margin or below the passage, depending on your layout settings. The context menu also lets you highlight text or bookmark a passage.

![A New Testament passage alongside a linked Dead Sea Scrolls passage in the Parallels popup](docs/screenshots/parallel-passages.png)

### Tabs and Split View

Open up to five workspace tabs with **+** or `⌘T`. Each tab keeps its own workspace so you can leave a search or document open while working in another tab.

Use **Split View** in the top toolbar to open a second pane. Choose **Open in Split** from a parallel passage or supported dictionary entry to keep your current text visible while you compare it with another passage or look up a word.

### macOS keyboard shortcuts

| Shortcut | Action |
| --- | --- |
| `⌘T` | Open a workspace tab. |
| `⌘1`–`⌘5` | Switch to the corresponding workspace tab when the tab strip is shown. |
| `⌘W` | Close Split View first, or return from an open Reader to its Library. Otherwise, close the active tab. With one tab left, press again after the confirmation prompt to close the window. |
| `⌘F` | Find text in the active document where Find is available. Press `Enter` for the next match, `Shift+Enter` for the previous match, or `Esc` to close Find. |
| `←` / `→` | Move to the previous or next chapter or document in the Reader when focus is outside a text input. |
| `⌘,` | Open Settings. |
| `⌃⌘F` | Toggle full screen. |

## Codex

For the Mac app setup, install **ChatGPT for macOS**, sign in with your ChatGPT account, then choose **Codex → Select ChatGPT app…** in Eduba. If Eduba cannot find the Codex executable inside ChatGPT, select a separately installed official Codex CLI, as noted in the installation requirements.

Ask questions about word frequencies, distributions, or patterns across your corpora. The agent investigates the SQLite databases in your research folder in read-only mode, with web search and external network access disabled for its research tools. The Codex service itself requires an internet connection. Review the reported method and query evidence to see how a result was obtained.

## Credits & Licenses

Eduba Scriptorium was developed by **Changjong Lee**. The corpora, lexicons, and translations below retain their respective source terms. For edition-specific credits or project-specific terms, consult the upstream source and the app’s **About** panel. The installer reads the corpus databases from a separate research folder.

- **BHS.** Biblia Hebraica Stuttgartensia (Amstelodamensis), Eep Talstra Centre for Bible and Computer (ETCBC), Vrije Universiteit Amsterdam; cite doi:10.17026/dans-z6y-skyh. BHS text © Deutsche Bibelgesellschaft. **CC BY-NC 4.0.** Commercial use needs the consent of the German Bible Society. [BHSA](https://github.com/ETCBC/bhsa) · [License terms](https://creativecommons.org/licenses/by-nc/4.0/)
- **Aleppo Codex.** Miqra according to the Masorah (MAM), Hebrew Wikisource, ed. Seth (Avi) Kadish; parsed edition by Ben Denckla (MAM-basics). Text of the Aleppo Codex. **CC BY-SA 4.0.** [MAM](https://github.com/bdenckla/MAM-basics/blob/main/MAM-parsed) · [License terms](https://creativecommons.org/licenses/by-sa/4.0/)
- **BDB.** Brown–Driver–Briggs Hebrew and English Lexicon: Aquifer edition derived from James Cuénod’s digitization (jcuenod/BDB), the Open Scriptures Hebrew Lexicon (credit: Open Scriptures Hebrew Bible Project) and unfoldingWord/SIL. **CC0 (Aquifer) · CC BY 4.0 (Open Scriptures).** [BDB 1](https://github.com/BibleAquifer/BDBHebrewLexicon) · [BDB 2](https://github.com/openscriptures/HebrewLexicon) · [License terms](https://creativecommons.org/publicdomain/zero/1.0/)
- **DSS.** CACCHT Dead Sea Scrolls dataset (ETCBC/dss): Jarod Jacobs, Martijn Naaijer, Dirk Roorda; data files provided by Martin G. Abegg Jr. Corpus and lexical materials of Qumran Digital Research (QDR). **CC BY-NC 4.0.** QDR platform code is MIT. [CACCHT](https://github.com/etcbc/dss) · [QDR](https://qumran.dev/) · [License terms](https://creativecommons.org/licenses/by-nc/4.0/)
- **DSS translation.** Open Dead Sea English machine-draft line translations (Apocalypse Press; Jesus People SF), based on the CACCHT/ETCBC transcriptions. The Korean version is an AI-assisted draft made for Eduba from that English draft. Substantial portions of the English and Korean translations have subsequently been revised and refined with AI; review remains incomplete. **CC BY-NC 4.0.** [Opendeadsea](https://github.com/apocalypse-press/opendeadsea-mss) · [License terms](https://creativecommons.org/licenses/by-nc/4.0/)
- **SP.** Text-Fabric Dataset of the Samaritan Pentateuch: Christian Canu Højgaard, Martijn Naaijer, Stefan Schorch (2023), doi:10.5281/zenodo.7734632. Text from the Samaritanus project, Halle–Wittenberg (S. Schorch, ed., The Samaritan Pentateuch: A Critical Editio Maior, De Gruyter, 2018–). **CC BY-NC 4.0.** [CACCHT](https://github.com/DT-UCPH/sp) · [License terms](https://creativecommons.org/licenses/by-nc/4.0/)
- **Targum.** Neofiti, Pseudo-Jonathan, and Fragment Targums: ETCBC/targum Text-Fabric dataset (doi:10.5281/zenodo.21925395). Onkelos, Jonathan, Writings: Sefaria. **CC BY-NC 4.0 (ETCBC) · Public Domain (Sefaria).** The Sefaria Targum Text-Fabric conversion and word details were prepared by Eduba using AI. [CACCHT](https://github.com/ETCBC/targum) · [Sefaria](https://github.com/Sefaria/Sefaria-Export) · [License terms](https://creativecommons.org/licenses/by-nc/4.0/)
- **Syriac / Peshitta.** CACCHT Syriac dataset (ETCBC/syriac), doi:10.5281/zenodo.16966129. Peshitta text from Vetus Testamentum Syriace (Peshitta Institute, Leiden/Amsterdam; Brill), included in the dataset with the editors’ permission; other texts as listed by the dataset. **CC BY-NC 4.0.** [CACCHT](https://github.com/etcbc/syriac) · [License terms](https://creativecommons.org/licenses/by-nc/4.0/)
- **Cairo Geniza.** Princeton Geniza Project, Center for Digital Humanities at Princeton University (transcriptions, descriptions and metadata). Cite the shelfmark; transcriptions taken from print editions should also acknowledge the original publication. **CC BY 2.0 (site) · CC BY-NC 4.0 (metadata dataset).** [PGP](https://github.com/princetongenizalab/pgp-text) · [License terms](https://creativecommons.org/licenses/by/2.0/)
- **Inscriptions of Israel.** Inscriptions of Israel/Palestine (IIP), ed. Michael L. Satlow, Brown University, 2002–, doi:10.26300/PZ1D-ST89; ETCBC extrabiblical dataset of non-masoretic texts (Martijn Naaijer, Dirk Roorda; texts prepared by the ETCBC). **CC BY-NC 4.0.** Supplemental Korean and English translations are AI-assisted drafts requiring scholarly review. Pirqe Avot incorporates full-unit translations by Dr. Joshua Kulp (Mishnah Yomit, via Sefaria; CC BY 4.0). Shirata was checked against Rabbi Shraga Silverstein’s Mechilta translation (via Sefaria; CC BY); external section references are comparison candidates, not exact line alignments. Original IIP translation provenance and ETCBC source citations are retained in the external translation database. [IIP](https://github.com/Brown-University-Library/iip-texts) · [ETCBC](https://github.com/etcbc/extrabiblical) · [License terms](https://creativecommons.org/licenses/by-nc/4.0/)
- **Mishnah.** English: Mishnah Yomit by Dr. Joshua Kulp (Conservative Yeshiva), via Sefaria. Hebrew text and alignments: Sefaria (Torat Emet) and Chaver Mishnah. The Korean version is an AI-assisted, unreviewed draft made for Eduba from Kulp’s translation. **CC BY (Kulp).** [Chaver Mishnah source](https://chaver.com/Mishnah-New/) · [Sefaria](https://github.com/Sefaria/Sefaria-Export) · [License terms](https://creativecommons.org/licenses/by/4.0/)
- **Ugaritic.** Copenhagen Ugaritic Corpus (CUC), CACCHT: Christian Canu Højgaard, Martijn Naaijer and others, with Tania Notarius, Alex Sosnovshchenko and Kseniia Yerofeieva; text of KTU (Die keilalphabetischen Texte aus Ugarit); doi:10.5281/zenodo.10695308. **CC BY-NC 4.0.** Korean and English translations were prepared by Eduba using AI. [CACCHT-CUC](https://github.com/dt-ucph/cuc) · [License terms](https://creativecommons.org/licenses/by-nc/4.0/)
- **Akkadian/Sumerian.** ORACC, the Open Richly Annotated Cuneiform Corpus (oracc.org): each text belongs to its ORACC project (e.g. RINAP, RIAo, RIBo, SAAo, ePSD2) and should be credited to that project and its editors. CDLI, the Cuneiform Digital Library Initiative (cdli.earth): catalogue and ATF text data. **ORACC: CC BY-SA (per project) · CDLI: free scholarly reuse with credit.** [ORACC](https://oracc.museum.upenn.edu/json/) · [CDLI](https://github.com/cdli-gh/data) · [License terms](https://creativecommons.org/licenses/by-sa/4.0/)
- **Egyptian.** Thesaurus Linguae Aegyptiae / Altägyptisches Wörterbuch data of the Berlin-Brandenburg Academy of Sciences, structured by Simon D. Schweitzer (AED-TEI, AES); UD Egyptian-PC Pyramid Texts treebank (Roberto A. Díaz Hernández, Bruno Guillaume, Daniel Zeman). **CC BY-SA 4.0.** [UD Egyptian-PC](https://github.com/UniversalDependencies/UD_Egyptian-PC) · [AED-TEI](https://github.com/simondschweitzer/aed-tei) · [AES](https://github.com/simondschweitzer/aes) · [License terms](https://creativecommons.org/licenses/by-sa/4.0/)
- **Hittite.** TLHdig, Thesaurus Linguarum Hethaeorum digitalis (Gerfrid Müller, Doris Prechel, Elisabeth Rieken, Daniel Schwemer), doi:10.5281/zenodo.15459134; Glossed Hittite Texts with German Translation for Machine Learning (Emma Yavasan; supervisor Shai Gordin), doi:10.5281/zenodo.14266302; UD Hittite-HitTB (Erik Andersen, Ben Rozonoyer). **CC BY 4.0 (TLHdig, Glossed Hittite Texts) · CC BY-SA 4.0 (HitTB).** [TLHdig](https://zenodo.org/records/15459134) · [HitTB](https://github.com/UniversalDependencies/UD_Hittite-HitTB) · [Glossed Hittite Texts](https://zenodo.org/records/14266302) · [License terms](https://creativecommons.org/licenses/by/4.0/)
- **LXX.** Rahlfs’ Septuaginta (1935) as prepared by the CenterBLC (RLXX1935 by Eliran Wong, from CATSS); CATSS morphology and parallel alignments © Center for Computer Analysis of Texts (CCAT), University of Pennsylvania; parsers by Cody Kingham and database pipeline by Curran Gehring. **CCAT/CATSS User Agreement (Declaration).** Users agree to the CCAT User Declaration: no commercial use without the owners’ written consent, and anyone who receives a copy must also sign and register the declaration with CCAT (University of Pennsylvania). The converters are MIT / CC BY-NC 4.0. [CenterBLC](https://github.com/CenterBLC/LXX) · [CATSS 1](https://github.com/codykingham/CATSS_parsers) · [CATSS 2](https://github.com/curran-gehring/catss) · [License terms](https://ccat.sas.upenn.edu/gopher/text/religion/biblical/lxxmorph/0-user-declaration.txt)
- **New Testament.** MACULA Greek Linguistic Datasets © 2022–2024 Biblica, Inc. and Clear Bible, including the Nestle 1904 text and SBLGNT tagging; third-party notices are in the repository. **CC BY 4.0.** [macula-greek](https://github.com/Clear-Bible/macula-greek) · [License terms](https://creativecommons.org/licenses/by/4.0/)
- **Hebrew NT.** Revised Franz Delitzsch Hebrew New Testament with Niqqud (CrossWire SWORD module HebDelitzsch, 2015-12-18), based on Delitzsch’s translation (1885) and the 2003 Streams in the Negev version. **Terms not stated by the module.** [Delitzsch](https://github.com/HebrewNewTestament/HebDelitzsch)
- **KRV.** Korean Revised Version (개역한글판, 1961), whose copyright expired in 2012. Markdown edition: JeongWhanLee/KoreanRevisedVersion-obsidian. **Public domain · repository: Unlicense.** [KRV](https://github.com/JeongWhanLee/KoreanRevisedVersion-obsidian)
- **WEB.** World English Bible, Protestant edition (WEBP, 2020 stable text), Michael Paul Johnson and eBible.org, from https://ebible.org/details.php?id=engwebp. Used unmodified; “World English Bible” is a trademark of eBible.org. Replaces the NIV used before 1.0.2. **Public domain (not copyrighted).** [WEB](https://ebible.org/details.php?id=engwebp) · [License terms](https://ebible.org/web/)
- **Classical Greek.** Perseus Digital Library canonical-greekLit (Gregory Crane, editor-in-chief) and Open Greek and Latin First1KGreek; the editors of each edition are named in its TEI header. **CC BY-SA 4.0.** [First1KGreek](https://github.com/OpenGreekAndLatin/First1KGreek) · [PerseusDL](https://github.com/PerseusDL/canonical-greekLit) · [License terms](https://creativecommons.org/licenses/by-sa/4.0/)
- **LSJ / TBESG.** STEP Bible (www.STEPBible.org), based on work at Tyndale House, Cambridge: TBESG and LSJ lexicon data. **CC BY 4.0.** [STEPBible](https://github.com/STEPBible/STEPBible-Data) · [License terms](https://creativecommons.org/licenses/by/4.0/)

---

## 한국어 안내

2.3.5부터 새 Mac 정식 버전이 있으면 앱이 버전당 한 번 알려줍니다. 설정 맨 아래의 업데이트 확인을 누르면 언제든 다시 확인할 수 있습니다. 다운로드를 누르면 GitHub 릴리스 페이지가 열립니다.

> [!IMPORTANT]
> **3.0.0 이전 버전에서 3.0.0 이상으로 업데이트할 때는 반드시 전체 DB를 교체해 주세요. 새 DB를 확인한 후 기존 DB 폴더를 삭제할 것을 강력히 권장합니다.** [기존 Google Drive 링크](https://drive.google.com/drive/folders/1rVnVgqVUg9NZuGSxQNyvzxTa-qUrANBZ)의 ZIP 파일을 새로 교체했습니다. DMG를 설치하면 앱만 업데이트됩니다.
>
> 1. ⌘Q로 앱을 종료하세요. 개인 메모와 하이라이트를 보존하려면 기존 DB 폴더에서 `Memo and Highlight.sqlite` 파일을 먼저 폴더 밖에 복사해 두세요.
> 2. 새 ZIP을 내려받아 별도 폴더에 압축을 푸세요. 보관한 `Memo and Highlight.sqlite` 파일 하나만 새 DB 폴더에 복사하세요. 같은 이름의 파일이 있으면 대치하세요.
> 3. 앱 설정에서 새 DB 폴더를 연구 폴더로 지정하세요. 본문과 개인 메모, 하이라이트를 확인한 뒤 기존 DB 폴더를 삭제하세요.

### macOS 설치 방법

1. [GitHub 최신 릴리스](https://github.com/changjonglee96/Eduba-Scriptorium/releases/latest)의 Assets에서 macOS용 DMG를 받습니다. Apple Silicon Mac용 설치 파일입니다. 함께 제공되는 SHA-256 파일로 다운로드를 검증할 수 있습니다.
2. 앱이 실행 중이면 ⌘Q로 종료합니다. Finder에서 DMG를 열어 Eduba Scriptorium.app을 응용 프로그램 폴더로 드래그합니다. 기존 앱이 있으면 대치(Replace)를 선택합니다. 복사가 끝나면 디스크 이미지를 추출합니다.
3. 응용 프로그램 폴더에서 Eduba Scriptorium을 실행합니다. 이 Ad-hoc 빌드는 Apple 공증을 받지 않았습니다. macOS가 개발자나 앱을 확인할 수 없다며 첫 실행을 차단할 것입니다. 그런 다음 시스템 설정 → 개인정보 보호 및 보안 → 보안 → 그래도 열기(Open Anyway)를 누르고, 확인 창에서 실행을 승인합니다.
4. 처음 사용하는 경우 이 README 위쪽 링크에서 코퍼스 DB를 별도로 내려받고, DB가 들어 있는 폴더를 앱에서 연구 폴더로 지정합니다.

### 로컬 검색

사이드바에서 하나 이상의 코퍼스를 선택해 컴퓨터에 저장된 SQLite 데이터베이스를 검색합니다. 일반 단어 검색으로 빠르게 찾거나, 필드 지정 검색에서 어형·표제어·어근 등 코퍼스가 제공하는 필드를 지정할 수 있습니다. 코퍼스 옵션이 있는 경우 성경 책, 사본, 프로젝트 등으로 범위를 좁힐 수 있습니다.

#### 히브리어 어형과 표제어

히브리어 `מלך`처럼 모음점 없이 입력하면 자음으로 검색할 수 있습니다. 표제어를 선택하면 사전 표제어 아래 묶인 용례를 찾습니다. BHS에서 모음이 붙은 특정 형태를 찾으려면 어형에 모음까지 입력하거나 리더에서 단어를 클릭해 Search this form을 선택하세요. 모음이 있는 어형 검색은 모음의 차이를 구별하며 악센트와 다게쉬는 무시합니다.

#### 칠십인역의 히브리어–그리스어 대응

LXX를 선택하고 히브리어 단어를 검색하면 칠십인역에서 어떤 그리스어가 대응하는지 볼 수 있습니다. 대응 프로필에서 그리스어 번역어의 분포를 확인하고, 각 대응어를 선택해 사용된 구절을 열 수 있습니다. 대응 결과는 CATSS에 정렬 정보가 있는 범위를 따릅니다.

#### 시리아어와 우가릿어의 히브리 문자 입력

시리아어와 우가릿어도 히브리 문자로 검색할 수 있습니다. 입력한 글자를 각 코퍼스의 검색용 문자에 하나씩 대응시키는 방식입니다. 이를 통해 다른 문자로 검색어를 입력할 수 있으며, 동족어나 어원 관계를 자동으로 판별하는 기능은 아닙니다.

#### 아카드어와 수메르어

코퍼스에 해당 표기가 있는 경우 음역(Transliteration)이나 전사(Transcription) 어느 쪽으로도 검색할 수 있습니다. 장모음과 곡절 표지(`a ā â`, `e ē ê`, `i ī î`, `u ū û`)는 생략하거나 다르게 입력해도 됩니다. 자음은 정확하게 입력하세요. `š/s`, `ṣ/s`, `ṭ/t`, `ḫ/h`는 서로 구별됩니다.

#### 의미 검색과 검색 결과

Meaning에서 `king`처럼 영어 뜻풀이를 입력하면 이에 연결된 히브리어·아카드어 등의 단어를 찾을 수 있습니다. 히타이트어는 독일어 뜻풀이로 검색합니다. 코퍼스나 연결 사전에 등록된 영어 또는 독일어 단어를 정확히 입력해야 하므로, 동의어를 입력하거나 뜻풀이가 없는 단어를 찾으면 결과가 나오지 않을 수 있습니다.

검색 결과에서 출전과 문맥, 제공되는 단어 정보를 확인할 수 있습니다. 문헌 열기를 눌러 검색된 구절로 이동하세요. 로컬 검색은 오프라인으로 작동하며 결과는 CSV, Markdown, PDF로 내보낼 수 있습니다.

### Library

코퍼스 목록을 탐색해 책, 장, 사본, 점토판 등 원하는 문헌을 리더에서 직접 엽니다. Go to…에서 구절이나 문헌 번호를 입력해 이동할 수 있습니다.

#### 빠른 이동

Reader 상단의 빠른 이동에 장절이나 문헌 번호를 입력하고 `Enter`를 누르면 해당 위치가 열립니다. 성경 책 이름은 전체 이름과 약칭 모두 사용할 수 있고, 장과 절 사이는 콜론이나 공백으로 구분할 수 있습니다. 예를 들어 `창세기 1:1`, `창 1:1`, `창 1 1`, `Genesis 1:1`, `Gen 1 1`은 모두 창세기 1장 1절로 이동합니다.

| 코퍼스 | 입력 예시와 동작 |
| --- | --- |
| BHS·신약 | `창 1:1`이나 `마 5:3`처럼 책과 장절을 입력합니다. BHS 또는 신약 Reader에서 다른 성경의 장절을 입력하면, 해당 코퍼스가 설치되어 있을 때 그 Reader로 이동합니다. |
| ORACC 아카드어·수메르어 | `EA 185` 같은 출판 문헌명이나 `P271160` 같은 ORACC 식별자를 입력합니다. 두 예시는 같은 문헌을 가리킵니다. 문헌명이 여러 판본이나 프로젝트에 해당하면 Library에서 원하는 항목을 선택하세요. |
| 우가릿어 | `KTU 1.2` 또는 `1.2`로 토판을 엽니다. `KTU 1.2:IV.5`를 입력하면 그 토판의 IV열 5행으로 이동합니다. 이미 같은 토판을 읽고 있다면 `IV 5`만 입력해도 됩니다. |
| 기타 코퍼스 | 사해사본은 `11Q5` 같은 사본 번호, 히타이트어는 `KUB 13.4` 같은 토판 번호, 카이로 게니자는 `T-S 12.689` 같은 소장 번호를 사용합니다. Library에 표시된 문헌 번호를 입력하세요. |

#### 구절 복사

일반 구절 복사. 구절을 오른쪽 클릭하고 절 복사를 선택하면 해당 절에 현재 표시된 원문, 사본, 번역을 출전과 함께 복사합니다. 여러 절을 복사하려면 첫 절을 클릭하고 `Shift`를 누른 채 마지막 절을 클릭하세요. 선택 범위 안에서 오른쪽 클릭한 뒤 절 전체 복사를 고르면 됩니다. 범위 복사는 같은 본문끼리 묶고, 개별 절 번호나 절마다 줄바꿈을 추가하지 않습니다. 복사한 범위의 출전은 끝에 붙습니다.

구절 선택 복사. 오른쪽 클릭 메뉴에서 구절 선택 복사를 열고 필요한 본문만 고릅니다. 예를 들어 BHS 히브리어와 LXX를 함께 복사하거나, 영어 번역만 복사할 수 있습니다. 목록에는 해당 구절이나 범위에서 현재 표시된 본문이 나옵니다.

여러 절을 선택했을 때는 다음 서식도 지정할 수 있습니다.

- 본문별 묶기 · BHS 1–3절을 먼저 이어서 복사한 뒤, 선택한 LXX나 번역의 1–3절을 따로 묶습니다.
- 구절별 묶기 · 1절의 원문과 번역을 함께 두고, 이어서 2절의 원문과 번역을 배치합니다.
- 절 번호 포함 · 구절마다 줄바꿈 · 각 절에 번호를 붙이거나, 절이 바뀔 때 새 줄에서 시작할 수 있습니다.

이 서식은 구절 선택 복사에만 적용됩니다. 점토판이나 비문에서는 절 대신 행을 선택하며, 복사 메뉴의 이름은 코퍼스에 따라 달라질 수 있습니다.

#### 성경 본문 대조와 사전

BHS 리더에서 자료가 있는 곳은 알레포 사본, 사마리아 오경(SP), 사해사본(DSS), 탈굼(TG), 칠십인역(LXX), 한국어와 영어 번역을 켜서 기본 본문과 대조할 수 있습니다. 대조 자료에서 확인할 수 있는 BHS 기본 본문과 다른 읽기는 빨간 밑줄로 표시됩니다. LXX를 켜고 단어를 클릭하면 단어 정렬이 있는 곳에서 BHS 히브리어와 LXX 그리스어의 대응을 확인할 수 있습니다.

리더에서 단어를 클릭하면 단어 정보가 열립니다. 코퍼스에 자료가 있는 경우 본문에 쓰인 어형, 표제어 또는 어근, 품사, 형태 분석, 뜻을 확인할 수 있습니다. 표시된 어형이나 표제어로 바로 다시 검색할 수도 있습니다. BHS는 히브리어 사전 BDB와 연결되며, LXX와 그리스어 신약은 그리스어 사전 LSJ와 연결됩니다.

#### 사본과 점토판의 보존 상태

사해사본, 우가릿어, 아카드어·수메르어, 이집트어 등의 문헌은 원자료에 기록된 훼손, 복원, 불확실한 판독, 서기관의 변경을 글자 색과 편집 기호로 구분합니다. 표기 방식은 코퍼스에 따라 다릅니다. 우가릿어와 아카드어·수메르어 문헌은 쐐기문자와 음역을 함께 볼 수 있고, 아카드어·수메르어에는 자료가 있는 경우 전사, 번역, 개별 기호의 독음도 표시됩니다.

#### 평행본문, 메모, 하이라이트

평행본문(Parallels)을 켜면 읽는 구절에 연결된 참조가 오른쪽에 나타납니다. 참조를 클릭해 연결 본문을 미리 보거나 리더 또는 Split View에서 열 수 있습니다. 메모는 레이아웃 설정에 따라 본문 왼쪽 여백이나 아래에 입력할 수 있습니다. 문맥 메뉴에서 글자에 형광펜을 칠하거나 구절을 북마크할 수도 있습니다.

#### 다중 탭과 스플릿 뷰

+ 버튼 또는 `⌘T`로 작업 탭을 최대 다섯 개까지 열 수 있습니다. 탭마다 작업 화면이 유지되므로, 검색 결과나 문헌을 열어 둔 채 다른 탭에서 작업할 수 있습니다.

상단 도구 막대의 Split View로 두 번째 창을 여세요. 평행본문이나 지원되는 사전 항목에서 Split에서 열기를 선택하면 읽던 본문을 그대로 보면서 연결 구절이나 사전 항목을 나란히 볼 수 있습니다.

#### macOS 단축키

| 단축키 | 동작 |
| --- | --- |
| `⌘T` | 새 작업 탭을 엽니다. |
| `⌘1`–`⌘5` | 탭 막대가 표시되어 있을 때 해당 번호의 탭으로 이동합니다. |
| `⌘W` | 스플릿 뷰가 열려 있으면 먼저 닫습니다. 리더에서는 Library로 돌아가고, 그 외에는 현재 탭을 닫습니다. 탭이 하나만 남으면 안내가 뜬 뒤 한 번 더 눌러 창을 닫습니다. |
| `⌘F` | 찾기가 지원되는 현재 문헌에서 검색합니다. `Enter`는 다음 결과, `Shift+Enter`는 이전 결과, `Esc`는 검색창 닫기입니다. |
| `←` / `→` | 입력란에 포커스가 없을 때 리더의 이전·다음 장 또는 문헌으로 이동합니다. |
| `⌘,` | 설정을 엽니다. |
| `⌃⌘F` | 전체 화면을 켜거나 끕니다. |

### Codex

Mac 앱 연동을 사용하려면 macOS용 ChatGPT를 설치해 ChatGPT 계정으로 로그인한 뒤, Eduba에서 Codex → ChatGPT 앱 선택…을 누르세요. ChatGPT 앱 안에서 Codex 실행 파일을 찾지 못하면 설치 안내에 나온 별도 공식 Codex CLI를 선택할 수 있습니다.

단어의 빈도나 분포를 집계하고, 여러 코퍼스에서 나타나는 패턴을 조사할 수 있습니다. 연구 도구는 웹 검색과 외부 네트워크 접근을 끈 상태에서 지정한 연구 폴더의 SQLite DB를 읽기 전용으로 조회합니다. Codex 서비스 연결 자체에는 인터넷이 필요합니다. 결과에 표시되는 조사 방법과 쿼리 근거를 통해 집계 과정을 확인할 수 있습니다.

## 자매 프로그램 · Related projects

- [Eduba Ebook Reader](https://github.com/changjonglee96/eduba-ebook-reader) — A macOS reader for EPUB, PDF, MOBI, Markdown and plain text · macOS 전자책 리더
- [Eduba Note](https://github.com/changjonglee96/eduba-note-Obsidian-Theme) — Obsidian theme for reading and academic writing · 독서와 연구를 위한 Obsidian 테마
