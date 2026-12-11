# Story 1.15: wording (frozen 2026-12-10; Claude's text, sent to Kevin and accepted as drafted, D-18 ruled (a) by Kevin, 2026-12-10)

Exact text for everything new a person sees in Settings, on the projects list, in the activity log and in refusals. ‹…› marks a value filled in. A builder adds no other text; anything missing is raised, not invented. No message repeats an entered value (AD-22); a key is never shown, only its last 4 characters. Style follows `shared/refusal.ts` and stories 1.10 to 1.14's wording files: plain sentences, British English. Times as story 1.10's wording (`en-GB` parts, the viewer's time zone).

## Refusals

| Code | Status | Text | Decision |
|---|---|---|---|
| `settings_changed` (new) | 409 | These settings were changed by someone else since you opened them. Reload to see them. Nothing was changed. | D-12 |

Reused, text unchanged: `administrator_only` (a standard user's settings read or save; a standard user's create while the setting is off), `invalid_input` (a value out of bounds, D-13), `deployment_key_missing`, `deployment_key_mismatch` (story 1.5's words), `account_changed`, `not_signed_in`, `access_changed`, `updating`, `internal_error`.

## Left-hand list (spec 6)

| Where | Text | Decision |
|---|---|---|
| Items, in order | Users; Projects; Settings; Activity | D-14 |

## The page (`/administration/settings`, spec 6)

| Where | Text | Decision |
|---|---|---|
| Browser tab title | Administration · Site Survey Design (story 1.10's, unchanged) | D-14 |
| Section heading | Settings | D-14 |
| Lead | Each group saves on its own. Changes are recorded in Activity. | D-14 |
| While reading | Loading settings… | D-14 |
| Read failed (text; button) | Settings could not be loaded. Check the connection and try again.; Try again | D-14 |
| Group headings, in order | Installation; Sign-in; Maps | D-14 |
| Save button (each group but Maps) | Save | D-14 |
| While saving | Saving… | D-14 |
| Saved, with changes (status) | Saved. ‹one sentence per change, below, in the group's field order›. The Maps group uses the same form: "Saved. Google Maps key removed." | D-14 |
| Saved, nothing changed (status) | Nothing changed. | D-14 |
| Not saved, someone else saved (status; button) | Not saved: these settings were changed by someone else since you opened them.; Reload | D-12 |
| No answer to a save (status; button) | Not known whether this was saved: there was no answer. Reload to check before saving again.; Reload | D-12 |
| Reload failed (status) | Settings could not be loaded. Check the connection and try again. (the read's failure line, under the group) | D-12 |
| Not saved, an unknown refusal | treated as no answer (the line above) | D-12 |
| Not saved, other refusal (status) | Not saved: ‹the refusal's message› | D-14 |

### Installation

| Where | Text | Decision |
|---|---|---|
| Name label; hint | Installation name; Shown on the sign-in page and in links people receive. | D-3 |
| Name out of bounds | Enter a name of 1 to 80 characters. | D-13 |
| Address label; hint | Public address; Invitation and reset links start with this address. Links already copied keep the address they were made with. | D-3, D-4 |
| Address not valid | Enter an address such as https://survey.example.com, with no path. It must start with https://, except for localhost. | D-4, D-13 |
| Stored `http:` address on a non-loopback host (note under the field) | This address starts with http://, so links sent from it are not encrypted. Change it to the https:// address people use. | D-4 |
| Change sentence: name | Installation name changed from ‹old› to ‹new›. | D-14 |
| Change sentence: address | Public address changed from ‹old› to ‹new›. | D-14 |

### Sign-in

| Where | Text | Decision |
|---|---|---|
| Period label; hint | Sign out after this long without use; From 15 minutes to 30 days. Applies to everyone at their next request. | D-5 |
| Period unit choices | minutes; hours; days | D-5 |
| Period out of bounds | Enter a period from 15 minutes to 30 days, in whole minutes, hours or days. | D-5, D-13 |
| Invitation label; hint | Invitations last; From 1 to 30 days. Applies to invitations issued after you save. | D-6 |
| Invitation unit (after the field) | days | D-6 |
| Invitation out of bounds | Enter a whole number of days from 1 to 30. | D-6, D-13 |
| Creation label (a checkbox) | Standard users may create projects | D-7 |
| Creation hint | A standard user who creates a project becomes its Editor. Only administrators add members. Turning this off leaves existing projects and members as they are. | D-8 |
| Change sentence: period | Session period changed from ‹duration› to ‹duration›. | D-14 |
| Change sentence: invitation life | Invitation life changed from ‹n› days to ‹n› days. | D-14 |
| Change sentence: creation on; off | Standard users may now create projects.; Standard users may no longer create projects. | D-14 |

‹duration›: the value in the largest unit that divides it exactly, "1 minute" / "‹n› minutes", "1 hour" / "‹n› hours", "1 day" / "‹n› days" (D-5); `en-GB` grouping for numbers of 1,000 or more. "1 day" also reads "1 day" in "Invitation life changed from 1 day to 7 days." (the singular applies there too).

### Maps

| Where | Text | Decision |
|---|---|---|
| Group lead | OpenStreetMap and USGS imagery need no key. A Google Maps key lets members use Google's street and satellite maps. | D-9 |
| Notice beside the key (CA-37; status language: an information icon and the label "Visible to signed-in users") | Visible to signed-in users: this key is sent to the browsers of signed-in users so they can load Google maps, so anyone signed in can read it. Restrict it in Google Cloud to this installation's public address. | D-9, D-18 |
| Key state, none | No Google Maps key is saved. | D-10 |
| Key state, saved | Saved key ending in ‹last4›, saved by ‹name› on ‹date and time›. (‹date and time› as story 1.10's wording) | D-10 |
| Key field label; hint | Google Maps key; Paste a Maps JavaScript API key. It is stored encrypted and never shown again in full. | D-9 |
| Key out of bounds (after trimming) | Enter a key of 20 to 200 characters with no spaces. | D-9, D-13 |
| Buttons | Save key (none saved); Replace key (one saved); Remove key | D-9 |
| Remove confirmation (dialog: heading; text; buttons) | Remove the Google Maps key?; Members will no longer be offered Google maps once keys are delivered to browsers. You can save a key again later.; Remove key; Keep it | D-9 |
| Change sentence: saved; replaced; removed | Google Maps key saved.; Google Maps key replaced.; Google Maps key removed. | D-14 |
| Deployment key missing or not matching | the refusal's message, after "Not saved:" | D-9 |

## Projects list (spec 4)

| Where | Text | Decision |
|---|---|---|
| A standard user's empty list when creation is allowed (chosen by the account's role and `canCreate`; an administrator keeps story 1.7's text) | No projects yet. Create one, or ask an administrator to add you to a project. | D-7 |
| A standard user's Create project refused `administrator_only` while the session read still answers a standard user (the setting turned off meanwhile; the form's status; the list is read again, so Create project goes) | Not created: only an administrator can create projects on this installation now. | D-7 |
| A demoted administrator's create refused | story 1.9's D-10 behaviour, unchanged | D-7 |

Create project, its form and its other lines are story 1.7's and story 1.12's, unchanged.

## Activity (spec 1 words them; the spec named writes them)

| Kind | Group | Mark | What | Detail | Written by (spec) |
|---|---|---|---|---|---|
| `setting_changed` | Settings | A | Setting changed | ‹setting name›: from ‹old› to ‹new›. | `SettingsStore` saves (2, 3) |
| `setting_secret_changed` | Settings | A | Secret setting changed | Google Maps key saved. / Google Maps key replaced. / Google Maps key removed. | `SettingsStore` maps save (5) |
| `project_created` (amended) | Projects and members | A only when the creator is an administrator | Project created | Project: ‹project name›. (administrator) / Project: ‹project name›. The creator became its Editor. (standard user) | `createProject` (4) |

‹setting name› and its values: Installation name, ‹name›; Public address, ‹address›; Session period, ‹duration›; Invitation life, ‹n› days ("1 day" for 1); Project creation by standard users, Allowed / Not allowed.

Kind filter: the eighth choice, after Administrator recovery: **Settings**.

Activity's lead (story 1.14's, amended): Sign-ins and changes to accounts, links, projects and settings on this installation, newest first. Entries are never removed. A failed sign-in's count can still rise during its first minute. CSV export: the same What and Detail text; Marks "Administrative change".

## Route summaries (`shared/routes.ts`, specs 1 to 5)

| Route | Summary |
|---|---|
| `settings` | The installation's settings, for a signed-in administrator: each group's values and version, and for each secret only whether one is saved, its last 4 characters, who saved it and when. Changes nothing. |
| `settingsInstallation` | Saves the installation's name and public address, given the group's version; answers the group as stored and what changed. |
| `settingsSignIn` | Saves the session period, the invitation life and whether standard users may create projects, given the group's version; answers the group as stored and what changed. |
| `settingsMaps` | Saves, replaces or removes the Google Maps key, given the group's version; stores it encrypted and answers only its last 4 characters and what changed. |
| `projectCreate` (amended) | Creates a project with the given name, for a signed-in person allowed to create one: an administrator, or a standard user while the installation allows it, who becomes its Editor; answers its identifier and name as stored. Two projects may share a name. |
