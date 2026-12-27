// A text of a saved item of a shared project (story 2.2): passed on once it is committed (typedValues.js), not at each
// key. It is passed on whole, however long: the store refuses one that is too long, and the value stays on the page. A
// control character that was pasted becomes a space, as the store keeps none; a text of more lines keeps its line breaks
// and its tabs (E01-REQ-35).
import { useTypedValue } from './typedValues.js';

const ONE_LINE = /\p{Cc}/gu;
const MORE_LINES = /(?![\n\r\t])\p{Cc}/gu;

/** `of` is the item, `name` what the list of unsaved items calls the field. Give it a `key` that changes with the item. */
export default function SavedText({ of, name, value = '', multiline = false, onCommit, ...props }) {
  // As it is passed on, so that the field knows its own value when it comes back and leaves its text as it is.
  const { text, onChange, onBlur, onKeyDown } = useTypedValue({
    of, name, value, onCommit,
    read: typed => typed.replace(multiline ? MORE_LINES : ONE_LINE, ' '),
  });
  return multiline
    ? <textarea {...props} value={text} onChange={onChange} onBlur={onBlur}/>
    : <input {...props} value={text} onChange={onChange} onBlur={onBlur} onKeyDown={onKeyDown}/>;
}
