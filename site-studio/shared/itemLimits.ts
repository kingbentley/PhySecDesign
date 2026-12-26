// The limits of a project's items that the page's model and the store share (story 2.2; standing rule 6). No import
// here: the package with no server loads this through src/projectModel.js, without the server's rules.

/** The most walls and solid obstructions on one floor. */
export const OBSTRUCTIONS_PER_FLOOR = 100;
/** What they are called together, in a message on that limit. */
export const OBSTRUCTIONS_CALLED = "walls and obstructions";
/** The most characters an obstruction's name has. */
export const OBSTRUCTION_NAME_MAX = 100;
/** From the floor to the top, in metres. */
export const OBSTRUCTION_HEIGHT = { min: 0.1, max: 50 } as const;
/** The most points a drawn line or outline has. */
export const POINTS_MAX = 100;
/** Where the map ends, in degrees: north and south, east and west. */
export const LATITUDE_LIMIT = 85;
export const LONGITUDE_LIMIT = 180;

/** The most cable routes, security zones and survey notes on one floor, and what each are called when there are too many. */
export const ROUTES_PER_FLOOR = 5000;
export const ROUTES_CALLED = "cable routes";
export const ZONES_PER_FLOOR = 100;
export const ZONES_CALLED = "security zones";
export const NOTES_PER_FLOOR = 100;
export const NOTES_CALLED = "survey notes";
/**
 * The limits of their texts and lists, which are the prototype's own. A text is counted as the prototype counts it
 * (`String.length`), so that an exported file never cuts one.
 */
export const ROUTE_NAME_MAX = 100;
export const ROUTE_WAYPOINTS_MAX = 500;
export const CABLE_TYPE_KEYS = ["cat6", "fiber", "security"] as const;
export const SLACK_PERCENT = { min: 0, max: 100 } as const;
export const ZONE_NAME_MAX = 80;
export const ZONE_TYPE_KEYS = ["entrance", "restricted", "parking", "perimeter", "other"] as const;
export const ZONE_LEVEL_KEYS = ["detect", "observe", "recognize", "identify"] as const;
export const ZONE_PERCENT = { min: 0.1, max: 100 } as const;
export const NOTE_TITLE_MAX = 100;
export const NOTE_TEXT_MAX = 5000;
export const MEASUREMENTS_MAX = 12;
export const MEASUREMENT_LABEL_MAX = 80;
export const MEASUREMENT_VALUE = { min: 0, max: 1000000 } as const;
export const MEASUREMENT_UNIT_KEYS = ["m", "cm", "mm", "ft", "in"] as const;
/**
 * A floor's drawing placement (story 2.2): the limits of its texts and numbers are those the prototype takes from a
 * project file (`normalizePlan` in src/projectModel.js). Its texts are counted as the prototype counts them.
 */
export const PLAN_TEXT_MAX = 240;
export const PDF_PAGE_LABEL_MAX = 100;
export const PLAN_SIZE = { min: 0.1, max: 100000 } as const;
export const PLAN_ROTATION = { min: -360, max: 360 } as const;
export const PDF_PAGES_MAX = 10000;
export const PDF_POINTS = { min: 0.01, max: 1000000 } as const;
export const PDF_RASTER_MAX = 10000;
export const PLACEMENTS_CALLED = "drawing placements";
/** A floor's common target height, in metres. */
export const COMMON_TARGET_HEIGHT = { min: 0, max: 10 } as const;

/** A page of a PDF, as far as its name goes. */
export interface NamedPage {
  filename: string;
  pageNumber: number;
  pageLabel: string;
}

/**
 * The plan name that an import gives a drawing, for the page, which gives it, and the store, which records that a name
 * equal to it was read from the file (AD-22): of an image its file name without the extension; of a PDF's page the
 * file's, then the page's own label or "Page N".
 */
export function planName(filename: string, pdf?: NamedPage | null): string {
  if (!pdf) return filename.replace(/\.[^.]+$/, "").slice(0, PLAN_TEXT_MAX);
  const label = pdf.pageLabel && pdf.pageLabel !== String(pdf.pageNumber) ? pdf.pageLabel : `Page ${pdf.pageNumber}`;
  return `${pdf.filename.replace(/\.pdf$/i, "")} · ${label}`.slice(0, PLAN_TEXT_MAX);
}
