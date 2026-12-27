import React from 'react';

/**
 * For a part of the page that scrolls, when it holds values alone: with nothing in it to move the focus to, it
 * takes the focus itself, so that the arrow keys scroll it.
 */
export const READING_BODY = { tabIndex: 0, role: 'group', 'aria-label': 'Values' };

/**
 * An item's values as text, for a person who may not change them (story 2.1): `items` is a list of
 * `[label, value]`, and a value nobody has entered says so.
 */
export default function ItemValues({ items }) {
  return <dl className="item-values">{items.map(([label, value]) =>
    <div key={label}><dt>{label}</dt><dd>{value === '' || value === null || value === undefined ? 'Not set' : value}</dd></div>)}
  </dl>;
}
