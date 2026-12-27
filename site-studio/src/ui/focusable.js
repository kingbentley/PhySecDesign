// Story 1.21, K26: the one list of elements a Tab can reach inside a dialog, shared by ModalDialog
// and PanelDialog. Replaces the four copies of `FOCUSABLE` (main.jsx, TwoStepRequiredDialog.jsx,
// InvitePanel.jsx, MyAccount.jsx), two of which lacked `select` and `textarea`.

export const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';
