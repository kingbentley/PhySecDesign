// SCRUM-308: a read can take long enough for the person to move on, so after it focus is moved only
// from where the page left it: on `holder`, the element that held it meanwhile, or on the body, where
// it falls when that element goes.
export function focusStayed(holder) {
  const active = document.activeElement;
  return !active || active === document.body || active === holder;
}
