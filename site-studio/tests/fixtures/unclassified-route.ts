// A fixture for tests/route-class-build.test.mjs (story 1.8, D-5, criterion 11): typechecked only by
// its own tsconfig (tsconfig.unclassified-route.json), outside every project tsconfig's `include`,
// so the build and `npm run typecheck` never see it. The first declaration has a class and
// typechecks; the second has none, and the typecheck must fail on it, and on it alone.
import { z } from "zod";
import { declareRoute } from "../../shared/routes";

export const classified = declareRoute({
  id: "classified",
  method: "GET",
  path: "/api/v1/classified",
  input: z.object({}).strict(),
  reply: z.object({}).strict(),
  summary: "A declaration with a class.",
  class: "public",
});

export const unclassified = declareRoute({ // UNCLASSIFIED
  id: "unclassified",
  method: "GET",
  path: "/api/v1/unclassified",
  input: z.object({}).strict(),
  reply: z.object({}).strict(),
  summary: "The same declaration without a class.",
});
