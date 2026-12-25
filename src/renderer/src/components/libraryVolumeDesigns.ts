import type {CorpusId} from '../../../shared/types'

type VolumeDesign = {
  family:'codex'|'manuscript'|'tablet'|'papyrus'|'reference'
  cover:string; spine:string; ink:string; trim:string
  mark:string; abbreviation:string; subtitle:string; listTitle?:string; listAbbreviation?:string
}

// Presentation only: registry availability and Library hierarchy remain authoritative.
export const LIBRARY_VOLUME_DESIGNS:Record<CorpusId,VolumeDesign> = {
  cairo_geniza:{listTitle:'Cairo Geniza',family:'manuscript',cover:'#675278',spine:'#483651',ink:'#f1e9d7',trim:'#b5a6bf',mark:'CG',abbreviation:'CG',subtitle:'Princeton Geniza Project'},
  extra_biblical:{listTitle:'Inscriptions of Israel',family:'manuscript',cover:'#4b5268',spine:'#33394c',ink:'#f1e8d5',trim:'#aeb4c2',mark:'INSCR',abbreviation:'INSCR',listAbbreviation:'INSCR',subtitle:'ETCBC · IIP'},
  lsj:{listTitle:'Liddell–Scott–Jones Greek Lexicon',family:'reference',cover:'#303d59',spine:'#202a40',ink:'#f3e6c5',trim:'#bcaa74',mark:'Α–Ω',abbreviation:'LSJ',subtitle:'Greek Lexicon · TBESG'},
  bhs:{listTitle:'Hebrew Bible',family:'codex',cover:'#522e37',spine:'#352129',ink:'#f3e6cc',trim:'#bc9b69',mark:'א',abbreviation:'BHS',subtitle:'Hebrew Bible'},
  lxx:{listTitle:'Septuagint',family:'codex',cover:'#263e59',spine:'#192b41',ink:'#ede6d5',trim:'#a2b1ba',mark:'Ω',abbreviation:'LXX',subtitle:'Septuagint'},
  dss:{listTitle:'Dead Sea Scrolls',family:'manuscript',cover:'#d7c7a7',spine:'#a58b68',ink:'#43372b',trim:'#8b7557',mark:'א',abbreviation:'DSS',subtitle:'Dead Sea Scrolls'},
  dss_extrabiblical:{listTitle:'Inscriptions of Israel',family:'manuscript',cover:'#4b5268',spine:'#33394c',ink:'#f1e8d5',trim:'#aeb4c2',mark:'INSCR',abbreviation:'INSCR',listAbbreviation:'INSCR',subtitle:'Inscriptions of Israel texts'},
  aleppo:{listTitle:'Aleppo Codex',family:'codex',cover:'#5b3f2a',spine:'#3e2a1b',ink:'#f3e6cc',trim:'#c9a36a',mark:'ALP',abbreviation:'ALP',subtitle:'Aleppo Codex · MAM witness'},
  sp:{listTitle:'Samaritan Pentateuch',family:'codex',cover:'#66694b',spine:'#454831',ink:'#f4ecd7',trim:'#c4ba87',mark:'SP',abbreviation:'SP',subtitle:'Samaritan Pentateuch'},
  targum:{family:'codex',cover:'#654653',spine:'#432e39',ink:'#f1e4d4',trim:'#bc9c98',mark:'תר',abbreviation:'TG',subtitle:'Aramaic tradition'},
  syriac:{family:'codex',cover:'#28534f',spine:'#1b3b39',ink:'#e8eada',trim:'#9fb8a3',mark:'ܐ',abbreviation:'SYR',subtitle:'Peshitta'},
  mishnah:{family:'codex',cover:'#804b3d',spine:'#57332d',ink:'#f7e7d0',trim:'#cca889',mark:'מ',abbreviation:'M',subtitle:'Rabbinic literature'},
  ugaritic:{family:'tablet',cover:'#b58a66',spine:'#805d46',ink:'#302a24',trim:'#755b47',mark:'KTU',abbreviation:'KTU',subtitle:'Ugaritic texts'},
  oracc:{listTitle:'The Open Richly Annotated Cuneiform Corpus',family:'tablet',cover:'#79624f',spine:'#544336',ink:'#fff4de',trim:'#d0b99a',mark:'AKK',abbreviation:'AKK',listAbbreviation:'AKK',subtitle:'Cuneiform corpora'},
  cdli:{listTitle:'Cuneiform Digital Library Initiative',family:'tablet',cover:'#b2aca0',spine:'#7a766c',ink:'#302e2b',trim:'#726c60',mark:'CD',abbreviation:'CDLI',subtitle:'Cuneiform archive'},
  hittite:{family:'tablet',cover:'#62635a',spine:'#43463f',ink:'#f0e9d8',trim:'#b4ad95',mark:'CTH',abbreviation:'HIT',subtitle:'Anatolian texts'},
  egyptian:{family:'papyrus',cover:'#e0cda4',spine:'#b0915b',ink:'#493b27',trim:'#94743f',mark:'EG',abbreviation:'EGY',subtitle:'Egyptian texts'},
  nt:{family:'codex',cover:'#d8dfdf',spine:'#788d99',ink:'#293f4c',trim:'#82959f',mark:'Α Ω',abbreviation:'NT',subtitle:'Greek New Testament'},
  classical_greek:{family:'codex',cover:'#3d4347',spine:'#292f33',ink:'#f0e4d0',trim:'#b59b79',mark:'Π',abbreviation:'GR',subtitle:'Classical literature'},
  bdb:{listTitle:'Brown-Driver-Briggs Hebrew and English Lexicon',family:'reference',cover:'#304c3a',spine:'#203528',ink:'#f3e6c5',trim:'#bcaa74',mark:'א–ת',abbreviation:'BDB',subtitle:'Brown–Driver–Briggs'}
}
