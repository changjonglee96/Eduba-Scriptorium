/** Audited against the embedded LSJ articles, not inferred by spelling distance.
 * LXX only, exact (NFC/case/sigma) source lemma + POS, and only after the normal
 * identity/lemma lookup has no candidates. Never overrides an ambiguity.
 */
export const LXX_LEXICAL_ALIASES = [
  {lemma:'χειμάρρους',pos:'noun',entryId:'G5493',headword:'χείμαρρος',evidence:'LSJ opening explicitly lists χειμάρροος, contraction χειμάρρους, shortened χείμαρρος; II substantive torrent, II.4 valley/watercourse.'},
  {lemma:'χειμάρρους',pos:'adjective',entryId:'G5493',headword:'χείμαρρος',evidence:'Same explicit contraction in LSJ opening; I adjective winter-flowing, II substantive torrent. Both LXX POS uses are documented within this entry.'},
  {lemma:'διανοέομαι',pos:'verb',entryId:'G6854',headword:'διανοέω',evidence:'LSJ opening: in early writers always διανο-έομαι; II.2 cites LXX.Gen.6.6.'},
  {lemma:'πετεινόν',pos:'noun',entryId:'G4071',headword:'πετεινός',evidence:'LSJ explicitly gives substantive πετεινόν a bird; lexical entry morph G:N-N.'},
  {lemma:'περισπόριον',pos:'noun',entryId:'G8756',headword:'περισπόρια',evidence:'LSJ plural noun περισπόρια, τά, suburbs, citing LXX.Josh.21.2; LXX uses singular dictionary lemma for the same plural noun.'},
  {lemma:'ἁλίσκω',pos:'verb',entryId:'G6226',headword:'ἁλίσκομαι',evidence:'LSJ opening explicitly includes ἁλίσκω under defective passive ἁλίσκομαι; LXX gloss taken and passive/aorist occurrences.'},
  {lemma:'ὀλεθρεύω',pos:'verb',entryId:'G3645',headword:'ὀλοθρεύω',evidence:'LSJ explicitly identifies ὀλεθρεύω as a variant of ὀλοθρεύω, with LXX examples.'},
  {lemma:'ἀντίγραφον',pos:'noun',entryId:'G6360',headword:'ἀντίγραφος',evidence:'LSJ gives neuter substantive ἀντίγραφον, transcript or copy.'},
  {lemma:'παρεῖδον',pos:'verb',entryId:'G8646',headword:'παρεῖδω',evidence:'LSJ article opens with παρεῖδον as aorist of the same verb.'},
  {lemma:'ἀναζευγνύω',pos:'verb',entryId:'G6279',headword:'ἀναζεύγνυμι',evidence:'LSJ explicitly lists both ἀναζεύγνυμι and ἀναζευγνύω.'},
  {lemma:'ὀρεινή',pos:'noun',entryId:'G3714',headword:'ὀρεινός',evidence:'LSJ defines substantive ἡ ὀρεινή as hill-country.'},
  {lemma:'μόλιβος',pos:'noun',entryId:'G20752',headword:'μόλυβος',evidence:'LSJ explicitly equates μόλυβος and μόλιβος and cites LXX Ezekiel.'},
  {lemma:'ψέλιον',pos:'noun',entryId:'G9790',headword:'ψέλλιον',evidence:'LSJ explicitly gives ψέλιον and later ψέλλιον as forms of bracelet.'},
  {lemma:'εὕρεμα',pos:'noun',entryId:'G7561',headword:'εὕρημα',evidence:'LSJ describes εὕρεμα as a later form of εὕρημα.'},
  {lemma:'καταβιβρώσκω',pos:'verb',entryId:'G7827',headword:'καταβρώσκω',evidence:'The LSJ article opens with καταβιβρώσκω, eat up, devour.'},
  {lemma:'μηρίον',pos:'noun',entryId:'G8321',headword:'μηρία',evidence:'LSJ identifies singular μηρίον under plural μηρία.'},
  {lemma:'μηχανάομαι',pos:'verb',entryId:'G8325',headword:'μηχανεύομαι',evidence:'LSJ explicitly equates μηχανεύομαι and μηχανάομαι.'},
  {lemma:'περίστυλον',pos:'noun',entryId:'G8763',headword:'περίστυλος',evidence:'LSJ gives substantive περίστυλον, peristyle, including LXX examples.'},
  {lemma:'ἐξόδιον',pos:'noun',entryId:'G7341',headword:'ἐξόδιος',evidence:'LSJ gives substantive ἐξόδιον including Jewish feast usages in LXX.'},
  {lemma:'σύνθημα',pos:'noun',entryId:'G9323',headword:'σύνθεμα',evidence:'LSJ identifies σύνθεμα as a later Greek form of σύνθημα.'},
  {lemma:'φυγάδιον',pos:'noun',entryId:'G9672',headword:'φυγαδεῖον',evidence:'LSJ notes φυγάδιον as a spelling of φυγαδεῖον in LXX Numbers 35:15.'},
  {lemma:'ἀπογινώσκω',pos:'verb',entryId:'G21381',headword:'ἀπογιγνώσκω',evidence:'LSJ explicitly lists ἀπογινώσκω as a dialectal and later form.'}

] as const
