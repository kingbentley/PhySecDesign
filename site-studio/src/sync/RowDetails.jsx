// What a row of unsaved items says under its name (story 2.2, E01-REQ-21): its kind and place, each text kept without its
// field, and why it is not saved. The list of the save status shows it, and so does the dialog of a deactivated person.
import { TYPED_UNITS } from './unsavedText.js';

export default function RowDetails({ kind, place, typed, reasons }) {
  return <>
    <span className="save-list-place">{[kind, place].filter(Boolean).join(' · ')}</span>{' '}
    {/* The browser gives no text for some of what a number field shows. */}
    {/* By their places: a kept edit's texts are data, and two may be alike. */}
    {typed.map(({ field, text, isUnreadable }, place) => <span key={place}>{field}: {isUnreadable ? 'not a number' : text.trim() === '' ? 'left empty' : `“${text}${Object.hasOwn(TYPED_UNITS, field) ? TYPED_UNITS[field] : ''}”`}{' '}</span>)}
    {reasons.map((reason, place) => <span key={place} className="save-reason">{reason}{' '}</span>)}
  </>;
}
