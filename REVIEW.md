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

## Does something late reach the wrong person, or stay after it stopped being true?

An answer can come after its person has signed out, and a read that began earlier can end later. Check whose answer it is after every wait. For each line that stays on the page, ask what makes it untrue and whether that takes it away.

*Found in story 12.1: story 3, F1, F3 and F4.*

## Does a test depend on the speed of the machine?

A lead or a limit of a second or two runs out when the computer is busy, and the test then fails though the code is right. Wait for what must happen, or have the test see that it came too early and set it up again.

*Found in story 12.1: story 4, separate review, finding 2.*

## Does a rule about what a person did know every way of doing it?

A finger's drag gives neither the click nor the key that a mouse or a keyboard gives. Where the code asks whether something was done, typed or left, go through a drag by finger, keys alone, a paste and a dropped file, and what is lost when one is not counted.

*Found in story 2.2: story 9, whole-story review, F1.*

## Does a number field know its own value when it comes back changed?

The page rounds, limits or works out what was typed, and the field may take the result for someone else's value, or its own old text for something already sent. Try all of these at once, not one in each round: more decimals than are kept, the last digit taken off again, the shown text typed again, a field left untouched, and someone else's value arriving while the field is in use.

*Found in story 2.2: story 8, separate review, M1; story 9, separate review, L1, and second review.*

## Did a warning in the ticket get an answer, or only a number?

A ticket's Notes may say that something could be a problem from a certain point on, and ask for a figure to be recorded. The figure alone settles nothing: ask what it means against the warning, and who judged it. For data taken in from outside, read its start, middle and end yourself, and ask whether a public repository should hold it: names, addresses and numbers of real people have shapes that a rule can miss.

*Found in story 12.2: whole-story review, the end of the list of common passwords.*

## Does the table of states say what comes late, twice or never?

Where a page or the server keeps state over several requests, look for a table of its states and events, in a module without React; ask for one where it is missing. Then question the table itself, as random orders only repeat what it says. For each request, are "sent" and "answered" two events, and what may happen in between: a sign-out, a sign-in of the same or another account, a second press? The same for "taken in" and "drawn on the page": can a press or a key come between them, and can the two be one step instead? For each cell, what does the person at the page see, and whose work is it? Can every state be left? Does each field mean the same in every state, for every reader? A case that needs another meaning gets a field of its own.

Where something can be taken away (an entry, a floor, a window), list every place that takes it away and every wait in which that can happen, and say of each what becomes of the work under way and of what the person typed.

*Found in story 2.3: whole-story review, F1, F2 and F5, and the check of their fixes; story 2.4: story 2, first review, F3 to F5, and second review, C1; story 2.5: story 4, "The mixed `held`"; story 2.6: story 3, F1, M1 and M2, and story 5, ruling 38.*

## Can a fault look like a normal state?

Lost records can look like a new installation, a server that stands still like a healthy one, and a change that was taken like one that never came. For each state the code tells apart, ask what else gives the same signs, and what is then offered, printed or sent again. Where two cannot be told apart, the answer must be right for both.

*Found in story 2.21: story 1, F1 and G1; story 2, R1; story 3, second review, G2; story 4, R4-2.*

## Does the advice work for the person who follows it?

Take each line, error text and step of the manual that tells someone what to do, and do it as written: in its order, twice, as a person who is not root, and in each state in which it is shown. Does it undo an earlier step, overwrite the only copy, or leave out what the next start needs? For a promise such as "tries again by itself", look for every way it ends, in the library's source too.

*Found in story 2.21: story 3, F1 and F4; story 4, R4-1 and R4-6, whole-story review, W1, and CodeRabbit's fifth round, 1, 2 and 5.*

## Is "Not checked" a list of what to try first?

Read the end of the result file before the code. Each line that can be tried here, by a test or by hand, is tried by the builder before the part is done, or else by the reviewer before anything else. What stays is what needs something that is not here: another browser, a real phone, an account.

*Found in story 2.6: whole-story review, M1 and L1, both named as not checked by story 4.*
