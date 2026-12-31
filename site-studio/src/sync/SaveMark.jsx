import { ArrowsLeftRight, CheckCircle, CircleNotch, WarningCircle } from '@phosphor-icons/react';
import { CONFLICT, SAVED, SAVING, UNSAVED } from './saveState.js';
import './save-state.css';

/** Each state's label and shape (UX section 6): neither is told by colour alone. */
const LOOKS = {
  [SAVED]: { label: 'Saved', Icon: CheckCircle },
  [SAVING]: { label: 'Saving', Icon: CircleNotch },
  [UNSAVED]: { label: 'Unsaved', Icon: WarningCircle },
  [CONFLICT]: { label: 'Conflict', Icon: ArrowsLeftRight },
};
export const saveStateText = ({ state, count = 0 }) => LOOKS[state].label + (count ? ` ${count}` : '');

/** The save state of an item, or with `count` of the project. */
export default function SaveMark({ state, count, className = '' }) {
  const { Icon } = LOOKS[state];
  return <span className={`ui-chip save-state save-state-${state} ${className}`} data-state={state}>
    <Icon size={14} weight={state === UNSAVED ? 'fill' : 'bold'} aria-hidden="true"/>{saveStateText({ state, count })}
  </span>;
}
