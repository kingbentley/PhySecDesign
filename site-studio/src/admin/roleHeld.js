// What Administration's controls are given while their administrator has lost the role (SCRUM-274).
// They stay in place and keep focus: a button or choice is marked unavailable, not disabled, and a
// text field is read-only, so its text can still be selected and copied.

const ids = (...list) => list.filter(Boolean).join(' ') || undefined;

/**
 * `reasonId` is the id of the line that says why, or null while the role is held. `button` marks what
 * would send (`held`: unavailable for a reason of its own too), `field` a text field and `choice` a
 * select, checkbox or radio, each keeping what describes it already. What a press or an edit does is
 * the caller's to stop, by `lost`.
 */
export function roleHeld(reasonId) {
  const lost = reasonId !== null;
  return {
    lost,
    button: ({ held, describedBy } = {}) => ({
      'aria-disabled': lost || held || undefined, 'aria-describedby': ids(describedBy, reasonId), 'data-role-held': lost || undefined,
    }),
    field: (describedBy) => ({ readOnly: lost || undefined, 'aria-describedby': ids(describedBy, reasonId), 'data-role-held': lost || undefined }),
    choice: (describedBy) => ({ 'aria-disabled': lost || undefined, 'aria-describedby': ids(describedBy, reasonId), 'data-role-held': lost || undefined }),
  };
}
