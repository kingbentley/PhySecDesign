// Story 1.21, K26: copy text to the clipboard. Replaces the check and `writeText` of InvitePanel,
// ResetLinkPanel and TwoStepSetup. Returns false at once when the browser has no clipboard API, so a
// page can fail in the same handler as today (one render, focus and select inside the click);
// otherwise a promise of true or false. Each page keeps its state, words and fallback.

export function copyText(text) {
  if (!navigator.clipboard?.writeText) return false;
  try {
    return navigator.clipboard.writeText(text).then(() => true, () => false);
  } catch {
    return false;
  }
}
