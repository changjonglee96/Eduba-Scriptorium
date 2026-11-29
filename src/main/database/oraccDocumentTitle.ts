/** ORACC catalogue designation and the identifier used to locate the text. */
export function oraccDocumentTitle(oraccId: string, designation: string) {
  const label = designation.trim()
  if (!label || label.toUpperCase() === oraccId.toUpperCase() || /^[PQX]\d{6}$/i.test(label)) {
    return { title: oraccId, subtitle: '' }
  }
  return { title: label, subtitle: oraccId }
}
