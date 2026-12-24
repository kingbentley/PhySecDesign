// A fixture for tests/route-class-build.test.mjs (story 1.19, build 8; D-13): typechecked only by its own tsconfig
// (tsconfig.draft-change-route.json), outside every project tsconfig's `include`, so the build and `npm run typecheck`
// never see it. The first draft change carries the shared operation identifier and typechecks; the second has none,
// and the typecheck must fail on it, and on it alone.
import { z } from "zod";
import { operationIdField } from "../../shared/accessTokens";
import { declareRoute, draftAccountField } from "../../shared/routes";

export const withIdentifier = declareRoute({
  id: "withIdentifier",
  method: "POST",
  path: "/api/v1/with-identifier",
  input: z.object({ projectId: z.string(), accountId: draftAccountField, operationId: operationIdField }).strict(),
  reply: z.object({}).strict(),
  summary: "A draft change with the operation identifier.",
  class: "draftChange",
  projectField: "projectId",
  bindsAccount: true,
  countsAsUse: false,
});

export const withoutIdentifier = declareRoute({ // NO OPERATION ID
  id: "withoutIdentifier",
  method: "POST",
  path: "/api/v1/without-identifier",
  input: z.object({ projectId: z.string(), accountId: draftAccountField }).strict(),
  reply: z.object({}).strict(),
  summary: "The same draft change without it.",
  class: "draftChange",
  projectField: "projectId",
  bindsAccount: true,
  countsAsUse: false,
});
