# Review guide

Questions for whoever reviews a change here, a person or an agent. Each has found real faults that the builder's own review missed. What a tool can check belongs in a test, not here.

## Does a message state an outcome the page does not know?

After a lost reply, a refusal to a repeated request or an ended session, a change may have been saved. The page must not say "not saved" as a fact until it has looked, and must not tell a person to press a control that is gone.

*Found in story 2.1: story 3, F1; story 4, findings 1a, 1b and 4.*

## Does a list of exclusions hide something new?

A test that passes over known faults (axe rules, listed stylesheets, selectors) also passes over new text and controls that match. Check what the change adds against the list, and keep each entry as narrow as the fault it was made for.

*Found in story 2.1: story 4, finding 5.*

## Does a test that says "every" reach each state?

Search results, error states, busy states and windows opened from other windows are easy to miss. Look for conditional parts the test never opens, and for a way it could pass with one missing.

*Found in story 2.1: story 4, finding 2.*
