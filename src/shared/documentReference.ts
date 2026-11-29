/** Keep a manuscript/version title while avoiding a second copy of its book. */
export function documentBookTitle(document:unknown,book:unknown,separator=' '):string{
  const name=String(document??'').trim(),bookName=String(book??'').trim()
  const containsBook=Boolean(bookName)&&(name===bookName||name.endsWith(` / ${bookName}`)||name.endsWith(` · ${bookName}`))
  return [name,containsBook?'':bookName].filter(Boolean).join(separator)
}
