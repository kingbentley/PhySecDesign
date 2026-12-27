// A drawing imported in a shared project (story 2.2; E01-REQ-37, 39): what of it is saved, and what a floor that has a
// saved placement takes from the file imported again. The image itself stays in the open page (version 6 story 2.9).
import { PDF_PAGE_LABEL_MAX, PLAN_TEXT_MAX, planName } from '../shared/itemLimits.ts';

/** A text read from a file as the project's store takes it: the page cannot ask the person to correct it. */
const kept = (value, max) => value.replace(/[\p{Cc}\p{Cs}]/gu, ' ').slice(0, max).replace(/[\uD800-\uDBFF]$/, '');

/**
 * `plan`, newly read from a file, with its texts as the store takes them. Its name is the one an import gives the file,
 * worked out from those texts as the store works it out (planName), so that a long name is known there as the file's.
 */
export function keptDrawing(plan) {
  const filename = kept(plan.filename, PLAN_TEXT_MAX);
  const sourcePdf = plan.sourcePdf && { ...plan.sourcePdf, filename: kept(plan.sourcePdf.filename, PLAN_TEXT_MAX), pageLabel: kept(plan.sourcePdf.pageLabel, PDF_PAGE_LABEL_MAX) };
  return { ...plan, name: kept(planName(filename, sourcePdf), PLAN_TEXT_MAX), filename, ...(sourcePdf ? { sourcePdf } : {}) };
}

/** Whether two plans name one file, and one page of a PDF. */
export const isSameFile = (plan, other) => plan.filename === other.filename
  && Boolean(plan.sourcePdf) === Boolean(other.sourcePdf) && plan.sourcePdf?.pageNumber === other.sourcePdf?.pageNumber;

/** Whether `drawing` was read from the file that the placement of `plan` names, whose image is not on the page. */
export const isImportedAgain = (plan, drawing) => !plan.url && Boolean(plan.filename) && isSameFile(plan, drawing);

/**
 * `plan`, a saved placement, with the image imported again: `url`, of `size` `{ width, height }` in pixels. All of the
 * placement stays, so nothing is sent, unless the image's proportions differ from the saved ones by more than one pixel of
 * rounding on its shorter side: it then takes the height the image has at the saved width.
 */
export function importedAgain(plan, url, size) {
  const ratio = plan.height / plan.width;
  // One pixel, and the roundoff of the arithmetic, which may put a difference of exactly one just over it.
  const atMost = 1 + Math.max(size.width, size.height) * 1e-9;
  const isAsSaved = size.width >= size.height
    ? Math.abs(size.width * ratio - size.height) <= atMost
    : Math.abs(size.height / ratio - size.width) <= atMost;
  return { ...plan, url, ...(isAsSaved ? {} : { height: plan.width * size.height / size.width }) };
}
