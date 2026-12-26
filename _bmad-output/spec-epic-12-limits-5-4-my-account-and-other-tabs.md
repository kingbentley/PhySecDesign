---
title: "SCRUM-294, SCRUM-297: My account and other tabs"
ticket: ""
status: built
interactive: false
review: high
review_model: opus
baseline_revision: "402f26a461a5573b63fdd0c637b0b35bc35c964b"
---

## Requirements

- REQ-01: When a tab makes fresh recovery codes, or turns two-step verification off, it tells the other tabs with a new kind of message, `recovery-codes-ended`. A message still carries its kind and nothing else, and this kind starts no session read (`src/sessionChannel.js`; the listener in `src/main.jsx` gets only the two session kinds).
- REQ-02: A view showing recovery codes (`RecoveryCodes`, wherever it is drawn) that gets the message reads the session once. Signed in as the account the codes belong to: an alert above the codes says "These recovery codes no longer work. They were replaced, or two-step verification was turned off, in another tab." Another account: nothing, as the codes shown may still work. Not checked, or signed out: "These recovery codes may no longer work." with the same second sentence in a form that is true ("They may have been replaced, or two-step verification turned off, in another tab."). The read changes no session state of the page. The codes stay on screen, focus does not move, and the closing button reads "Done" once the alert says the codes no longer work, and the paragraph telling the person to keep them is left out.
- REQ-03: The tab that made the change never shows the alert for its own codes.
- REQ-04: In `src/account/twoStepClient.js`, a reply that arrived is never answered with the network message. An unknown refusal below 500, and a start whose success is malformed: `REFUSALS.internal_error`'s message. A malformed success, or an unknown refusal of 500 or more, of a change (confirm, fresh codes, turn off): `may_have_been_saved` as that action already words it (`mayBeOn`, `mayHaveFreshCodes`, and turn off's), with the same outcome kind, so the page looks again as it does today for that refusal. No reply at all keeps the network message.
- REQ-05: A completed accept on the invitation page posts `session-changed` to the other tabs, once, as soon as the accept is confirmed. An accept that failed or is not known posts nothing.

- REQ-06: A change with no known outcome (`may_have_been_saved`, a server fault, a lost reply) posts `recovery-codes-may-have-ended`, for which the other tabs say "may no longer work" at most.
- REQ-07: A tab that is hidden when the message comes reads the session then, so that the message is judged by whose session it was, and speaks once it is visible, so that a screen reader can hear it.
- REQ-08: An accept answered with a success that cannot be read posts `session-changed` too, as its cookie may be stored.

## Rulings

- 2026-12-26 (Claude, accepted on the product owner's instruction), after the review: REQ-06 to REQ-08 were added, REQ-02's button reads "Done", because My account's header already has a "Close" that does something else, and a signed-out answer says "may no longer work", because the same account can sign in again in place with the codes still shown.

## Left

- Two tabs of one account that make codes within one round trip of each other can be told wrongly, or not at all: a message is not ordered against the other tab's reply.
- The name, password and "Sign out everywhere else" forms of My account (`src/account/accountClient.js`) still call a reply they do not understand a network failure.

## Verification

- Unit tests of the message kinds and of each outcome; browser tests with two tabs, and with another account in the second.

- 2026-12-26 (Claude, accepted on the product owner's instruction), after the separate review: fresh recovery codes with no known outcome, a lost reply too, say that new codes may have been made and the old ones may no longer work, in the tab that asked as in the others. This narrows REQ-04's "no reply at all keeps the network message" to the other two changes.
