import { z } from "zod";

// Entered text: a value someone or something typed, wrapped with where it came from (AD-22).
// Reading a project (story 2.1) answers each building's and floor's name in it.

export const ENTERED_TEXT_SOURCES = ["member", "agent", "reviewer_link", "import", "file_name", "pdf_text"] as const;

export const enteredTextSource = z.enum(ENTERED_TEXT_SOURCES);

export const enteredText = z
  .object({
    value: z.string().max(100_000),
    source: enteredTextSource,
    /**
     * Where the value came from: an account, token, reviewer link, file or page reference. Null where it is withheld, which
     * it is from everyone but an Editor of the project, signed in (version 6 story 2.27). `source` is always told.
     */
    ref: z.string().min(1).max(200).nullable(),
  })
  .strict();

export type EnteredTextSource = z.infer<typeof enteredTextSource>;
export type EnteredText = z.infer<typeof enteredText>;
