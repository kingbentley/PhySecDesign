# Story 1.6: wording (D-17, ruled 2026-11-26; new lines for review findings 13, 16 and 27; `account_password_changed` dropped and `account_changed` reworded by the ruling after the verification read)

Exact text for every screen part, message and refusal this story adds or changes. ‹…› marks a value filled in. Text reused unchanged is marked (reused) with its source. A builder adds no other text; anything missing is raised, not invented. No message repeats what was typed (AD-22).

## Refusals (`shared/refusal.ts`)

| Code | Status | Message |
|---|---|---|
| `account_password_wrong` | 403 | That password is not correct. |
| `account_changed` | 409 | This page was showing a different account from the one now signed in. Nothing was changed. |

Reused: `not_signed_in` ("Sign in to do this."), `origin_refused`, `invalid_input` (field `name`, `currentPassword` or `newPassword`), `signin_wait` (composed on the page as "Too many attempts. Wait ‹1 minute› before trying again."), `signin_busy`, `updating`.

## Account menu

- Load failure (replaces story 1.5's `MY_ACCOUNT_NOT_LOADED`): "My account could not be loaded. Check the connection and try again."
- Sign out with pending input (CA-48): heading "Sign out and remove your unsaved change?"; text "Your name change on My account has not been saved. Signing out removes it from this browser."; buttons "Sign out and remove it", "Cancel"
- Sign out not confirmed: "You are still signed in. Try again." (reused, `SIGN_OUT_NOT_CONFIRMED`)

## My account (S-29)

- Dialog heading "My account" (reused); close button "Close" (reused). Sections in this order:
- Load failure: "My account could not be loaded. Check the connection and try again." Button "Try again" (replaces "Two-step verification could not be loaded…" as the dialog's failure text)

### Profile

- Section heading "Profile"
- Field "Name", hint "1 to 80 characters."; read-only line "Email: ‹email›" with "Ask an administrator to change your email."
- Button "Save name"; while sending "Saving…"; after saving "Name saved."
- Unsaved state: "Not saved yet." beside the field, with button "Discard change"
- Field check: "Enter your name, 1 to 80 characters." (reused, `ACCEPT_FIELD_MESSAGES.name`)

### Password

- Section heading "Password"; text "Changing your password signs you out everywhere else."
- Fields "Current password" (`autocomplete="current-password"`), "New password" (`autocomplete="new-password"`) with the live rule list of story 1.4's invitation page (reused: its labels and "Met" / "Not yet met"), "New password again" (`autocomplete="new-password"`)
- Button "Change password"; while sending "Changing…"
- After success: "Password changed. You were signed out of ‹n› other sessions." (n = 0: "Password changed.") (n = 1: "Password changed. You were signed out of 1 other session.")
- Field checks: "Enter your current password." ; "Use 12 to 128 characters." (reused) ; "The password must not be the same as your email." (reused) ; "The two passwords do not match." (reused)
- Refusal: `account_password_wrong`'s message, shown by "Current password"; a second change in flight answers `not_signed_in` and shows the renewed-meanwhile line (E1)
- No answer within the timeout: "The change may have been made. If your current password no longer works, sign in with the new one."

### Two-step verification (story 1.5's text unchanged, plus)

- Pending labels (deferred from story 1.5): "Continue" → "Checking…"; "Turn on" → "Turning on…"; "Make fresh codes" → "Making codes…"; "Turn off" → "Turning off…"
- On, `key_mismatch`, 0 recovery codes left (deferred from story 1.5): "No recovery codes left. You can make a fresh set once the deployment key matches again." (replaces "No recovery codes left. Make a fresh set so you can still sign in if you lose your phone." only under a mismatch)

### Where you're signed in

- Section heading "Where you're signed in"
- "Last used" means the session's last counted use (where it last acted, D-4); no label says "last seen".
- Each session: line 1 the device ("‹browser› on ‹system›"; none recorded: "Unknown device"); line 2 "Last used ‹local date and time›" (story 1.4's expiry format); line 3 the address ("Address ‹address›"; none: "Address not known"), then " · ‹city›, ‹country name›" or " · ‹country name›" where known
- Current session: chip "This device" (a filled dot shape and the label, standing rule 3), its line 2 "Last used now" when within the last minute
- Device words: browsers "Edge", "Opera", "Firefox", "Samsung Internet", "Chrome", "Safari", else "Unknown browser"; systems "Windows", "macOS", "iPhone", "iPad", "Android", "ChromeOS", "Linux", else "unknown system"; joined "‹browser› on ‹system›"
- Button "Sign out everywhere else" (shown when another session is listed); while sending "Signing out…"; after: "Signed out of ‹n› other sessions." (n = 1: "Signed out of 1 other session.")
- Only this session: "You are signed in only on this device."

## Sign in again in place (S-26 in a dialog)

- Dialog heading "Your session has ended"; text "Sign in again to carry on. What you were doing is kept on this page."
- Then the sign-in page's forms and texts unchanged (reused: email, password, "Sign in", the second step, "Use a recovery code", "Back to sign in", every refusal), without the page's own heading and title
- Link-style button "Sign out" (a deliberate sign-out; D-14's warning applies); not confirmed: "You are still signed in. Try again." (reused, `SIGN_OUT_NOT_CONFIRMED`)
- The read after a sign-in in the dialog cannot be checked: the sign-in page's own "Sign-in cannot be checked" text and its "Try again" button (reused, unchanged), inside the dialog
- The dialog's form cannot be loaded (the chunk failed): "The sign-in form could not be loaded. Check the connection and try again." Button "Try again"
- Signed in as another account: no message; the page reloads as that account

## A refused request while still signed in (E1, finding 16)

- By the form: "That did not go through because your session was renewed meanwhile. Try again."

## Pending input offered again (CA-20)

- Notice under the header: "A change to your name was not saved." Buttons "Review" (opens My account with the value in the Name field and "Not saved yet.") and "Discard"

## Cross-tab, use ping

No text: they are not shown.
