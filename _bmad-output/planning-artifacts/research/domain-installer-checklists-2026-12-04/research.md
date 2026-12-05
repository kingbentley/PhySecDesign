---
title: 'Domain research: installer and commissioning checklists for physical security systems'
type: 'domain'
topic: 'Installation, configuration and commissioning tasks physical-security installers perform, and a starter library of tick-off checklists'
decision: 'What starter checklists the product should ship, who owns checklists, and where the feature fits in the epics (input to a later bmad-correct-course proposal Kevin approves)'
source: 'Native run (bmad-deep-recon, Run mode, headless): 11 researcher digests over two rounds, web evidence retrieved 2026-12-04'
status: complete
preset: 'standard, subagents raised to 7 in round 1 and 4 in round 2'
validation: 'normal'
created: '2026-12-04'
updated: '2026-12-04'
sources: 193
primary_sources: 142
claims_verified: 9
claims_unverified: 2
claims_disputed: 4
claims_note: 'ledger of 15 load-bearing claims in .memlog.md (recon_kit tally); item-level confidence is in the library tables'
---

# Installer and commissioning checklists: what the trade does, and a starter library

**Decision this research serves:** which starter checklists the product should ship for the people who install, configure and commission physical security systems; who should own and edit checklists; and whether the feature belongs in Epic 5, in new stories, or in a new epic. This is research only. It changes no planning document.


## Executive summary

**What to do.**

- **Content:** ship a starter library of 41 checklists (493 check items). It covers access control, door hardware, video, network and cabling, intrusion, intercom, power and enclosures. It also has task checklists for staging, replacement, integration, handover and maintenance.
- **Switch:** put the library behind a company-level switch. An administrator turns starters and country packs on or off, and projects start from what is on.
- **Ownership:** keep the plan's rule that designers (Editors) define what passes. Add a narrow way for technicians to add an *optional* check in the field.
- **Placement:** most of this is edits and new stories in Epic 5. Checks on doors, buses and closets attach in Epic 7, beside the stories that build those objects. Maintenance checklists belong with Epic 6's return visits. No new epic is needed.
- **Timing:** for the proof of concept, ship the device starters, the site-check starters and the library switch. Leave the company's own library editor, bus and closet checks, task lists, the field addition and maintenance until later.

**The three findings that drive it:**

1. **What installers do is concrete and well documented, but the values come from four different authorities.**
   - Physics or protocol: 120 Ω termination at both ends of an RS-485 bus [1].
   - The manufacturer: EOL values of 2 kΩ or 5.6 kΩ [2][3].
   - The code: a sensor-release door's 40 to 48 in "PUSH TO EXIT" button and 30 s unlock [4].
   - The project: retention, pixel density, held-open time.

   The plan's rule that starters carry no application-supplied pass threshold fits. But the library should pass on *suggested* values with their authority and source, for an Editor to accept.
2. **Many checks belong to something other than a device**: a whole RS-485 bus, a door with its reader, lock, contact and REX, a closet, or the monitoring centre. The plan models doors, closets and cable runs but attaches checks only to devices and to project or floor site checks.
3. **Most comparable products keep template authoring with an administrator or design role, and field users complete checklists** [5][6][7][8]. Where versioning is documented, each checklist stays at the template version it came from [7][9]. Commissioning practice does the same: contractors complete checklists, and the commissioning authority writes the tests and witnesses them [10][11].

   The exception is SafetyCulture, which since mid-2025 gives every user of a new organisation template edit rights by default, while warning that template edits risk breaking data [12]. No product read lets field users add single items to a template-based checklist. This supports Kevin's hesitation about handing authoring to installers.

**Biggest caveat.** Evidence is uneven. 142 of the 193 cited sources are primary (standards bodies, government, manufacturers, owner specifications). But 43 of those were read only through search-result summaries, previews or catalogue pages, because the documents would not load.

Some items installers care about came back with no primary source and are marked **U** (unverified) in the library: intercom audio, echo and tamper; voltage drop under load; UPS runtime; anti-passback; and cleaning up test credentials. Code content (US egress locking, UK fire release, CP-01, UK bell cut-off) varies by country and edition. It must ship as optional packs that name their source.

**What is genuinely new against the plan:**

- **Starters for equipment that has none:** FR-7 lists controllers, locks, REX devices, power supplies and recorders, but story 5.7 leaves them on the generic starter.
- **Deeper existing starters:** OSDP, hardening, image verification and analytics.
- **Checks on doors, buses and closets.**
- **Task checklists.**
- **A library above the project, with packs.**
- **Suggested values.**
- **Maintenance.**


## 1. How this was researched

- **Method:** BMAD Deep Recon, Run mode, domain type, run headless from an orchestrating session. Round 1 sent seven researchers, one per area: readers, OSDP and RS-485; door hardware, power and credentials; video; network and cabling; intrusion; cross-cutting systems; and how products handle checklist ownership. Round 2 sent four more to fill gaps: RS-485, Wiegand, OSDP and door codes; cabling and network; intrusion; and handover, maintenance and intercom. Each researcher saw only its brief and used only web evidence retrieved on 2026-12-04. Their digests are in `digests/`. The process log is `.memlog.md`.
- **Validation:** normal. Load-bearing claims were cross-checked between digests where two independent publishers agreed. No separate red-team pass was run.
- **Sources:** 193 cited, 142 of them primary: standards bodies' own pages, government, manufacturer manuals and application notes, and owner specifications. Standards texts (TIA, IEC, UL, NFPA, BS EN) are paywalled and were not read. They are summarised from public pages, and no standard text is reproduced.
- **Confidence marks used in the library:** **H** high (verified or a credible primary source read in full); **M** medium (one credible source, or a primary source read through a search summary); **L** low (weak, dated or disputed); **U** unverified (no source this run: general practice kept so the item is not lost, to be defined by the project); **rule** (a product rule this report proposes, not a sourced claim).

## 2. What the trade actually does: findings by area

### Access control readers and the reader bus

- **OSDP is the recommended reader protocol, and its security depends on how it is commissioned.** SIA, which owns OSDP (IEC 60839-11-5 since 2020, Secure Channel with AES-128) [13], tells installers to use OSDP Verified devices and confirm the certified firmware [14]. It also says to use Secure Channel, with unsecured mode only during initialisation [14], to bench-test reads, LED, buzzer and Secure Channel before mounting [14], and to record addresses, firmware and keys [14].
- **Install mode is a short, deliberate window.** In install mode a reader accepts a published default key so the controller can set its own, and leaves install mode once keyed [15][16]. Vendor procedures show the steps: set the address and baud, enter install mode, pair, and confirm install mode is off with Secure Channel on [17][18]. A paired reader cannot be re-keyed by the system; it must be factory reset first [18][19].
- **Security research shows what goes wrong.** Encryption is optional and can be downgraded; a controller left in install mode hands out the key; default keys are common; and a replacement reader keyed on the production wire exposes the key [20]. The recommendations are to require Secure Channel, keep install mode off except while installing, and treat reader tamper and sudden outages as possible attacks [20].
- **Wiegand is legacy and insecure.** It is unencrypted, and devices placed on the reader wires capture and replay credentials [20][21]. Reader length limits differ by reader and controller (500 ft at 18 AWG for one current reader, 200 to 250 ft at 22 AWG for some controllers) [22][23].
- **RS-485 wiring rules are physics, and well sourced.** Use a daisy chain, 120 Ω cable, and 120 Ω termination at both ends only [1][24]. The limits are 32 unit loads and about 1,200 m (4,000 ft) at low data rates [1]. Receivers need 200 mV, so external bias is wise in noisy places [1]. Sources disagree on grounding: TI advises against a bare ground wire between remote grounds, while Schneider says a common return is needed. Both favour limiting ground current or isolating [1][25]. The A/B labels are reversed between the standard and most transceivers, and between some reader generations [26][22].

### Doors, locks, power and life safety

- **Egress locking is code content that moves between editions.** US model codes allow sensor-release and door-hardware-release locking with specific conditions: a manual button 40 to 48 in high within 5 ft that cuts lock power directly, a 30 s unlock, release on fire alarm until reset, and release on power loss [27][4][28]. Section numbers change between the 2018, 2021 and 2024 IBC [29][30]. One state fire marshal sets monthly and yearly tests [4]. In the UK, BS 7273-4 sets actuation categories for electrically locked escape doors [31].
- **Lock installation errors are mostly settings.** Common errors are the fail mode set wrong on a convertible strike, the wrong voltage, and the wrong gauge for the run [32][33]. Suppression is disputed: one power-supply maker says fit a reverse diode on every lock circuit, but remove it if a large maglock releases slowly. Another source says added suppression on locks with built-in protection delays unlocking, and the maglock maker says its locks are internally suppressed [34][35][36].
- **Held and forced alarms are timing settings that are tested.** A held alarm follows a grant when the door stays open past the shunt time [37][38]; a forced alarm is an opening with no grant [39]. An owner's commissioning form tests REX, held alarm and local sounder [40].
- **Power supplies report their own health.** AC-fail and low-battery relays and a fire-alarm input with per-output disconnect are standard [41][42]. UL 294 has standby power levels that the specification, not the code, chooses [43][44].
- **Credentials:** 125 kHz proximity cards clone trivially [45]. Legacy fallback left on defeats secure cards [46][47].

### Video

- **Image quality is verified against a stated requirement, on recordings, by day and night.** IEC 62676-4:2025 replaced the 2014 DORI levels with seven levels, and sources disagree on how the old map to the new [48][49]. Cameras offer pixel counters for setup [48]. The UK Home Office test kit gives face, plate and colour targets [50]. The UK NSI code requires live, replay and export tested in best and worst light [51].
- **Hardening is a long but stable list** (factory default, signed firmware, unique passwords, limited accounts, HTTPS only, discovery off after enrolment, host firewall, syslog, not exposed to the internet) [52]. It matches CISA's guidance for network devices [53].
- **VMS commissioning has a known order** (storage, cameras, rules, roles, licences) [54]. Its checks include DNS, time, firewall paths, export and video-loss alarms [55][56].

### Network and cabling

- **PoE budgets are checked by class allocation, not typical draw** [57]. A source conflict on class 5 to 8 wattages is noted under contrary evidence.
- **Cabling is certified, not assumed.** Permanent links are tested with permanent-link adapters, not a "golden" patch cord [58][59]. Fibre is inspected before every mating and loss is compared with a calculated budget [60][61][62]. Labels go at both ends with a project scheme under TIA-606 [63][64].
- **Surveillance switches have their own hardening guide:** unused ports off, MAC limiting, 802.1X, two NTP sources [65]. Multicast video needs IGMP snooping with exactly one querier [66].

### Intrusion

- **Commissioning is mostly supervision tests:** bus devices, zones, bell circuit, tampers and paths each report when faulted [67][68]. Panel-specific values (EOL, wire tables, default codes) come from each manual [2][3][67].
- **Monitoring-centre testing has a fixed etiquette:** account on test first, confirm every signal, account off test after [69]. A panel's own communicator test proves only the line [67].
- **Rules split by country:** CP-01 settings in the US [70][71]; grades, transmission categories and confirmation in the UK and EU [72][73][74]; a 20-minute bell cut-off in English council guidance [75].

### Intercom, power, enclosures, handover and maintenance

- **IP intercom commissioning** is registration, call plan, release relay type and time, DTMF code change and release partitioning [76][77][78].
- **Outdoor surge protection:** use shielded cable to a grounded switch, with protectors at building entry and at remote devices [79].
- **Handover is well specified in the UK CCTV code (NSI NCP 104.3).** It requires an acceptance test to an agreed plan, demonstration, training, installer accounts removed, and a defined documentation set [51]. US owner specifications add device-and-port schedules and as-built deadlines [80].
- **Maintenance compares against commissioning.** Each visit compares camera images with the commissioning reference images [51]. The UK services signalling intrusion systems twice a year [81]. EPA guidance retests every six or twelve months against the commissioning baseline [56].

### How products and the trade handle checklist ownership

- Procore and Autodesk keep company or account template libraries authored by administrators, added to projects and adjusted there [5][6][7]. Autodesk numbers template versions and records each checklist's version [7]. Procore's template edits reach only new checklists [9].
- ServiceTitan attaches forms by job type and can block job close until they are done [8][82].
- A commissioning tool ships 171 pre-built templates beside company and project ones [83].
- No product read lets field users add single items to a template-based checklist [6]. SafetyCulture is the counter-example on authoring. Template editors can change structure, which it warns is risky. Organisations created since 2025-07-29 give all users edit-and-delete rights on templates by default [12]. So at least one widely used product leaves authoring open to field users unless an administrator restricts it.
- In commissioning practice the commissioning authority writes the functional tests, contractors complete the prefunctional checklists, and the authority witnesses [10][11][84].

## Glossary

| Term | Meaning here |
|---|---|
| OSDP | Open Supervised Device Protocol: SIA's reader-to-controller protocol over RS-485, IEC 60839-11-5 |
| Secure Channel, SCBK | OSDP's encrypted mode; the Secure Channel Base Key set per reader. SCBK-D is the published default used only in install mode |
| Install mode | A reader state that accepts the default key so the controller can set a unique one |
| OSDP Verified | SIA's conformance testing and listing of OSDP devices |
| Termination, bias | 120 Ω resistors at the two ends of an RS-485 trunk; resistors that hold an idle bus in a known state |
| Unit load | RS-485 measure of a receiver's bus loading; 32 per segment for standard parts (not to be confused with UL, the standards body) |
| EOL, DEOL | End-of-line resistor(s) at the far end of a supervised loop, single or double |
| REX, DPS | Request-to-exit device; door position switch |
| Held, forced | Door open too long after a grant; door opened with no grant |
| Fail-safe, fail-secure | Unlocks on power loss; stays locked on power loss |
| Sensor release, door hardware release | US code arrangements for electrically locking the egress side |
| AHJ | Authority having jurisdiction: whoever enforces the code locally |
| Operational requirement | The stated purpose and required image level for each camera view |
| DORI, pixel density | Detect, observe, recognise, identify levels (IEC 62676-4:2014), measured in pixels per metre; replaced by seven levels in 2025 |
| Permanent link, channel | Fixed cabling between panel and outlet (90 m); the link plus cords (100 m) |
| OLTS, OTDR | Tier 1 light-source and power-meter loss test; Tier 2 reflectometer test |
| ARC, central station | The monitoring centre receiving alarm signals |
| ATS category | EN 50136-1 transmission categories SP1 to SP6 and DP1 to DP4 |
| CP-01 | ANSI/SIA false-alarm reduction standard for control panels |
| Commissioning authority | The party that writes functional tests and witnesses them in building commissioning |


## 3. The starter library

### How to read it

- Each checklist names what it **applies to** (a device type, a door, a bus, a closet, a system or a task), who **ticks** it, and which items a **designer reviews**.
- Each item is phrased as something observable, with the expected result where one exists. Its **phase** is Inst (Installation), Conf (Configuration) or Test (Testing), matching the plan's three groups.
- **Confidence** is H, M, L or U (see section 1), or **rule** for a product rule this report proposes rather than a sourced claim. **Varies by** names what changes the item or its value (country, code edition, manufacturer, project). A dash means no variation was found.
- **Src** cites the source appendix. "(derived)" means arithmetic from a cited rule, not a quoted figure.
- Manufacturer figures in an item (for example "VISTA example: 2 kΩ") are hints for whoever defines the project's check, not values the application should supply (see insight 4 in section 4).
- Items marked **U** are kept because installers commonly do them, but no source was found this run. They should ship as "define for your project", or be dropped.
- An item repeated in two checklists is kept only where the two apply to different things (for example a door and the whole system). Within one object, duplicates were merged.

### Index

**Home** says where each checklist would attach in the current plan: a *device starter* (story 5.7, or story 7.2 for PTZ); a *site check* (story 5.16, project or floor level); a *door*, *bus or run*, or *closet*, which need an attachment point the plan does not have yet (Epic 7 stories 7.4, 7.9 and 7.6); a *task*; or *maintenance* (Epic 6). Section 5.4 says which of these belong in the proof of concept.

| ID | Checklist | Applies to | Home | Items | U items |
|---|---|---|---|---|---|
| A1 | OSDP reader commissioning | each OSDP reader | device starter | 20 | 0 |
| A2 | Wiegand reader (legacy) | each Wiegand reader | device starter | 10 | 0 |
| A3 | Access controller or panel | each controller | device starter | 11 | 2 |
| A4 | RS-485 bus wiring and termination | each bus | bus or run | 13 | 0 |
| A5 | Supervised inputs (end-of-line) | each DPS, REX or monitored input | device starter | 10 | 0 |
| D1 | Electrified lock or strike | each lock | device starter | 12 | 1 |
| D2 | Electrified locking on an egress door (US model codes pack) | each egress-locked door | door | 12 | 0 |
| D3 | Door function test: REX, position switch and end-to-end | each door as a whole | door | 16 | 0 |
| D4 | Access control power supply and battery | each supply | device starter | 12 | 0 |
| D5 | Fire alarm release interface (UK items as a pack) | the doors that release, as a system | site check | 10 | 0 |
| D6 | Credentials and enrolment | each system and credential batch | site check | 9 | 3 |
| V1 | Fixed camera installation and aiming | each fixed camera | device starter | 11 | 3 |
| V2 | Camera configuration | each IP camera | device starter | 8 | 0 |
| V3 | Image verification against the operational requirement | each camera with a stated requirement | device starter | 9 | 0 |
| V4 | Pan/tilt/zoom camera additions | each PTZ camera | device starter (story 7.2) | 10 | 4 |
| V5 | Video analytics commissioning | each camera running analytics | device starter | 10 | 0 |
| V6 | Recorder or VMS commissioning | each recorder or VMS | device starter | 16 | 1 |
| V7 | Recording retention and storage | each recorder, after the retention period | site check, then maintenance | 8 | 1 |
| N1 | PoE switch and power budget | each PoE switch | device starter | 11 | 0 |
| N2 | Security network configuration and remote access | each managed switch or firewall | device starter | 16 | 0 |
| N3 | Bandwidth and uplink | each video network | site check | 8 | 1 |
| N4 | Copper cable installation and certification | each copper link | bus or run | 13 | 0 |
| N5 | Fibre link installation and test | each fibre link | bus or run | 11 | 1 |
| N6 | Labelling, bonding and cabling records | each cabling job | site check | 11 | 0 |
| I1 | Intrusion panel, bus and power | each intrusion panel | device starter | 19 | 1 |
| I2 | Zone wiring and end-of-line supervision | each hardwired zone | device starter | 8 | 0 |
| I3 | Detector placement and walk test | each detection zone | device starter | 14 | 1 |
| I4 | Sounders and tampers | each sounder circuit | device starter | 12 | 2 |
| I5 | Communicator and monitoring-centre signals | each monitored system | site check | 16 | 0 |
| I6 | False-alarm reduction settings (ANSI/SIA CP-01 pack) | each CP-01 panel | device starter | 11 | 0 |
| I7 | Intrusion handover to the user | each intrusion system | site check | 14 | 2 |
| X1 | IP intercom or video door station | each door station | device starter | 17 | 3 |
| X2 | Grounding and surge protection | outdoor runs and head ends | site check | 10 | 1 |
| X3 | Outdoor or exposed enclosure | each exposed device or enclosure | device starter | 8 | 1 |
| X4 | Equipment room or closet readiness | each closet | closet | 10 | 1 |
| X5 | IP device security baseline | every IP endpoint device | device starter | 18 | 0 |
| T1 | Bench staging before site | a batch of devices | task | 8 | 0 |
| T2 | Device removal, replacement or decommissioning | a removed or swapped device | task | 8 | 1 |
| T3 | Integration cause-and-effect | the interactions the design lists | site check | 8 | 0 |
| T4 | System handover | each system or phase | site check | 18 | 0 |
| T5 | Periodic maintenance visit | each maintenance visit | maintenance | 17 | 1 |
| | **Total: 41 checklists** | | | **493** | **31** |

Of the 493 items, 219 are H, 205 M, 36 L, 31 U and 2 rule: 424 (86 percent) are H or M.

Packs that should ship off by default:

- **US model codes egress locking:** D2.
- **UK fire release:** D5 items 8 and 9.
- **ANSI/SIA CP-01:** I6.
- **UK and EU intrusion:** the items marked "(pack)" in I1, I5 and I7, plus the confirmation and bell cut-off items in I3, I4 and I5. The US alternatives in those checklists stay in the base list.
- **US federal buyer:** X5 item 17.

What this adds beyond the examples Kevin gave (OSDP keys, install mode, re-testing, camera and network configuration, panels, 120 Ω termination):

- **Door and egress safety:** the door as one test unit (D3), egress-code locking (D2), fire release (D5) and lock suppression (D1).
- **Hardening and credential risk:** device and switch hardening (X5, N2), legacy credential risk (D6) and Wiegand risk (A2).
- **Video quality:** image verification on recordings by day and night (V3) and retention proved after the period (V7).
- **Intrusion process:** monitoring-centre test etiquette (I5) and false-alarm settings (I6).
- **Cabling and premises:** cable certification and fibre inspection (N4, N5) and closet readiness (X4).
- **Lifecycle tasks:** bench staging (T1), decommissioning and reader re-keying on swap (T2), integration tests (T3), the handover account and credential steps (T4) and maintenance against the commissioning baseline (T5).


### Access control readers, controllers and field wiring

#### A1. OSDP reader commissioning

**Applies to:** every OSDP reader or other peripheral on a controller's reader port, new, moved or replaced. **Ticked by:** installer (items 1 to 6), commissioning technician (7 to 20). **Designer at review:** items 1, 8, 9 and 17.

| ID | Check and expected result | Phase | Confidence | Varies by | Src |
|---|---|---|---|---|---|
| A1.1 | Reader model and controller model and firmware are on SIA's OSDP Verified list; listing recorded | Conf | H | product | [14][85] |
| A1.2 | Reader bench-tested before mounting: card read arrives, LED and buzzer follow the controller, keypad input arrives, Secure Channel negotiates | Test | H | — | [14] |
| A1.3 | RS-485 bus checklist (A4) complete before readers go online | Inst | H | — | [1] |
| A1.4 | A/B wiring checked against the reader's terminal labels (some families reversed A and B between generations) | Inst | H | manufacturer | [22][26] |
| A1.5 | Each reader on the port has a unique address from the address plan, inside the controller's valid range | Conf | H | manufacturer | [14][17][18] |
| A1.6 | Baud rate set to match the controller port; set explicitly, not auto, where several readers share a port | Conf | H | manufacturer | [18] |
| A1.7 | Reader put in install mode by the maker's method before Secure Channel is enabled; install-mode indication observed | Conf | H | manufacturer | [17][86] |
| A1.8 | Reader keyed with a site-unique key, not a default or sample key; on high-security sites, keyed on a short isolated cable before mounting rather than on the production wire | Conf | H | project | [20][14] |
| A1.9 | Controller port set to Secure Channel and to refuse unencrypted readers | Conf | H | manufacturer | [20][87] |
| A1.10 | Install mode off on the controller and the reader once each reader has its key; time recorded | Conf | H | manufacturer | [20][15][16] |
| A1.11 | Controller shows the reader online with Secure Channel active and no "secure channel off" warning | Test | H | manufacturer | [17][18][87] |
| A1.12 | Every reader online with Secure Channel after pairing; any reader that had to be factory reset and re-paired (a rejected key leaves it offline) is recorded | Test | H | manufacturer | [18][19] |
| A1.13 | Valid and invalid credentials at the mounted reader: door event and LED and buzzer feedback match the configured grant and deny | Test | H | project | [14][88] |
| A1.14 | Reader removed from its plate: controller logs a reader tamper | Test | M | manufacturer | [88][22] |
| A1.15 | Bus disconnected at one reader: controller raises an offline alarm within its poll timeout | Test | M | manufacturer | [20] |
| A1.16 | With all readers active, no offline or retry events over the observation period | Test | H | project | [14] |
| A1.17 | Operator agrees that reader tamper and sudden reader outages are alarm events, not nuisance | Conf | M | project | [20] |
| A1.18 | Each reader's address, serial number, firmware, configuration, cabling and location, and each port's address and speed, recorded | Conf | H | project | [14] |
| A1.19 | The Secure Channel key held in the owner's credential store; the project record says only that a key was set (product rule, see insight 3: SIA advises recording keys, and this keeps the value out of the application) | Conf | rule | — | insight 3 |
| A1.20 | Where firmware is updated over OSDP file transfer, before and after versions recorded and Secure Channel reconfirmed | Conf | L | manufacturer | [14][88] |

#### A2. Wiegand reader (legacy)

**Applies to:** retained Wiegand or clock-and-data readers, and converters during a phased move to OSDP. **Ticked by:** installer. **Designer at review:** items 1 and 9.

| ID | Check and expected result | Phase | Confidence | Varies by | Src |
|---|---|---|---|---|---|
| A2.1 | Decision to keep Wiegand recorded with the reason, and the door flagged for an OSDP Secure Channel upgrade (Wiegand is unencrypted; devices on the reader wires can capture and replay credentials) | Conf | H | project | [20][21][14] |
| A2.2 | Run length and gauge within both the reader's and the controller's limits, whichever is shorter (one current reader: 500 ft at 18 AWG; some controllers: 200 to 250 ft at 22 AWG) | Inst | M | manufacturer | [22][23] |
| A2.3 | Multi-conductor cable with overall shield; drain landed at the controller only | Inst | M | manufacturer | [22][25] |
| A2.4 | D0, D1, ground, power, LED, beeper and hold landed per the reader's colour table; unused cores recorded | Inst | H | manufacturer | [22] |
| A2.5 | Reader tamper wired to a supervised controller input | Inst | H | manufacturer | [22][20] |
| A2.6 | Card format and facility code set in the controller to match the cards (for example 26-bit H10301) | Conf | M | card format | [22][89] |
| A2.7 | A card presented: controller logs the expected card number and facility code | Test | M | — | [22][89] |
| A2.8 | Grant and deny: LED and beeper follow the controller lines | Test | M | controller | [22] |
| A2.9 | Reader removed from its plate: tamper alarm logged | Test | H | manufacturer | [22] |
| A2.10 | Where the cores will later carry OSDP, cable tested with an OSDP cable tester (Wiegand cable may not meet RS-485 twisted-pair needs) | Test | H | — | [14][22] |

#### A3. Access controller or panel

**Applies to:** every intelligent controller, panel or interface board. **Ticked by:** installer (physical items), commissioning technician (configuration and tests).

| ID | Check and expected result | Phase | Confidence | Varies by | Src |
|---|---|---|---|---|---|
| A3.1 | Firmware at the planned version, and the OSDP Verified version where OSDP is used | Conf | M | manufacturer | [14] |
| A3.2 | IP device baseline (X5) complete, including the factory login changed | Conf | M | manufacturer | [90][52] |
| A3.3 | IP settings and host connection per the network plan; host shows the controller online | Conf | U | project | — |
| A3.4 | Configuration downloaded; doors, readers, inputs and outputs appear with the planned names and addresses | Conf | U | manufacturer | — |
| A3.5 | Each input set supervised or unsupervised to match its wiring, with matching EOL values (A5) | Conf | M | manufacturer | [91] |
| A3.6 | Controller clock synchronised and matching the host | Conf | M | project | [55] |
| A3.7 | Downstream RS-485 bus wired and terminated (A4) | Inst | H | manufacturer | [1] |
| A3.8 | Power supply and battery sized for the readers and locks it feeds (D4) | Inst | M | project, code | [14] |
| A3.9 | Enclosure tamper and AC loss each reported at the host | Test | L | manufacturer | [41] |
| A3.10 | Panel labelled with the doors it serves; serial, firmware, address, port addresses and speeds recorded | Conf | H | project | [14][80] |
| A3.11 | Who programs system and door set-up and who programs cardholders and access levels is agreed and recorded | Conf | H | owner | [80] |

#### A4. RS-485 bus wiring and termination

**Applies to:** every RS-485 bus (OSDP reader buses, controller-to-subpanel buses). This is a check on the bus as a whole, not on one device. **Ticked by:** installer; commissioning technician for items 9 to 13. **Designer at review:** items 1 to 4.

| ID | Check and expected result | Phase | Confidence | Varies by | Src |
|---|---|---|---|---|---|
| A4.1 | Cable is 120 Ω twisted pair, 22 to 24 AWG, or the maker's named cable (one reader maker: four-conductor twisted pair with overall shield) | Inst | H | manufacturer | [1][22][24] |
| A4.2 | Bus laid out as a daisy chain with short stubs; no stars or tees | Inst | H | — | [1][24][92] |
| A4.3 | Total length and longest node-to-node length recorded and within the maker's limits (about 1,200 m / 4,000 ft is the low-rate ceiling; length times bit rate under 10^7 is a conservative check) | Inst | H | manufacturer, baud rate | [1][22] |
| A4.4 | Unit loads counted: 32 per segment for standard transceivers, more for fractional-load parts, less the load taken by bias resistors | Conf | H | transceiver | [1][93] |
| A4.5 | 120 Ω termination at the two physical ends of the trunk only; termination off at every middle device (some makers terminate only above a set length) | Inst | H | manufacturer | [1][22][24][94] |
| A4.6 | Failsafe bias fitted where the controller or transceiver maker specifies (often built into the controller port; one source advises bias at both ends on long buses), and not added at every device | Conf | M | manufacturer | [1][95][96] |
| A4.7 | Shield or drain landed at one end only, normally the controller, and insulated at the device end | Inst | M | manufacturer, site earthing | [25] |
| A4.8 | Signal common run to every node that has a common terminal, never using the shield as the common; nodes on separate buildings or supplies isolated rather than joined by a bare ground wire | Inst | M | manufacturer, project | [1][25] |
| A4.9 | Power off, all devices connected: resistance across A and B at the controller about 60 Ω (two 120 Ω terminators in parallel); about 120 Ω means one end is missing; much lower means extra terminators | Test | M | bias network (lowers the reading) | (derived from [1]) |
| A4.10 | Power on, bus idle: A-B differential above 200 mV in the failsafe direction where bias is fitted | Test | H | manufacturer | [1] |
| A4.11 | A/B polarity consistent at every device against its own labels | Test | H | manufacturer | [22][26][97] |
| A4.12 | Existing cable reused for the bus tested with an RS-485 or OSDP cable tester, result recorded | Test | H | — | [14] |
| A4.13 | With the whole bus running, no communication drops or retries over the observation period | Test | H | project | [14] |

#### A5. Supervised inputs (end-of-line)

**Applies to:** door position switches, request-to-exit devices and other monitored contacts on access controller inputs. Intrusion zones use I2. **Ticked by:** installer (wiring), commissioning technician (state tests).

| ID | Check and expected result | Phase | Confidence | Varies by | Src |
|---|---|---|---|---|---|
| A5.1 | Supervised inputs and their EOL scheme and values match the design's input schedule and what the controller expects (one controller family: two 1 kΩ 1% resistors) | Conf | M | manufacturer, project | [91] |
| A5.2 | EOL resistors fitted at the device end, not at the controller | Inst | M | manufacturer | [91] |
| A5.3 | Resistors in the series and parallel positions that controller's own diagram shows | Inst | M | manufacturer | [98] |
| A5.4 | Input set to supervised with matching values in the controller or host | Conf | M | manufacturer | [91] |
| A5.5 | Door closed or REX idle: input normal | Test | M | — | [91] |
| A5.6 | Door opened or REX active: input active, not trouble | Test | M | — | [91] |
| A5.7 | Loop cut: open-circuit trouble, distinct from alarm | Test | M | — | [91][98] |
| A5.8 | Loop shorted at the device: short-circuit trouble | Test | M | — | [91][98] |
| A5.9 | Ground-fault and foreign-voltage reporting checked where the controller supports it | Test | L | manufacturer | [91] |
| A5.10 | Each input's EOL values and state-test results recorded | Test | M | project | [91] |


### Doors, locking, power and credentials

#### D1. Electrified lock or strike

**Applies to:** every electric strike, electrified mortise or cylindrical lock, solenoid lock or electrified exit device. **Ticked by:** installer; commissioning technician for the tests.

| ID | Check and expected result | Phase | Confidence | Varies by | Src |
|---|---|---|---|---|---|
| D1.1 | Required fail mode taken from the door schedule, and the device physically set to it (selector pins, screw or jumper) before mounting; many strikes are field-convertible | Inst | M | project, manufacturer | [32] |
| D1.2 | Voltage setting matches the supply before first power-up; a device set for 12 V never given 24 V | Inst | M | manufacturer | [33] |
| D1.3 | Rated current at the chosen voltage recorded for the power budget | Inst | M | manufacturer | [33][99] |
| D1.4 | Cable gauge chosen from the maker's round-trip distance table; run length and gauge recorded | Inst | M | manufacturer | [32] |
| D1.5 | Built-in suppression checked on the datasheet and recorded (yes, no or unknown) | Conf | M | manufacturer | [34][35][36] |
| D1.6 | Where there is no built-in suppression on a DC lock, a reverse diode (general-purpose power diode) fitted at the lock, or after the relay in retrofits; an MOV, where specified, as close to the lock as possible | Inst | M | manufacturer | [34][35][36] |
| D1.7 | After any suppression is fitted, the lock releases promptly (added suppression can delay release on locks that have their own) | Test | M | manufacturer | [35][36] |
| D1.8 | Voltage at the lock terminals while energised within the maker's range | Test | L | manufacturer | [32] |
| D1.9 | Door closes and latches without binding, with and without light pressure on the door | Inst | U | manufacturer | — |
| D1.10 | Lock or latch monitoring switch, where fitted, changes state in the software | Test | M | manufacturer | [100] |
| D1.11 | Power removed: lock goes to its scheduled fail state (fail-safe free; fail-secure locked outside, free egress inside) | Test | M | code, project | [4][32] |
| D1.12 | Lock cycled from the controller ten times: no relay chatter or controller resets | Test | L | — | [35] |

#### D2. Electrified locking on an egress door (US model codes)

**Applies to:** a maglock or any electrified lock that holds the egress side locked. A country pack: US model codes (IBC, NFPA 101). Section numbers move between editions, so each check names the function and the edition is looked up. **Ticked by:** designer at review (items 1 to 3), installer, commissioning technician; the authority having jurisdiction accepts.

| ID | Check and expected result | Phase | Confidence | Varies by | Src |
|---|---|---|---|---|---|
| D2.1 | Adopted code edition and the section permitting this arrangement identified, and confirmed with the authority (sensor release is IBC 1010.1.9.9 in 2018, 1010.2.12 in 2021, 1010.2.11 in 2024) | Conf | M | jurisdiction, edition | [29][30][101] |
| D2.2 | The arrangement is permitted for the occupancy (not IBC Group H) | Conf | H | code, occupancy | [27] |
| D2.3 | Locking units listed to UL 294 (or UL 1034) where the section requires it | Inst | H | edition, country | [4][29][28] |
| D2.4 | Sensor release: walking towards the door, the lock releases before the person reaches it | Test | H | code | [27][4][28] |
| D2.5 | Manual release on the egress side, 40 to 48 in above the floor, within 5 ft of the door, marked "PUSH TO EXIT" | Inst | H | jurisdiction, edition | [4][28] |
| D2.6 | With the sensor covered, pressing the release cuts lock power directly (not only through the controller) and the door stays unlocked at least 30 s | Test | H | jurisdiction | [27][4][28] |
| D2.7 | Door hardware release alternative: a switch in the lever or panic bar cuts lock power on the opening action | Test | H | code | [27] |
| D2.8 | Fire alarm or sprinkler activation (where provided) unlocks the door until the fire system is reset | Test | H | jurisdiction | [4][28] |
| D2.9 | Power removed from the sensor, then from the lock: the door unlocks each time | Test | H | code | [4][28] |
| D2.10 | Stair doors: re-entry from the stair side works as the code requires; elevator lobby doors meet their own conditions | Test | L | code, edition | [28] |
| D2.11 | Maglock wired with correct polarity (it will not hold if reversed); armature aligned within the maker's tolerance; bond sensor reports secure and not secure | Inst | M | manufacturer | [34][100] |
| D2.12 | Owner told the testing duty: release functions monthly, fire interface and power-loss release yearly (Minnesota example), with record forms | Test | H | jurisdiction | [4] |

#### D3. Door function test: REX, position switch and end-to-end

**Applies to:** every access-controlled door (the door as a whole, with its reader, lock, position switch and REX), at commissioning and after any change to its components. **Ticked by:** installer (items 1 to 4), commissioning technician, with a second person at the head end where needed.

| ID | Check and expected result | Phase | Confidence | Varies by | Src |
|---|---|---|---|---|---|
| D3.1 | REX type from the door schedule (motion sensor, button, exit-device switch) and whether it must also cut lock power (required on sensor-release doors) | Conf | H | code, project | [27][4] |
| D3.2 | Motion REX aimed and masked to cover only the egress approach; a hand or object through the door gap does not trigger it | Inst | L | manufacturer | [102] |
| D3.3 | REX and DPS inputs wired as supervised inputs (A5), with input sense matching the wiring | Conf | M | manufacturer | [103][91] |
| D3.4 | Door-forced shunt time, where used, set per door and recorded (some controllers default to 0, meaning off) | Conf | H | manufacturer | [104] |
| D3.5 | Valid test credential: reader shows grant, lock releases, "access granted" event with the right door, time and cardholder at the head end | Test | M | manufacturer | [40][103] |
| D3.6 | Door opened within the unlock time: DPS reports open promptly, no forced alarm | Test | M | — | [40][39] |
| D3.7 | Door closed: lock re-secures and DPS reports closed | Test | M | — | [40] |
| D3.8 | Door held past the held-open time: local pre-alarm where configured, then held-open alarm at the head end, timed against the setting | Test | H | project | [37][38][40] |
| D3.9 | Door opened without a grant: forced-door alarm at the head end | Test | M | — | [39] |
| D3.10 | Exit through the REX: no forced alarm, and no held alarm if the door closes within the shunt time | Test | M | — | [40] |
| D3.11 | Standing at the door does not keep forced alarms shunted indefinitely; REX hold time recorded | Test | L | manufacturer | [102] |
| D3.12 | On a maglock, bond sensor and DPS together tell "closed but not locked" from "secure" | Test | M | manufacturer | [100] |
| D3.13 | Invalid credential: deny indication, lock stays locked, "access denied" logged | Test | M | manufacturer | [14] |
| D3.14 | Fire alarm interface operated: door releases; on reset, returns to normal | Test | H | jurisdiction | [4] |
| D3.15 | Results checked first at the door, then on each client, app or cloud path separately | Test | M | — | [103] |
| D3.16 | Unlock, held-open and forced-shunt times recorded and matching the approved requirement, not values chosen to silence alarms | Conf | M | project | [38][104][103] |

#### D4. Access control power supply and battery

**Applies to:** every lock and controller power supply. **Ticked by:** installer; commissioning technician.

| ID | Check and expected result | Phase | Confidence | Varies by | Src |
|---|---|---|---|---|---|
| D4.1 | Rated currents of every load on each output summed and within the supply rating | Conf | M | manufacturer | [33][99][14] |
| D4.2 | Output voltage set to match the locks before loads are connected; measured with no load and with every lock energised | Inst | M | manufacturer | [33][99] |
| D4.3 | Battery voltage matches the output setting | Inst | M | manufacturer | [99] |
| D4.4 | Battery sized from the maker's worksheet for the required standby time; Ah and time recorded | Conf | M | project | [99] |
| D4.5 | Required UL 294 standby power level recorded from the specification (codes do not fix one; levels were revised in 2019, so check the current ones) | Conf | M | project, jurisdiction | [43][44] |
| D4.6 | Large batteries in a separate enclosure where the maker requires | Inst | M | manufacturer | [99] |
| D4.7 | AC-fail, low-battery and battery-presence contacts wired to supervised inputs | Inst | M | manufacturer | [41] |
| D4.8 | AC-fail reporting delay set per project (one model: within 1 minute, up to 6 hours by jumper) | Conf | M | manufacturer, project | [41] |
| D4.9 | AC removed: AC-fail alarm reaches the controller within the delay, locks hold their state on battery; restored: restoral reported | Test | M | manufacturer | [41] |
| D4.10 | Battery disconnected or run down: low-battery or battery-fail alarm reported | Test | M | manufacturer | [41] |
| D4.11 | Suppression present on lock outputs (built into some lock boards) or at the locks | Inst | M | manufacturer | [35] |
| D4.12 | Outputs labelled with the doors they serve; battery install date labelled | Inst | H | owner specification | [56][80] |

#### D5. Fire alarm release interface

**Applies to:** every door whose locks must release on fire alarm (a system checklist across those doors). **Ticked by:** designer at review (items 1, 2 and 8); installer; fire alarm contractor with the commissioning technician.

| ID | Check and expected result | Phase | Confidence | Varies by | Src |
|---|---|---|---|---|---|
| D5.1 | Doors that must release on fire alarm listed with the code or authority basis for each | Conf | H | jurisdiction | [4][29] |
| D5.2 | Interface point and responsibility agreed with the fire alarm contractor | Conf | M | project | [4] |
| D5.3 | Supply's fire alarm input wired as the board allows (dry contact, NC or NO, or polarity reversal from the fire panel), with its EOL resistor where the board needs one; outputs that drop on alarm selected | Inst | M | manufacturer | [42] |
| D5.4 | Release cuts lock power in hardware, not only through controller software | Inst | M | code | [27][4] |
| D5.5 | Fire alarm activated: every listed door unlocks; each door recorded | Test | H | — | [4][42] |
| D5.6 | Doors stay unlocked until the fire alarm system is reset, not the access controller | Test | H | jurisdiction | [4] |
| D5.7 | Where a sprinkler system is interconnected, release on sprinkler activation tested the same way | Test | H | jurisdiction | [4] |
| D5.8 | UK pack: each electronically locked escape door classified to a BS 7273-4 actuation category (A, B or C; the highest that fits applies) and tested to it | Conf | M | country (UK) | [31] |
| D5.9 | UK pack: the door release unit is visibly distinct from a red fire alarm call point | Inst | M | country (UK) | [105] |
| D5.10 | Owner told the yearly interface testing duty | Test | H | jurisdiction | [4] |

#### D6. Credentials and enrolment

**Applies to:** each system at configuration, and each new credential batch. **Ticked by:** commissioning technician or system administrator.

| ID | Check and expected result | Phase | Confidence | Varies by | Src |
|---|---|---|---|---|---|
| D6.1 | Credential technology, format (for example H10301 26-bit) and facility code recorded from the order or existing system | Conf | M | project | [89][106] |
| D6.2 | A sample card from each batch decodes to the printed or ordered facility code and number | Test | M | manufacturer | [89] |
| D6.3 | Where 125 kHz proximity cards are in use, the cloning risk recorded in the handover with a migration recommendation | Conf | M | project | [45] |
| D6.4 | Secure credentials read their secure application data, not only the card serial number | Conf | M | manufacturer | [46] |
| D6.5 | Legacy fallback on multi-technology readers switched off once migration ends; date recorded | Conf | M | project | [46][47] |
| D6.6 | Reader link uses OSDP Secure Channel where the reader supports it | Conf | M | manufacturer | [46][20] |
| D6.7 | A named test credential is granted on authorised doors and denied on others (schedule and access level working) | Test | U | manufacturer | — |
| D6.8 | Anti-passback, where configured, denies or alarms a second entry without exit | Test | U | project | — |
| D6.9 | Every test credential and test cardholder deleted or disabled before handover, and confirmed denied | Test | U | project | — |


### Video

#### V1. Fixed camera installation and aiming

**Applies to:** every fixed camera (bullet, dome, box, thermal), at installation. **Ticked by:** installer. **Designer at review:** items 1 and 6.

| ID | Check and expected result | Phase | Confidence | Varies by | Src |
|---|---|---|---|---|---|
| V1.1 | Camera is at the position, height and orientation on the design drawing; as-fitted height recorded | Inst | M | project | [107] |
| V1.2 | Mount is rigid: live image does not shake when the structure is tapped or in wind | Inst | U | — | — |
| V1.3 | Cable entry sealed with the supplied gland or grommet, drip loop formed below the entry, no unsealed openings | Inst | U | manufacturer | — |
| V1.4 | Roll is level; target area fills the frame as designed; where analytics will run, image centre is below the horizon | Inst | H | manufacturer | [107] |
| V1.5 | Focus set at the target-zone distance by day, then rechecked at night with IR on: no visible defocus | Inst | L | lens type | [48] |
| V1.6 | Pixel density at the target line, read with the camera's pixel counter or the design tool, meets the level the design states; the edition used (IEC 62676-4:2014 DORI or the 2025 levels) is recorded with it | Test | H | project, edition | [48][49] |
| V1.7 | At night, no IR glare or bloom from the housing, eaves, walls or nearby foliage | Test | L | site | [48] |
| V1.8 | With strong backlight in the scene (sun, doorway, headlights), WDR or backlight settings keep faces in the target zone visible | Conf | U | manufacturer | — |
| V1.9 | Privacy masks from the design cover their areas in live and recorded video | Conf | M | country (data protection), project | [108] |
| V1.10 | Camera and both cable ends carry the design identifier | Inst | M | project | [64] |
| V1.11 | Reference snapshot of the final view saved, day and night, for the handover pack and later maintenance comparison | Test | H | — | [51] |

#### V2. Camera configuration

**Applies to:** every IP camera or encoder, after the IP device baseline (X5). **Ticked by:** commissioning technician.

| ID | Check and expected result | Phase | Confidence | Varies by | Src |
|---|---|---|---|---|---|
| V2.1 | IP device baseline (X5) complete for this camera | Conf | H | — | [52] |
| V2.2 | VMS connects with the camera's limited service account, not the administrator account | Conf | H | — | [52] |
| V2.3 | Stream profiles (resolution, frame rate, codec, bitrate) set as designed; the VMS records and displays the intended profile | Conf | M | project | [55] |
| V2.4 | Camera clock agrees with the VMS within the project tolerance | Test | H | project | [52][55] |
| V2.5 | Motion or event settings tuned for the scene: a person walking the scene triggers recording, and an outdoor or busy scene left alone for the review period gives no false recordings | Conf | H | — | [55] |
| V2.6 | Encrypted streaming (SRTP or RTSPS) on where the VMS supports it; edge storage (SD card) encrypted or disabled | Conf | H | VMS, manufacturer | [52] |
| V2.7 | Anonymous viewing and anonymous PTZ control off | Conf | H | manufacturer | [52] |
| V2.8 | Final device configuration exported and filed with the handover records | Conf | M | manufacturer | [52] |

#### V3. Image verification against the operational requirement

**Applies to:** every camera whose design states an operational requirement, at commissioning, repeated at night. **Ticked by:** commissioning technician. **Designer at review:** items 1 and 9.

| ID | Check and expected result | Phase | Confidence | Varies by | Src |
|---|---|---|---|---|---|
| V3.1 | Camera's purpose, target area and required level are written in the design | Conf | H | project | [48][51] |
| V3.2 | By day, a test target (person, face chart, plate chart or legacy Rotakin) stands at the far edge of the target zone and is recorded | Test | H | country (test target in use) | [50][109] |
| V3.3 | The recording, played back at the resolution operators use, meets the required level (not just live view) | Test | H | project | [50][51] |
| V3.4 | Step 2 and 3 repeated at night under the site's actual lighting, result recorded separately | Test | H | site | [51] |
| V3.5 | Live, replay and export give the same image quality | Test | H | — | [51] |
| V3.6 | Where colour matters, a colour chart is rendered correctly | Test | H | project | [50] |
| V3.7 | Where plates matter, a plate is legible by day and night at the expected vehicle speed | Test | M | project | [50] |
| V3.8 | Each result recorded per camera with date, time and light conditions | Test | H | — | [51] |
| V3.9 | Any failing camera has a corrective action (re-aim, lens, lighting) and a retest | Test | M | — | [51] |

#### V4. Pan/tilt/zoom camera additions

**Applies to:** every PTZ camera, in addition to V1 to V3. Items 1 to 5 restate the plan's existing PTZ starter (story 7.2), with sources where this research found them; items 6 to 10 are additions. **Ticked by:** commissioning technician.

| ID | Check and expected result | Phase | Confidence | Varies by | Src |
|---|---|---|---|---|---|
| V4.1 | Each stored position recalls its intended view and focus | Conf | M | — | [110] |
| V4.2 | Home position set; camera returns home after the configured idle time (zero disables the return) | Test | M | manufacturer | [111] |
| V4.3 | Pan and tilt limits stop the camera short of excluded views | Test | U | manufacturer | — |
| V4.4 | Pan, tilt and zoom operate from the VMS, and priority between operators and tours behaves as designed | Test | L | VMS | [54] |
| V4.5 | Limits or stored positions keep the camera from facing bright light sources | Test | U | site | — |
| V4.6 | Guard tour runs one full cycle in the set order and dwell times | Test | M | — | [110] |
| V4.7 | Privacy masks stay over the protected area through pan, tilt and zoom (some designs show masks only at the masked position) | Test | M | manufacturer | [108] |
| V4.8 | Where auto-tracking is used, tracking starts on a walk-test and the camera returns home afterwards | Test | U | manufacturer | — |
| V4.9 | Wiper, washer and heater work where fitted | Test | H | manufacturer | [51] |
| V4.10 | Image and focus at full zoom on the key stored positions acceptable by day and night | Test | U | — | — |

#### V5. Video analytics commissioning

**Applies to:** every camera running intrusion, line-crossing or perimeter analytics. **Ticked by:** commissioning technician.

| ID | Check and expected result | Phase | Confidence | Varies by | Src |
|---|---|---|---|---|---|
| V5.1 | Mounting height, tilt and roll meet the analytics maker's rules for the detection distance | Inst | H | manufacturer | [107] |
| V5.2 | A person at the farthest detection distance fills at least the maker's minimum image height, and at the nearest no more than its maximum | Test | H | manufacturer | [107] |
| V5.3 | Lighting meets the maker's minimum (or thermal contrast is adequate) | Test | H | manufacturer | [107] |
| V5.4 | Calibration done per maker (for example a zigzag walk by a person of known height); accepted only when the precision indicator is good | Conf | H | manufacturer | [107] |
| V5.5 | Calibration verified: ground grid aligned, figure size plausible across the scene | Test | H | manufacturer | [107] |
| V5.6 | Detection zones drawn on the ground below the horizon; exclusions placed over trees, roads and reflective surfaces | Conf | H | — | [107] |
| V5.7 | Minimum presence time, sensitivity and filters set for the scene, recorded, and confirmed by the walk test in item 8 | Conf | H | manufacturer | [107] |
| V5.8 | Walk test: a person crosses each zone from each designed approach, by day and by night; every crossing raises an alarm that arrives in the VMS with video | Test | H | project | [107] |
| V5.9 | The maker's test-alarm function reaches the VMS or monitoring centre | Test | H | manufacturer | [107] |
| V5.10 | Nuisance alarms logged over an agreed review period, causes tuned out, rules retested | Test | L | project | [107] |

#### V6. Recorder or VMS commissioning

**Applies to:** every VMS or NVR. **Ticked by:** commissioning technician.

| ID | Check and expected result | Phase | Confidence | Varies by | Src |
|---|---|---|---|---|---|
| V6.1 | Permanent licence installed and activated | Conf | H | VMS | [54] |
| V6.2 | Core server names resolve correctly from every client | Test | H | — | [55] |
| V6.3 | Storage and archive paths configured; the service account can write to remote storage | Conf | H | VMS | [54][112] |
| V6.4 | Every camera added with its design name and records to its designated storage | Conf | H | — | [54][55] |
| V6.5 | Recording rules (continuous, motion or event, schedules, pre- and post-event time) set as designed | Conf | M | project | [54] |
| V6.6 | Server, camera and client clocks agree | Test | H | — | [55] |
| V6.7 | Live view, playback and alarms work from every client through the firewall | Test | H | — | [55] |
| V6.8 | Roles created as designed; administrator membership, including operating-system administrators, audited | Conf | H | — | [55] |
| V6.9 | A test alarm opens the associated video | Test | H | — | [55] |
| V6.10 | Video loss raises an alarm; the VMS software restarts by itself after a server reboot | Test | H | — | [56] |
| V6.11 | A clip is found by motion search, exported, and plays on another machine with the correct time stamp | Test | H | — | [56] |
| V6.12 | Where the design has failover recording, stopping the primary leaves recording running | Test | U | VMS | — |
| V6.13 | Current hotfixes applied after a compatibility check | Conf | H | VMS | [55] |
| V6.14 | Network load test with every camera streaming and recording: no frame loss, throughput recorded | Test | H | project | [51] |
| V6.15 | VMS configuration backed up and the copy stored away from the system | Conf | H | — | [55] |
| V6.16 | Operators trained in live view, playback, export, search, alarms and health; attendance recorded | Test | H | project | [55][56] |

#### V7. Recording retention and storage

**Applies to:** every recorder, once the system has run for the retention period. **Ticked by:** commissioning or maintenance technician.

| ID | Check and expected result | Phase | Confidence | Varies by | Src |
|---|---|---|---|---|---|
| V7.1 | Required retention per camera recorded from the design | Conf | M | country (data protection), project | [55] |
| V7.2 | Storage sizing rechecked against each camera's actual average bitrate | Test | H | — | [55] |
| V7.3 | Video drives use the file system the VMS supports, with indexing and compression off | Conf | M | VMS | [112] |
| V7.4 | RAID healthy; where RAID 5 or 6 is used, recording keeps up during a rebuild | Test | M | manufacturer | [112] |
| V7.5 | After the retention period, the oldest recording available meets or exceeds the required days on every camera | Test | M | — | [55] |
| V7.6 | What happens when storage fills (archive, or delete oldest) matches the design, allowing for the near-full threshold | Test | H | VMS | [55] |
| V7.7 | Retention setting does not exceed the maximum the customer's policy allows | Conf | U | country | — |
| V7.8 | Retained data meets the retention policy and audit logs are working (repeat at each maintenance visit) | Test | H | — | [51] |


### Network and cabling

#### N1. PoE switch and power budget

**Applies to:** every PoE switch or midspan powering security devices. **Ticked by:** commissioning technician. **Designer at review:** items 1 to 4.

| ID | Check and expected result | Phase | Confidence | Varies by | Src |
|---|---|---|---|---|---|
| N1.1 | Each powered device's PoE class recorded from its datasheet or label, and the switch's total PoE budget from its datasheet | Conf | H | manufacturer | [57] |
| N1.2 | Sum of the switch-side allocation for each device's class (class 3: 15.4 W; class 4: 30 W; not the device's typical draw) is within the switch budget, with the project's headroom | Conf | H | project, manufacturer (some switches allocate by LLDP or measured draw) | [57] |
| N1.3 | Each port's PoE type supports the class connected to it, including 802.3bt class 5 to 8 devices | Conf | M | manufacturer | [57][113] |
| N1.4 | Every PoE channel is 100 m or less; longer runs have an extender or a local switch | Inst | H | — | [57][58] |
| N1.5 | Port power priority checked; door, intercom and life-safety devices on the highest priority (or on the ports the switch keeps longest) | Conf | M | manufacturer | [57] |
| N1.6 | Ports feeding pre-802.3bt high-power devices set to the mode the device maker specifies | Conf | M | manufacturer | [57] |
| N1.7 | After device hardening, PoE still negotiates where the device relies on LLDP or CDP | Test | H | manufacturer | [52] |
| N1.8 | With every device at maximum draw (heaters, IR, PTZ moving), per-port and total power read from the switch: no port denied or cycling, total under budget | Test | M | manufacturer | [57] |
| N1.9 | No device underpowered or rebooting under full load; any that was is recorded with the cable or port fix (a shorter known-good cable is the first test) | Test | H | — | [57] |
| N1.10 | Large PoE bundles, especially 4-pair class 5 to 8: bundle size, pathway and maximum ambient checked against TSB-184-A guidance and the cable maker's tables | Inst | M | cable category, current, ambient | [114][115][116] |
| N1.11 | Cable temperature rating exceeds the expected ambient plus bundle temperature rise | Inst | M | — | [114] |

#### N2. Security network configuration and remote access

**Applies to:** every managed switch, router or firewall carrying security devices. This is the switch-side counterpart of X5, which covers endpoint devices. **Ticked by:** commissioning technician. **Designer at review:** items 3, 4 and 13.

| ID | Check and expected result | Phase | Confidence | Varies by | Src |
|---|---|---|---|---|---|
| N2.1 | Switch firmware is current before deployment; vendor security notices subscribed | Conf | H | manufacturer | [65] |
| N2.2 | Default or label password changed at first access; a limited account used day to day | Conf | H | manufacturer | [65][53] |
| N2.3 | Security devices on their own VLANs, separate from business traffic | Conf | H | project | [65][52][53] |
| N2.4 | Rules between the security VLANs and others allow only the flows the design lists; each rule recorded | Conf | H | project | [52][53] |
| N2.5 | Every unused switch port administratively disabled; the port status page shows only patched ports up | Conf | H | — | [65] |
| N2.6 | Per-port MAC limiting with a violation action on edge ports | Conf | H | manufacturer | [65] |
| N2.7 | Where required, 802.1X (EAP-TLS) on edge ports and every device's 802.1X client authenticates | Conf | M | project, device support | [65][52] |
| N2.8 | Two NTP sources on switches and servers; device clocks agree (802.1X with certificates fails when the time is wrong) | Conf | H | project | [65][52] |
| N2.9 | IGMP snooping on VLANs carrying multicast video, with exactly one querier per VLAN; the winner noted | Conf | H | topology | [66] |
| N2.10 | Querier interval shorter than the snooping table ageing time; a multicast stream watched over several query cycles shows no drops | Test | M | manufacturer | [66] |
| N2.11 | Switch management on a separate management VLAN or out-of-band network, reachable only from admin hosts | Conf | H | — | [53] |
| N2.12 | Telnet, HTTP management and unused discovery services off; SNMPv3 only; a port scan shows only intended services answering | Conf | H | manufacturer | [52][53] |
| N2.13 | No device port-forwarded or exposed to the internet (NAT table checked); remote access only through a VPN | Test | H | — | [52] |
| N2.14 | Switch and device logs reach the central syslog server | Test | H | project | [52][53][65] |
| N2.15 | Every switch configuration backed up and a copy stored offline | Conf | H | — | [53] |
| N2.16 | Each device's IP address, VLAN, switch and port recorded (static address or DHCP reservation per project policy) | Conf | L | project | [117] |

#### N3. Bandwidth and uplink

**Applies to:** every video network before handover, and after adding cameras or changing stream settings. **Ticked by:** commissioning technician; designer at review. Evidence is thin: no vendor method for oversubscription was read.

| ID | Check and expected result | Phase | Confidence | Varies by | Src |
|---|---|---|---|---|---|
| N3.1 | Each camera's configured bitrate recorded (from the camera or the maker's calculator) | Conf | L | manufacturer, scene | [118] |
| N3.2 | Sum of bitrates on each access switch, including every stream (recording, live, second stream), is within its uplink capacity and the project's headroom | Test | L | project | [118][119] |
| N3.3 | Same sum checked at aggregation, core and the recorder's network interface | Test | L | topology | [119] |
| N3.4 | Multicast is contained by IGMP snooping: traffic only on ports with receivers | Test | H | manufacturer | [66] |
| N3.5 | With every camera streaming and recording, peak uplink use read from the switch and recorded | Test | L | project | [119][51] |
| N3.6 | Network load test results filed with the commissioning records | Test | H | — | [51] |
| N3.7 | Checks re-run after any change to camera count, resolution or frame rate | Test | L | project | [118] |
| N3.8 | UPS runtime for network equipment meets the project requirement | Test | U | project, code | — |

#### N4. Copper cable installation and certification

**Applies to:** every twisted-pair run to IP devices. **Ticked by:** installer; commissioning technician for items 10 to 13.

| ID | Check and expected result | Phase | Confidence | Varies by | Src |
|---|---|---|---|---|---|
| N4.1 | Jacket marking matches the fire rating the space needs (for example CMP in plenum, CMR in riser in the US; a CPR Euroclass in the EU) | Inst | M | country, code edition, authority | [120][121] |
| N4.2 | Pulling tension kept at or below 110 N (25 lbf) for 4-pair cable, or the maker's lower figure | Inst | M | manufacturer | [122][123] |
| N4.3 | Every installed bend has an inside radius of at least 4 times the cable diameter for UTP (more for shielded cable or as the maker says) | Inst | M | manufacturer, cable type | [124][125][123] |
| N4.4 | Ties do not dent the jacket; no duct tape; installation tape removed | Inst | M | project | [123] |
| N4.5 | Cables supported at the project spacing, not lying on ceiling tiles | Inst | M | project | [123] |
| N4.6 | Separation from power cables, ballasts and motors meets the project or TIA-569 figure (no figure verified here: record the one the specification gives) | Inst | L | project, pathway | [126] |
| N4.7 | Service slack at transitions and outlets, stored without breaking the bend radius | Inst | M | project | [125][123] |
| N4.8 | Pair twist kept up to the termination; untwist within the connector maker's limit | Inst | L | manufacturer, category | [127] |
| N4.9 | Pull string left in conduits where future access is hard | Inst | M | project | [123] |
| N4.10 | Permanent link 90 m or less, channel 100 m or less | Test | H | — | [128][58][129] |
| N4.11 | Every permanent link certified with a field tester and permanent-link adapters, set to the specified standard and category: overall PASS | Test | M | project | [58] |
| N4.12 | No "golden patch cord" used in place of permanent-link adapters for warranty tests; patch cords not swapped after a channel test | Test | M | — | [58][59] |
| N4.13 | Each tester result saved under the link's label identifier and handed over | Test | M | manufacturer warranty | [58][64] |

#### N5. Fibre link installation and test

**Applies to:** fibre backbones and long or outdoor camera links. **Ticked by:** installer; commissioning technician.

| ID | Check and expected result | Phase | Confidence | Varies by | Src |
|---|---|---|---|---|---|
| N5.1 | Cable fire rating matches the space | Inst | L | country, code | [120][121] |
| N5.2 | Both end faces inspected before every mating; cleaned only if dirty; re-inspected after every clean | Test | M | — | [61][62][130][131] |
| N5.3 | End faces graded against IEC 61300-3-35, by automatic PASS/FAIL where available; result recorded per connector | Test | M | connector and fibre type | [132] |
| N5.4 | Test reference cords and the tester's own ports inspected and cleaned too | Test | M | — | [61][133] |
| N5.5 | Loss budget calculated per link before testing: connectors, splices and length at each wavelength | Conf | H | — | [60] |
| N5.6 | Allowances used are recorded (standards worst case 0.75 dB per mated pair and 0.3 dB per splice, or the maker's lower values) | Test | H | project, manufacturer | [60][134][135] |
| N5.7 | Tier 1 test with a light source and power meter at both wavelengths for the fibre type: measured loss at or below the calculated budget | Test | H | project | [60][136] |
| N5.8 | Reference method recorded (one-jumper unless connector types force another) | Test | M | standard edition, connector type | [136][137] |
| N5.9 | OTDR (Tier 2) only after Tier 1 passes, and only where the project asks | Test | M | project | [138] |
| N5.10 | Each result saved under the link's label identifier | Test | M | project | [60][64] |
| N5.11 | Dust caps on every unmated connector and adapter | Inst | U | — | — |

#### N6. Labelling, bonding and cabling records

**Applies to:** every cabling job. **Ticked by:** installer. **Designer at review:** items 1 and 2 (the scheme).

| ID | Check and expected result | Phase | Confidence | Varies by | Src |
|---|---|---|---|---|---|
| N6.1 | Labels follow the project's identifier scheme and the TIA-606 class and edition it names | Inst | M | project, edition | [64][117] |
| N6.2 | Every element has a unique, consistent identifier from that scheme | Inst | M | project | [64] |
| N6.3 | Each horizontal link labelled at both ends with the same identifier | Inst | M | project | [63][139][64] |
| N6.4 | Patch panels and ports labelled so panel plus port matches the link identifier | Inst | L | edition | [140] |
| N6.5 | Labels permanent and legible (UL 969 where the owner specifies) | Inst | M | owner specification | [141] |
| N6.6 | Backbone cables labelled at both ends, naming both spaces | Inst | L | project | [64] |
| N6.7 | Main grounding busbar bonded to the building grounding electrode system; each room busbar connected to it through the bonding backbone | Inst | M | TIA-607 edition | [142] |
| N6.8 | Each rack, cabinet and tray bonded to the room busbar with the specified conductor | Inst | M | project | [142] |
| N6.9 | Busbars, bonding conductors and firestop locations labelled (TIA-606 class 2 and above) | Inst | M | 606 class, authority | [142][64] |
| N6.10 | A record per link: identifier, both ends, cable type and fire rating, length, test file | Test | M | project | [60][64][117] |
| N6.11 | Label scheme and records handed to the owner with the as-builts | Test | L | project | [64] |


### Intrusion detection

Panel-specific figures below are examples from the named manufacturer's documentation (mostly the Honeywell/Resideo VISTA-15P/20P guide, the only intrusion manual read in full). They are hints for the person defining the project's check, not values the application should supply.

#### I1. Intrusion panel, bus and power

**Applies to:** every intrusion control panel, at installation or replacement. **Ticked by:** installer; commissioning technician reviews.

| ID | Check and expected result | Phase | Confidence | Varies by | Src |
|---|---|---|---|---|---|
| I1.1 | Earth ground connected first, to the reference and gauge the maker specifies; not to telephone or electrical ground; no other terminal bonded to earth | Inst | M | manufacturer, electrical code | [143] |
| I1.2 | Transformer or supply on a circuit the user cannot switch off | Inst | U | code, manufacturer | — |
| I1.3 | Keypad and expander bus: combined run length and current per run within the panel's wire table (VISTA example: 1,500 ft combined unshielded, 750 ft shielded) | Inst | H | manufacturer | [67] |
| I1.4 | Bus cable is the type the maker specifies (DMP and Bosch SDI2: unshielded, not twisted pair) | Inst | M | manufacturer | [144][67][145] |
| I1.5 | On capacitance-limited buses, total cable capacitance within the limit (Bosch SDI2 example: 140 nF) | Inst | M | manufacturer | [145] |
| I1.6 | Runs over the limit use the maker's repeater or a local supply, not a longer cable | Inst | M | manufacturer | [146][147] |
| I1.7 | With everything powered, voltage at the farthest keypad or expander at or above its minimum | Test | M | manufacturer | [144] |
| I1.8 | Every keypad and expander has a unique address, recorded; no duplicates | Conf | H | manufacturer | [67][148] |
| I1.9 | Unplugging each bus device in turn raises a trouble naming that device; reconnecting restores it | Test | H | manufacturer | [67][148][2] |
| I1.10 | Auxiliary plus bell load within the panel rating per the current worksheet; a supplementary supply (listed and battery-backed for UL work) where it is not | Inst | H | manufacturer, UL | [67] |
| I1.11 | Standby battery sized from standby and alarm current with the maker's calculation; required hours and Ah recorded | Inst | M | listing, grade, authority | [149][150] |
| I1.12 | Battery type is the one the listing requires; charge current set to suit; within the maximum the module allows | Inst | M | manufacturer, listing | [149][150] |
| I1.13 | Battery install date labelled | Inst | H | — | [56] |
| I1.14 | AC removed: panel runs on battery and reports AC fail after its programmed delay; restored: trouble clears | Test | L | manufacturer | [71] |
| I1.15 | Opening the panel enclosure, then each keypad and expander lid in turn, raises a tamper against the right device | Test | L | manufacturer, grade | [151][152] |
| I1.16 | Default installer code changed to a site-unique code kept in the company record (VISTA default 4112); the old code no longer opens programming | Conf | H | manufacturer | [67] |
| I1.17 | Panel clock and date set before timed events are enabled | Conf | H | — | [67] |
| I1.18 | EN 50131 markets (pack): system grade and environmental class recorded; every component's marked grade at least the system's | Inst | M | country, standard | [74][152] |
| I1.19 | US: UL classification of the system recorded (UL 681 commercial, UL 1641 residential); components listed accordingly | Inst | M | country | [153] |

#### I2. Zone wiring and end-of-line supervision

**Applies to:** every hardwired zone. **Ticked by:** installer; commissioning technician for the tests.

| ID | Check and expected result | Phase | Confidence | Varies by | Src |
|---|---|---|---|---|---|
| I2.1 | The EOL value is the panel's own (VISTA 2 kΩ, DSC Neo 5.6 kΩ), never another brand's by habit | Inst | M | manufacturer | [2][3] |
| I2.2 | EOL resistor fitted at the last device on the loop, not at the panel | Inst | M | — | [154] |
| I2.3 | Where loop tamper supervision is needed, double EOL with normally closed devices and the maker's resistor pair | Inst | M | manufacturer, grade | [2][68] |
| I2.4 | Each zone's supervision type in programming matches its wiring | Conf | M | manufacturer | [2] |
| I2.5 | No unsupervised normally closed loops on UL installations | Inst | M | listing | [68] |
| I2.6 | Loop length within the maker's maximum to the EOL for the gauge used | Inst | L | manufacturer | [155] |
| I2.7 | Loop resistance measured at the panel matches the EOL value within tolerance (DSC double EOL: about 5.6 kΩ closed, 11.2 kΩ open) | Test | M | manufacturer | [68][3] |
| I2.8 | Device opened: zone shows open. Loop shorted: tamper or alarm as programmed. Loop cut: trouble or tamper. Each restores | Test | M | manufacturer, grade | [68][151][154] |

#### I3. Detector placement and walk test

**Applies to:** every PIR, dual-technology, glass-break and contact zone, at commissioning and after changes. **Ticked by:** installer; commissioning technician for the walk test.

| ID | Check and expected result | Phase | Confidence | Varies by | Src |
|---|---|---|---|---|---|
| I3.1 | Every detector's marked grade and environmental class (or listing) meets the system's | Inst | M | country, standard | [152][153] |
| I3.2 | PIR mounted at the height its own manual gives; height recorded | Inst | M | model | [156] |
| I3.3 | PIR not looking at windows, sunlight, heaters, vents, fans or moving objects | Inst | M | — | [157] |
| I3.4 | Glass-break detector within its maker's maximum range to the protected glass | Inst | M | model | [158] |
| I3.5 | Panel walk-test mode entered; the walk-test event logged and, if monitored, sent | Test | H | manufacturer | [67] |
| I3.6 | Each detector's coverage walked from its edges inward: the right zone responds; dead areas match the design | Test | M | manufacturer, project | [159][67] |
| I3.7 | Wireless PIRs: the maker's lockout time left between walks (VISTA example: 3 minutes) | Test | H | manufacturer | [67] |
| I3.8 | Wireless signal margin test from each mounted position, transmitter not held in the hand: confirmation received; repositioned if not | Test | H | manufacturer | [67] |
| I3.9 | Glass-break tested with the maker's simulator, detector in test mode, coverings closed and the simulator behind them | Test | M | manufacturer | [160] |
| I3.10 | Every door and window contact opens and restores its zone | Test | U | — | — |
| I3.11 | Opening each detector cover (and lifting it off the wall where back tamper is fitted) reports a tamper | Test | L | grade | [152] |
| I3.12 | Walk-tested again after any repositioning | Test | M | — | [159] |
| I3.13 | Where confirmation is used (UK, BS 8243), confirming pairs are separate detectors with the designed coverage | Conf | L | country | [73] |
| I3.14 | Each zone's result recorded on the zone list | Test | M | — | [161] |

#### I4. Sounders and tampers

**Applies to:** every bell, siren and strobe circuit and every external sounder. **Ticked by:** installer, then commissioning technician.

| ID | Check and expected result | Phase | Confidence | Varies by | Src |
|---|---|---|---|---|---|
| I4.1 | Neighbours and occupants warned, and the monitoring account on test, before any sounder test | Test | U | — | — |
| I4.2 | Bell supervision EOL fitted across the last sounder, not at the panel terminals, where the maker specifies one (VISTA example: 820 Ω) | Inst | H | manufacturer | [67] |
| I4.3 | Total sounder current within the bell output rating | Inst | H | manufacturer, UL | [67] |
| I4.4 | Bell circuit opened at the last sounder: bell trouble shown; restored: trouble clears | Test | H | manufacturer | [67][2] |
| I4.5 | Bell supervision enabled where the system also signals fire | Conf | H | code | [67] |
| I4.6 | Bell cut-off programmed to the local limit and recorded (England: internal and external sounders silenced within 20 minutes; some specifications say 15) | Conf | M | country, local authority | [75][162][163] |
| I4.7 | Timed alarm: internal and external sounders stop at or before the cut-off, on mains and again on battery | Test | M | country | [75] |
| I4.8 | No repeated re-sounding for the same event after cut-off | Test | M | country | [75] |
| I4.9 | Strobe keeps flashing after cut-off where the design wants it | Test | M | country, project | [75] |
| I4.10 | External sounder with its own battery self-activates when its trigger or supply is cut, and the panel reports a tamper | Test | U | manufacturer | — |
| I4.11 | External sounder cover opened and lifted off the wall: tamper reported each time | Test | L | grade | [152] |
| I4.12 | Results (time to cut-off, tamper results) recorded | Test | M | — | [161] |

#### I5. Communicator and monitoring-centre signals

**Applies to:** every monitored system. **Ticked by:** commissioning technician, with the monitoring-centre operator.

| ID | Check and expected result | Phase | Confidence | Varies by | Src |
|---|---|---|---|---|---|
| I5.1 | Account number, receiver addresses and reporting format agreed with the centre recorded (for example Contact ID, SIA DC-09) | Conf | H | centre, manufacturer | [67][164] |
| I5.2 | EN markets (pack): transmission category the grade needs (EN 50136-1 SP1 to SP6 or DP1 to DP4) recorded, and paths configured to suit | Conf | M | country, grade, insurer | [72] |
| I5.3 | US: line-security level the listing or insurer requires recorded, and paths configured to suit | Conf | M | country, insurer | [165] |
| I5.4 | Path supervision interval set to the value the category or listing needs (value from the standard or listing) | Conf | M | standard | [72][164] |
| I5.5 | Periodic test interval set after the clock | Conf | H | contract | [67] |
| I5.6 | Centre called and the account confirmed on test before anything is sent; operator and test window recorded | Test | H | centre procedure | [69][166] |
| I5.7 | Panel communicator test passes; not taken as proof that reports reach the receiver | Test | H | manufacturer | [67] |
| I5.8 | One signal of each type in use sent (burglary per area, tamper, hold-up or duress, fire, AC fail, low battery, open and close, walk test); the operator confirms each with the right zone and user | Test | H | project | [67][69] |
| I5.9 | Restore messages arrive as well as alarms | Test | H | format | [67] |
| I5.10 | Primary path failed: backup carries a test alarm, and the panel and the centre report the path failure within the category's time | Test | M | category | [67][72] |
| I5.11 | All paths failed: the keypad shows a communication failure after the retries | Test | H | manufacturer | [67] |
| I5.12 | Where an interactive-services platform is in the path, receipt confirmed with the central station itself | Test | M | provider | [167] |
| I5.13 | Where confirmation is used (UK, BS 8243), two separate detectors give a confirmed alarm and one does not | Test | M | country | [73] |
| I5.14 | Centre has the current keyholder list and call order | Conf | H | country | [56] |
| I5.15 | Account taken off test with the operator; time and reference recorded | Test | H | — | [69] |
| I5.16 | Next day, the centre confirms the first periodic test arrived | Test | M | — | [67] |

#### I6. False-alarm reduction settings (ANSI/SIA CP-01)

**Applies to:** panels installed as CP-01 compliant, in US jurisdictions that require it. **Ticked by:** installer at programming; designer at review. Values come from one manufacturer's compliance table and should be checked against the panel's own.

| ID | Check and expected result | Phase | Confidence | Varies by | Src |
|---|---|---|---|---|---|
| I6.1 | Exit time between 45 s and 2 min (60 s shipped and recommended), long enough for the real exit path | Conf | M | jurisdiction, panel | [71][168] |
| I6.2 | Exit progress annunciation on; where silent exit is used, exit time doubles for that cycle | Conf | M | panel | [71][168] |
| I6.3 | Exit-time restart on; auto stay-arm on unvacated premises on | Conf | M | panel | [71] |
| I6.4 | Entry delay at least 30 s, with entry delay plus abort window no more than 1 min | Conf | M | panel, jurisdiction | [71] |
| I6.5 | Abort window on for all non-fire zones, with abort and cancel annunciation | Conf | M | panel | [71] |
| I6.6 | Swinger shutdown at one trip on non-fire zones | Conf | M | panel | [71] |
| I6.7 | Cross zoning where motion detectors overlap, with the time set from the walk path | Conf | M | premises | [71] |
| I6.8 | Fire alarm verification on unless the smoke sensors self-verify; call-waiting cancel where the line has call waiting | Conf | M | panel, line | [71] |
| I6.9 | No duplicate or derivative user codes; duress off unless the customer asked for it | Conf | M | project | [71] |
| I6.10 | Exit error test (door left open, re-entry): the centre sees an exit error or recent-closing signal, not an unexplained alarm | Test | L | panel, centre | [71][169] |
| I6.11 | Alarm cancelled inside the abort window: keypad shows no alarm was sent; after the window: cancel sent and shown | Test | M | panel | [71] |

#### I7. Intrusion handover to the user

**Applies to:** every intrusion system at practical completion, alongside T4. **Ticked by:** commissioning technician; customer countersigns.

| ID | Check and expected result | Phase | Confidence | Varies by | Src |
|---|---|---|---|---|---|
| I7.1 | User arms and disarms each area themselves, with entry and exit times explained | Test | M | — | [56] |
| I7.2 | Master code set with the user; the default master code no longer works; user shown how to add and delete codes | Conf | H | manufacturer | [67] |
| I7.3 | Duress or hold-up use explained where fitted, and received at the centre as duress | Test | M | project | [67] |
| I7.4 | Exit process, abort and cancel explained (most user false alarms happen on exit) | Test | M | — | [168][71] |
| I7.5 | Bell cut-off and what happens after it explained | Test | M | country | [75] |
| I7.6 | At least two keyholders who can attend promptly given to the centre; local registration explained | Conf | M | country, local authority | [162][170][161] |
| I7.7 | User shown how to read trouble messages and whom to call | Test | H | manufacturer | [67] |
| I7.8 | User told to put the account on test before any test of their own | Test | H | centre | [69] |
| I7.9 | Event log read back: every test signal, tamper and restore is there, no unexplained trouble | Test | H | — | [67] |
| I7.10 | Zone list, user guide and maintenance schedule handed over | Test | M | — | [161][171] |
| I7.11 | UK (pack): compliance certificate issued stating grade and notification option | Test | M | country | [74] |
| I7.12 | US: UL alarm certificate issued where one is contracted | Test | M | country, insurer | [165] |
| I7.13 | Installer code not given to the user | Conf | U | company | — |
| I7.14 | Account off test and the system left armed or disarmed as the customer wants | Test | U | — | — |


### Intercom, power, enclosures and device security

#### X1. IP intercom or video door station

**Applies to:** every IP door station and its answering units (masters, SIP phones, apps), including the door release. **Ticked by:** installer (items 1 and 2), commissioning technician (the rest).

| ID | Check and expected result | Phase | Confidence | Varies by | Src |
|---|---|---|---|---|---|
| X1.1 | Station mounted at the height the maker's manual and the accessibility requirement give; heights to the call button and camera centre recorded (Aiphone IX-DVM example: 1,500 mm recommended, 1,850 mm maximum) | Inst | M | manufacturer, accessibility code | [172][173] |
| X1.2 | Visual call, talk and door-release indicators visible from the approach | Inst | M | manufacturer, accessibility code | [174] |
| X1.3 | IP device baseline (X5) complete; default admin password changed at first login | Conf | H | manufacturer | [77][52] |
| X1.4 | Firmware at the project-approved release, upgraded without removing power | Conf | M | manufacturer | [76][77] |
| X1.5 | Configuration upload reports success for every station | Conf | H | manufacturer | [78][175] |
| X1.6 | SIP account shows Registered on the station and the extension shows registered on the PBX; any failure reason cleared first | Conf | M | manufacturer, PBX | [76][176][177] |
| X1.7 | Each call button rings its intended answering unit | Test | M | project | [77][178] |
| X1.8 | Unanswered calls divert to the fallback destination in the call plan | Test | L | project | [77] |
| X1.9 | Two-way speech intelligible in typical ambient noise, without echo or feedback | Test | U | manufacturer, site | — |
| X1.10 | Door-station video shows on every video-capable answering unit and app in the call plan | Test | U | manufacturer | — |
| X1.11 | Relay output type suits the lock (normal for fail-secure, inverted for fail-safe); lock secure at rest | Conf | M | lock type, manufacturer | [77] |
| X1.12 | Release time set to the project value and timed at the door | Test | M | project | [77] |
| X1.13 | Default DTMF door-open code changed; release by DTMF works during a call | Conf | M | manufacturer | [77] |
| X1.14 | Where release is restricted, an allowed answering unit releases the door and a non-allowed one cannot | Test | H | manufacturer, project | [78] |
| X1.15 | Where access control shares the door, release maps to the right relay and door and is logged by access control | Test | M | project | [175][178] |
| X1.16 | Station tamper reaches its configured destination | Test | U | manufacturer | — |
| X1.17 | IP address, extension, firmware, call plan and relay settings recorded; configuration backed up (a factory reset erases it) | Conf | H | project | [80][179] |

#### X2. Grounding and surge protection

**Applies to:** systems with outdoor or inter-building runs, and every new head end. **Ticked by:** installer. **Designer at review:** item 1.

| ID | Check and expected result | Phase | Confidence | Varies by | Src |
|---|---|---|---|---|---|
| X2.1 | Design shows the bonding point for the low-voltage system and which specification section governs security grounding | Inst | M | country, code, owner specification | [180] |
| X2.2 | Racks, cabinets and trays bonded to the room busbar with low-impedance bonds of the specified size | Inst | M | code edition, owner specification | [180][142] |
| X2.3 | Every PoE switch or midspan feeding outdoor devices is grounded | Inst | H | — | [79] |
| X2.4 | Outdoor PoE runs use shielded cable, with every coupler, panel and cord in the path shielded so the shield reaches the grounded switch | Inst | H | — | [79] |
| X2.5 | Surge protector where each outdoor cable enters the building, bonded to ground | Inst | H | code | [79] |
| X2.6 | Second protector next to an outdoor device far from the building | Inst | H | — | [79][181] |
| X2.7 | Coax camera runs have protectors at the camera and at the head end | Inst | M | manufacturer | [181] |
| X2.8 | AC supplies to head-end equipment are surge protected where the low-voltage protector's instructions assume it | Inst | M | manufacturer | [181] |
| X2.9 | Building lightning down conductors not used as equipment ground | Inst | L | code | [182] |
| X2.10 | Supply voltage at the farthest device, under full load (heaters, IR, lock energised), within the device's rated range | Test | U | manufacturer | — |

#### X3. Outdoor or exposed enclosure

**Applies to:** any device or enclosure outdoors or in a wet, dusty, hot or vandal-prone place. **Ticked by:** installer. **Designer at review:** items 1 and 2.

| ID | Check and expected result | Phase | Confidence | Varies by | Src |
|---|---|---|---|---|---|
| X3.1 | Ingress rating meets the location (IEC 60529 IP code; IP66 is dust-tight and resists powerful jets) | Inst | M | project, country (NEMA types in the US) | [183] |
| X3.2 | Impact rating meets the vandal requirement where the device is reachable (IEC 62262; IK10 withstands 20 J) | Inst | M | project | [183] |
| X3.3 | Every gasket and seal in place, not pinched or displaced (otherwise the rated class does not hold) | Inst | M | — | [184] |
| X3.4 | Every cable entry sealed with a correctly sized gland or grommet; unused entries plugged | Inst | U | manufacturer | — |
| X3.5 | Heater, breather or desiccant fitted where the maker specifies; window does not fog or freeze | Test | L | manufacturer, climate | [184] |
| X3.6 | Enclosure locked, key recorded; tamper switch reports when the door opens, where fitted | Test | L | project | [52] |
| X3.7 | Anti-climb and anti-tamper protection in place | Inst | H | — | [51] |
| X3.8 | Surge protection per X2 on every outdoor cable | Inst | H | — | [79] |

#### X4. Equipment room or closet readiness

**Applies to:** every closet, cabinet or head-end location before equipment goes live (a location checklist, not a device one). **Ticked by:** installer. This checklist is assembled from items above, not from one source.

| ID | Check and expected result | Phase | Confidence | Varies by | Src |
|---|---|---|---|---|---|
| X4.1 | Rack and tray bonded to the room busbar | Inst | M | TIA-607 edition | [142] |
| X4.2 | Equipment in the room matches the closet schedule, with no duplicates | Inst | M | project | [51] |
| X4.3 | Patch panels, ports and busbars labelled per the scheme | Inst | M | project | [64] |
| X4.4 | Lock power supplies and controllers labelled with the doors they serve | Inst | H | owner specification | [80] |
| X4.5 | Battery install dates labelled on every supply and panel | Inst | H | — | [56] |
| X4.6 | Large batteries in a separate enclosure where the supply maker requires it | Inst | M | manufacturer | [99] |
| X4.7 | PoE bundles within size and temperature guidance | Inst | M | cable category | [114] |
| X4.8 | Firestops at penetrations in place and labelled | Inst | M | authority | [64] |
| X4.9 | UPS runtime for the room's equipment meets the project requirement | Test | U | project | — |
| X4.10 | Surplus material cleared | Inst | H | — | [51] |

#### X5. IP device security baseline

**Applies to:** every IP endpoint device: cameras, encoders, intercoms, controllers, recorders. Switches, routers and firewalls use N2. **Ticked by:** commissioning technician. Most items rest on one maker's hardening guide (Axis) and CISA; other makers' menus differ.

| ID | Check and expected result | Phase | Confidence | Varies by | Src |
|---|---|---|---|---|---|
| X5.1 | Device started from factory default | Conf | H | — | [52] |
| X5.2 | Firmware is the maker's current supported release, obtained from the official source, version recorded | Conf | H | manufacturer | [52][53] |
| X5.3 | Unique strong administrator password set; no shared or default password left | Conf | H | — | [52][53][185] |
| X5.4 | Separate limited account for daily or VMS use | Conf | H | — | [52] |
| X5.5 | Static address or reservation per the plan; two or more NTP sources; correct time | Conf | H | project | [52] |
| X5.6 | HTTPS only, TLS 1.0 and 1.1 off | Conf | H | manufacturer | [52] |
| X5.7 | Self-signed certificate replaced by a project CA certificate where the project has one; expiry date recorded | Conf | H | project | [52] |
| X5.8 | 802.1X enabled where the network uses it | Conf | H | project | [52] |
| X5.9 | Unused services off (SSH, FTP, Telnet, UPnP, Bonjour, WS-Discovery after enrolment, unused audio, SD slot, ports) | Conf | H | manufacturer | [52] |
| X5.10 | After discovery protocols are off, PoE still negotiates | Test | H | manufacturer | [52] |
| X5.11 | Host firewall or IP filter allows only the VMS and admin hosts; a non-allowed host cannot reach the web interface | Test | H | manufacturer | [52] |
| X5.12 | Brute-force protection on | Conf | H | manufacturer | [52] |
| X5.13 | Access log on and sent to the central syslog server; SNMPv3 only | Test | H | project | [52] |
| X5.14 | Device on the security VLAN and not reachable from the internet | Test | H | — | [52] |
| X5.15 | Device in the asset inventory with model, serial, address, firmware and the maker's security update period | Conf | M | — | [52][185] |
| X5.16 | Vulnerability scan after updating, result recorded | Test | M | project | [52] |
| X5.17 | Where the buyer is US federal or federally funded, no equipment covered by NDAA section 889 is installed | Inst | H | country, buyer | [186] |
| X5.18 | Site credentials stored in the owner's credential store, never in notes, labels or check comments (product rule, see insight 3) | Conf | rule | — | insight 3 |


### Task and system checklists (not tied to one device)

#### T1. Bench staging before site

**Applies to:** a batch of devices prepared in the workshop before they go to site (a task checklist). **Ticked by:** installer or staging technician. Assembled from items that sources place "before deployment" or "before mounting".

| ID | Check and expected result | Phase | Confidence | Varies by | Src |
|---|---|---|---|---|---|
| T1.1 | Each device's model and firmware recorded; firmware brought to the project release before it leaves the workshop | Conf | H | manufacturer | [65][52] |
| T1.2 | OSDP readers: model and controller firmware on SIA's OSDP Verified list | Conf | H | — | [14] |
| T1.3 | OSDP readers bench-tested: a card read arrives, LED and buzzer follow the controller, keypad input arrives, Secure Channel negotiates | Test | H | — | [14] |
| T1.4 | Each device labelled with its design identifier and planned address | Inst | M | project | [14][64] |
| T1.5 | Default credentials replaced and the device baseline (X5) applied where it can be done off site | Conf | H | manufacturer | [52] |
| T1.6 | Existing cable to be reused for OSDP tested with a cable tester (on site, before migration) | Test | H | — | [14] |
| T1.7 | Cameras: lens and housing match the design's camera model and lens | Inst | M | project | [48] |
| T1.8 | Configuration files exported for each staged device and stored with the project records | Conf | M | manufacturer | [52] |

#### T2. Device removal, replacement or decommissioning

**Applies to:** a device removed, swapped or moved to another controller, port or site. **Ticked by:** installer; commissioning technician for items 5 to 8.

| ID | Check and expected result | Phase | Confidence | Varies by | Src |
|---|---|---|---|---|---|
| T2.1 | Device factory reset and allowed to finish rebooting before it leaves (some makers erase during boot) | Conf | H | manufacturer | [52] |
| T2.2 | Recordings on its SD card or NAS deleted separately | Conf | H | manufacturer | [52] |
| T2.3 | A paired OSDP reader reset with the maker's procedure before it is paired on another port or controller (the system cannot overwrite its key) | Conf | H | manufacturer | [18][19] |
| T2.4 | Its accounts removed from the VMS, access control or PBX; its certificate revoked where the project uses one | Conf | U | project | — |
| T2.5 | Replacement device goes through the same commissioning checklist as a new device; the predecessor's passes are not carried over (the plan already enforces this in story 6.14) | Test | M | — | [51] |
| T2.6 | Replacement reader re-paired and confirmed online with Secure Channel active | Test | H | manufacturer | [17][18] |
| T2.7 | Camera replacement: new view compared with the reference image | Test | H | — | [51] |
| T2.8 | Device records (inventory, address, firmware, labels, as-built) updated | Conf | H | project | [14][80] |

#### T3. Integration cause-and-effect

**Applies to:** every interaction between systems the design lists (alarm to camera, access event to video, fire release, intercom release through access control). The plan's site checks already offer an alarm-to-camera starter; this broadens it. **Ticked by:** commissioning technician.

| ID | Check and expected result | Phase | Confidence | Varies by | Src |
|---|---|---|---|---|---|
| T3.1 | Every cause-and-effect the design lists has a test, with its trigger and expected effect written down | Test | H | project | [51] |
| T3.2 | Each alarm input or analytic triggers its effect (camera call-up, preset, recording, notification) | Test | H | — | [51][55] |
| T3.3 | A test alarm in the VMS opens the associated video | Test | H | — | [55] |
| T3.4 | Access events carry the right door, time and cardholder to every client and integrated system | Test | M | — | [103] |
| T3.5 | Fire alarm release tested per D5 | Test | H | jurisdiction | [4] |
| T3.6 | Results checked at the device first, then on each client or cloud path separately | Test | M | — | [103] |
| T3.7 | Time stamps of the same event agree across the systems involved | Test | H | — | [55] |
| T3.8 | Results recorded with evidence (stills, logs) | Test | H | — | [51] |

#### T4. System handover

**Applies to:** every system or phase at practical completion. **Ticked by:** commissioning technician or project lead; customer countersigns. Mostly from the UK NSI code for CCTV and US owner specifications, so items 6, 14, 15 and 17 vary most by country.

| ID | Check and expected result | Phase | Confidence | Varies by | Src |
|---|---|---|---|---|---|
| T4.1 | Acceptance test run to the test plan agreed with the customer; every function in the requirement or design tested and recorded pass or fail | Test | H | project | [51][56] |
| T4.2 | Reference image from each camera at representative light levels filed | Test | H | — | [51] |
| T4.3 | Every component and interconnection physically inspected; defects, or "none", recorded | Inst | H | — | [51][56] |
| T4.4 | Every function demonstrated to the customer in person | Test | H | — | [51][80] |
| T4.5 | Named operators and administrators trained; names, date and topics recorded and signed | Conf | H | project | [51][56][187] |
| T4.6 | Every installer account deleted or locked and installer remote access removed, unless the customer agreed otherwise in writing; anything kept is recorded | Conf | H | country, contract | [51] |
| T4.7 | No device left with a default username or password; administrator credentials handed over in the agreed secure way; customer advised to change them | Conf | H | project | [51][90] |
| T4.8 | As-built drawings with actual locations and labels handed over in the owner's format | Inst | H | project | [51][80][188] |
| T4.9 | Device and point schedule handed over (door or zone, panel, controller, port and device for each reader, lock supply, REX, contact, camera) | Conf | H | project | [80] |
| T4.10 | Programming record handed over: sequence of operations, zone list, code and access-level structure, configuration backups; who programmed cardholders recorded | Conf | H | project | [51][56][80] |
| T4.11 | Test records handed over; the installer keeps a full set | Test | H | — | [51][56] |
| T4.12 | O&M manuals, operating instructions and logbook handed over and the logbook explained | Conf | H | — | [51][56] |
| T4.13 | Warranty start recorded as the date of successful commissioning or acceptance | Conf | M | contract | [56] |
| T4.14 | Monitored systems: every zone confirmed received at the centre, which holds the current contact list | Test | H | country | [56] |
| T4.15 | Customer told how to summon assistance, and given the maintenance plan and visit frequency | Conf | H | country, contract | [51][81][189] |
| T4.16 | Known residual risks recorded (for example 125 kHz proximity cards still in use, legacy reader fallback still on) | Conf | H | project | [45][47] |
| T4.17 | Handover checklist and acceptance certificate signed by both parties; a scheme certificate issued where the installer is certified | Test | H | country | [51][189] |
| T4.18 | Surplus material cleared | Inst | H | — | [51] |

#### T5. Periodic maintenance visit

**Applies to:** each scheduled preventive visit after handover. Common items first, then blocks per system. **Ticked by:** maintenance technician; customer countersigns.

| ID | Check and expected result | Phase | Confidence | Varies by | Src |
|---|---|---|---|---|---|
| T5.1 | Visit due at the contracted frequency (UK guidance: intrusion signalling to a receiving centre twice a year, audible-only once; US practice commonly every six or twelve months) | Conf | H | country, grade, contract | [51][81][56][190] |
| T5.2 | Customer asked about faults since the last visit; logbook and service history reviewed | Test | H | — | [51] |
| T5.3 | Permission obtained before connecting a laptop or USB device; it is virus-checked | Conf | H | — | [51] |
| T5.4 | Visual check: device count and type match the record, indicators work, signs and labels present, cables supported, fixings sound, glands and seals intact, anti-tamper effective | Test | H | — | [51] |
| T5.5 | Battery age and condition checked against the label date; replaced on the maker's interval (makers differ: 3 to 5 years, some 2 to 2.5) | Test | M | manufacturer | [191][81] |
| T5.6 | Firmware and software against current releases and the agreed patch policy; updated or deferral recorded; certificate expiries checked | Conf | H | project | [51][52] |
| T5.7 | Customer still able to operate the system; training refreshed if not | Test | H | — | [51] |
| T5.8 | Video: each image compared with its commissioning reference (focus, view, contrast, condensation); housings cleaned | Test | H | — | [51] |
| T5.9 | Video: PTZ, wipers, washers, heaters and lighting work | Test | H | manufacturer | [51] |
| T5.10 | Video: every channel recording, correct time, retention met, audit logs working | Test | H | project | [51] |
| T5.11 | Intrusion: account on test, every detector walk-tested and received at the centre, sounder and paths tested | Test | M | country, grade | [56][159] |
| T5.12 | Intrusion: glass-break detectors tested at least yearly, and after acoustic changes | Test | M | manufacturer | [192] |
| T5.13 | Access control: each door's grant, REX, held and forced alarms and lock release tested | Test | L | project | [80] |
| T5.14 | Access control: sensor-release doors' release functions tested monthly and fire and power-loss release yearly, where those codes apply | Test | H | jurisdiction | [4] |
| T5.15 | Access control: users and access levels reviewed with the owner and leavers removed | Conf | U | project | — |
| T5.16 | Work and outstanding items recorded with a completion deadline; customer signs and keeps a copy | Test | H | — | [51] |
| T5.17 | Anything disconnected or temporarily repaired recorded with the customer's signed authority | Test | H | — | [51] |


## 4. What only the combination shows

These points come from reading the areas together. They are this report's synthesis, each resting on the cited findings, and the rest of the report refers to them as insights 1 to 8.

1. **Many checks belong to something other than a device.** The research keeps landing on objects the plan models but does not attach checks to:
   - **A cable run or bus.** RS-485 termination, stub length, unit loads and the end-to-end resistance reading are properties of the whole bus, not of any one reader [24][93][92]. The same holds for a copper permanent link or a fibre link, whose certification result belongs to the link and its label [58][60].
   - **A door or opening.** The door test (grant, open, held alarm, forced alarm, REX, fire release) involves the reader, lock, contact, REX and controller together [37][40][39]. The plan already models doors as their own records linked to components.
   - **A closet or head end.** Bonding, battery dates, labels and firestops are checked per room [142][64].
   - **A system or an outside party.** Monitoring-centre signals involve the centre's operator and the account's test window [69], and fire release involves the fire alarm contractor [4].
2. **Sequence matters in a few places, and getting it wrong is the failure.** An OSDP reader must be in install mode before Secure Channel is enabled, and leaves it once keyed [17][86]. A monitoring account goes on test before signals are sent and comes off afterwards [69]. A panel's clock is set before the periodic test is enabled [67]. Discovery protocols are turned off only after the camera is in the VMS [52]. Most items are independent, but these few pairs (on test and off test, install mode in and out) are where a checklist earns its keep.
3. **Several checks produce secrets, and the plan already says secrets stay out.** Installers are told to record OSDP Secure Channel keys [14]. Device administrator passwords [52] and installer codes [67] are set and kept, and DC-09 links can carry encryption keys [164]. The plan's rule (story 5.11's warning, NFR-5) keeps site credentials out of the application. So every such check should record *that* the secret was set and stored in the owner's credential store, never the value. This is a starter-content rule, not a new feature.
4. **The values in a check come from four different authorities, and the plan's "no application-supplied threshold" rule fits only some of them.**
   - **The physics or the protocol.** For example, 120 Ω termination at both ends [24], or a 100 m PoE channel [57].
   - **The manufacturer.** For example, EOL values of 2 kΩ or 5.6 kΩ [2][3], a PIR's mounting height [156], or an analytics minimum image height [107].
   - **The code and the jurisdiction.** For example, 40 to 48 in for a sensor-release button and a 30 s unlock [4], a bell cut-off of 20 minutes in England [75], or CP-01 entry and exit times [71].
   - **The project.** For example, the retention days, the pixel-density level or the held-open time [55][103].

   Story 5.7 says no starter contains a pass threshold supplied by the application, and the PRD says not to invent universal thresholds. The research supports keeping that rule. It also shows a gap: a starter that says only "termination correct" or "EOL value per panel" leaves every project to look the value up again. One way through is for a starter check to carry a *suggested* value with its authority and source, shown as a hint. The check stays at Needs definition until an Editor accepts or changes the value. That keeps the rule (the project sets the pass value) while passing on what the research found. It needs Kevin's decision.
5. **Code-specific content splits by country and cannot be one universal starter.** Sensor-release and egress rules are US model-code content, with section numbers that move between editions [29][30]. The fire release categories are UK BS 7273-4 [31]. CP-01 applies only where US jurisdictions require it [70]. Bell cut-off is UK local-authority guidance [75]. Grades and transmission categories are EN content [72][74]. A starter library therefore needs optional packs (for example "US egress locking", "UK fire release", "CP-01 settings") that a company or project turns on. That also limits the liability of shipping code content: a pack names its source and edition, and the project confirms it.
6. **The trade's own pattern is a two-level split: one party fills in, another checks.** Commissioning practice has contractors complete prefunctional checklists and the commissioning authority write the functional tests and witness them [10][11]. The UK CCTV code has the installer run an acceptance test to a plan agreed with the customer [51]. That matches the plan's split between definitions (Editors) and recorded outcomes (technicians). It argues against letting the person recording a result also rewrite what counts as a pass on the spot.
7. **Maintenance reuses commissioning results as its baseline.** Maintenance visits compare each camera with its commissioning reference image [51], and periodic retests are measured against the commissioning baseline [56]. The plan's kept attempts and evidence (stories 5.10 and 5.11) are already the baseline a later maintenance checklist needs. Periodic re-test is a natural later feature, not a separate data model.
8. **Evidence is thinnest on everyday practical checks.** Intercom audio, echo and tamper, voltage drop under load, UPS runtime, anti-passback and test-credential clean-up came back with no source this run. REX aiming and the RS-485 meter readings rest on weak or derived evidence. The library should ship those items as "unverified, define for your project" rather than drop them. Section 3 marks them **U** or **L**.


## 5. Fit with the current plan

This section is a reading of the plan, not research evidence. It was read on 2026-12-04 and draws on:

- **`epics.md` draft 0.7:** stories 4.4, 5.1, 5.7, 5.8, 5.9, 5.10, 5.11, 5.13, 5.14, 5.16, 5.19 to 5.22, 6.10, 6.14, 7.2, 7.4, 7.6, 7.7 and 7.9.
- **PRD 1.2:** FR-7, FR-29, FR-42, FR-43, FR-49, FR-51, FR-52, FR-63, FR-64, FR-68 and FR-70.

Nothing here changes a planning document: it is input for a later `bmad-correct-course` proposal that Kevin approves.

### 5.1 What the plan already covers

The plan already has most of the *machinery* a checklist feature needs:

| What | Where |
|---|---|
| A common checklist for each project (identity and location, mounting, cable labels and connections, intended settings and associations, observed function) | FR-29; story 5.7 |
| Starters for camera (dome or bullet), reader, door contact or motion detector, intercom, switch, cabinet or light, plus a generic starter for any device type without one | FR-29; story 5.7 |
| Checks grouped as Installation, Configuration and Testing, each with task, method or conditions, and expected result, with value and tolerance where measured | story 5.7 |
| Editors set, per check, whether it applies, is required, its expected result, and whether a photo or measurement is needed. Four optional camera checks (sun, bright sources at night, a person at the far end, a person behind an obstruction) are off by default | story 5.7 |
| Every definition change kept as a version with actor and time; no starter carries an application-supplied pass threshold; concurrent edits to a definition become a conflict | story 5.7; FR-42 |
| Definitions frozen into each named revision and listed per device in the Design package | story 5.8 |
| Pass, Fail and N/A with measurements and tolerances; Needs definition cannot pass | story 5.9 |
| Attempts, retests, corrections, photo evidence | stories 5.10, 5.11 |
| A recorded change on site flags the checks it affects (a moved camera, a changed configuration, a route change flags the link checks of the devices at each end, a shared switch or supply change) | stories 5.13, 7.7 |
| A changed expectation flags Retest required | story 5.14 |
| Project and floor site checks for end-to-end operation and records, with optional starters for alarm-to-camera call-up and handover. Extra night, recovery, integration or duration checks are enabled only where scoped | FR-43; story 5.16 |
| A reliability period with stages, runs and a downtime log, for "observe for a period" checks | FR-64; stories 5.19 to 5.22 |
| Which checks are required follows the device's scope category (Work now, Inspect or test only, Reference only) | story 6.10 |
| A replacement inherits no installation evidence and no pass from its predecessor | story 6.14 |
| A pan/tilt/zoom starter (limits, controls, stored positions, return to home, bright light) | FR-63; story 7.2 |
| The field shell has no checklist template editing | story 5.1 |

**The library maps onto existing starters as follows:**

- **Reader starter:** A1, A2.
- **Camera starter:** V1 to V3, V5. Its four optional checks overlap V1 items 7 and 8 and V3 items 2 and 4.
- **PTZ starter:** V4 restates it and adds five items.
- **Door contact or motion starter:** A5, I2, I3.
- **Intercom starter:** X1.
- **Switch starter:** N1, N2.
- **Cabinet starter:** X3, X4.
- **Handover starter:** T4.

**Three facts shape the ownership question:**

- **There are only two project roles, Editor and Viewer (FR-68).** Designers and installers are both Editors, so an installer can already edit checklist definitions in the desktop workspace.
- **The field shell leaves editing out.** A phone always gets the field shell, and a tablet or laptop gets it by width and can switch (story 5.1). So "no editing in the field" today means "no editing in the field shell".
- **Checklist definitions live in each project.** The plan says "A new project has a common checklist", and there is no library above the project. The installation Administrator role (FR-68, FR-70) already exists and is the natural owner of one.

### 5.2 What is new

1. **Starter content for device types that have none.** FR-7 lists access controllers and panels, locks and strikes, request-to-exit devices, low-voltage power supplies and recorders. Today these fall back to the generic starter. The research gives a starter for each:

   | FR-7 device type | Starters |
   |---|---|
   | Controllers and panels | A3, I1 |
   | Locks and strikes | D1 |
   | Request-to-exit devices | A5 and D3 items 1 to 3 |
   | Power supplies | D4 |
   | Recorders | V6, V7 |

   Gates have no checklist in this research.
2. **Deeper starters where one exists.**
   - The reader starter covers permitted and denied behaviour. The research adds OSDP addressing, install mode, Secure Channel and reset-on-move (A1), and Wiegand legacy items (A2).
   - The camera starter gains device hardening (X5), configuration (V2), image verification against the operational requirement (V3) and analytics (V5).
   - The PTZ starter gains guard tour, moving privacy mask, auto-tracking, wiper and heater, and full-zoom items (V4).
3. **Checks attached to things other than a device.**
   - **Doors** (D2, D3). Doors are FR-49 opening records, built in story 7.4, and carry no checks today.
   - **A cable run or bus** (A4, N4, N5). Runs are FR-52, story 7.9. A route change already flags the link checks of the devices at each end (story 5.13), so a run-level check would add the bus as one unit (termination, total length, certification result).
   - **A closet** (X4). Closets are FR-51, story 7.6.
   - **The whole system** (D5, D6, I5, I7, N3, N6, T3, T4). These fit as site checks (FR-43), which today cover only project and floor.
4. **Task checklists and the handover rule.**
   - Bench staging (T1) and removal or replacement (T2) are tasks with no home today. T2 item 5 is already enforced by story 6.14.
   - FR-43 and story 5.16 say a handover check records only that an item was delivered: it accepts no file and asks for no judgement. Several T4 items are judgements: the acceptance test (item 1), the physical inspection (item 3), installer accounts removed (item 6) and the signed acceptance (item 17). These would need to be ordinary site checks with outcomes, beside the delivery-only handover checks. T4 items 8 to 12 fit the existing delivery-only form.
5. **A library above the project** that a company keeps and turns on or off per job. This does not exist today.
6. **Optional packs for code and country content** (insight 5), off by default.
7. **Suggested values with their authority** (insight 4): a decision on whether a starter may carry a hint value that stays at Needs definition until accepted.
8. **Periodic maintenance checklists** (T5), which reuse commissioning results as the baseline (insight 7).
9. **Observation-period items.** A1 item 16, A4 item 13 and V5 item 10 can use the existing reliability period (stories 5.19 to 5.22) rather than a new mechanism.

### 5.3 Who owns checklists: the options

| Option | How the trade or products do it | For | Against |
|---|---|---|---|
| **A. Designer-authored only** (today's plan, in effect: Editors define, the field shell cannot edit) | Commissioning practice: the commissioning authority writes functional tests and contractors complete checklists [10][11]. Most products keep authoring with an admin role [6][7][193] | Matches how acceptance works: the person who passes a check did not write the pass mark. Simple. Already planned | Every project starts from the same thin starters. What installers learn on site never reaches the definitions. Designers may not know every manufacturer's procedure |
| **B. A shipped library, turned on or off per job** | A commissioning tool ships 171 pre-built templates beside company and project ones [83]. Products add or remove company templates per project [6], or attach forms automatically by job type and make them required before close [8][82] | Fast start; consistent quality; matches Kevin's "canned checklists a company turns on or off" | We maintain the content. Code content varies by country and edition (insight 5), which carries a liability. One library cannot fit every company's practice |
| **C. A company writes its own library** | Procore company-level templates, built by company admins and pushed to projects [5][6]. Autodesk account templates, which project users copy rather than edit, with numbered versions and each checklist recording its template version [7] | Companies standardise to their own methods and brands. This is the documented pattern in Procore and Autodesk | Needs an installation-level editor, versioning and rules for how changes reach live projects (Autodesk and Procore both keep existing checklists at their version [9][7]). More to build |
| **D. Installers add or edit in the field** | No product read documents field users adding single items to a template-based checklist; field users comment and attach files [6]. SafetyCulture is the counter-example: new organisations since mid-2025 give every user template edit rights by default, while it warns that template edits risk breaking data [12]. ServiceTitan lets technicians add whole forms, not items [82] | Captures site reality, such as an unusual lock or a site-specific step | Weakens what a Pass means if the tester can redefine the check. Where a product allows it, the vendor warns about it. Kevin is hesitant |

**Recommendation: a layered model, B then C, with a narrow form of D.**

- **Ship a read-only starter library**, versioned, with every item marked by phase, confidence, source and what it varies by (this report's content). Code and country packs ship off.
- **At the installation (company) level**, an Administrator turns starters and packs on or off. Later, the Administrator copies and edits starters into the company's own library (option C).
- **Projects take their definitions from the enabled library** when created. Editors then adjust per project exactly as story 5.7 already allows. Existing projects keep the definitions they have. A library change reaches a project only when an Editor applies it, mirroring how camera-model template changes are applied (story 4.4).
- **In the field, a technician can add an optional check to a device or task**, either from the library or as free text. The check is marked as added in the field, with actor and time. It can never be required, and it never changes or removes an existing check or expected result. An Editor can later adopt it into the project's definitions. This keeps the trade's split (insight 6) while letting site knowledge in. It amends story 5.1's rule that the field shell has no checklist template editing: adding is allowed there, editing is not.

Confidence: medium. The product evidence mostly agrees: the company or an administrator authors, the field completes, and versions are frozen per checklist. SafetyCulture's open default is the exception. The evidence also comes from construction and field-service tools, not security-integrator tools, whose checklist behaviour was not found (see open questions).

### 5.4 Where it fits in the epics

**Recommendation:**

- **No new epic.** Make edits and new stories in Epic 5, attach door, bus and closet checks in Epic 7 beside the stories that build those objects, and put maintenance in Epic 6.
- **For the proof of concept:** the device starters, the site-check starters (including the handover split), the library switch and, if Kevin accepts it, suggested values.
- **After the proof of concept:** company library editing, bus, run and closet checks, task lists, the field addition and maintenance.

Why not a new epic: everything the research found uses Epic 5's check model as it stands: outcomes, attempts, evidence, Needs definition, flags, versions, the reliability period and the Design package. A new epic would either duplicate that model or depend on all of it. The new work is mostly content, plus a few attachment points and a library level.

Suggested split, for the correct-course proposal to weigh:

| Change | Kind | Suggested home | Proof of concept or later |
|---|---|---|---|
| Starters for the FR-7 device types that have none (controller, lock or strike, REX, power supply, recorder); deeper reader and camera starters; V4 merged into story 7.2's starter | Edit | Stories 5.7 and 7.2 (content) | Proof of concept: content only, no new mechanism |
| Starter content rule: checks that create secrets record that the secret was stored, never the value | Edit | Story 5.7 | Proof of concept |
| Suggested values with authority and source, shown as hints, check stays Needs definition until accepted | New behaviour, needs Kevin's decision | Story 5.7, or a new 5.x story | Proof of concept if Kevin accepts it; small |
| Shipped starter library at installation level, with starters and packs turned on or off by an Administrator; projects created from what is enabled | New story | Epic 5 (new story after 5.7) | Proof of concept: this is Kevin's "canned list a company turns on or off" |
| Optional code and country packs (US egress locking, UK fire release, CP-01, UK and EU intrusion, US federal buyer) | Content plus the toggle above | Same story | Ship the toggle in the proof of concept; packs can follow |
| System-level checklists as site-check starters (D5, D6, I5, I7, N3, N6, T3), and T4 split into delivery-only handover checks and ordinary site checks | Edit | Story 5.16 | Proof of concept |
| Checks attached to a door (D2, D3) | New story or edit | Epic 7 beside story 7.4 (doors and gates, FR-49), using Epic 5's model | With doors |
| Checks attached to a cable run or bus (A4, N4, N5) and to a closet (X4) | New story | Epic 7 beside stories 7.9 (cable runs) and 7.6 (closets) (FR-52, FR-51) | Later: runs and closets are extended modelling |
| Task checklists not tied to a device (T1, T2) | New story | Epic 5 | Later |
| Technician adds an optional check in the field (amends story 5.1) | New story | Epic 5 (field shell) | Later, or the last proof-of-concept story if time allows; needs the "never required" rule |
| Company edits its own library, with versions and apply-to-project | New story | Epic 5 | After the proof of concept |
| Periodic maintenance checklists on return visits (T5, and V7's later re-check) | New story | Epic 6 (existing sites and return visits) | After the proof of concept |

Confidence: medium. The fit rests on reading the plan, and the split between the proof of concept and later is a judgement about scope that Kevin owns.


## 6. Contrary evidence

No separate red-team pass was run (validation normal). The conflicts the researchers found are reported where they matter, with both sides cited:

- **Lock suppression:** fit a diode everywhere [35] against "added suppression delays unlocking" [36] and "internally suppressed, MOV not needed" [34]. The library says to check the datasheet, fit only where needed, and test release (D1 items 5 to 7).
- **RS-485 ground wire:** "do not run a bare ground between remote grounds" [1] against "a common return is needed" [25]. The library defers to the device's common terminal and isolation (A4 item 8).
- **Video levels:** IEC 62676-4:2025 replaces DORI. Axis gives no mapping and trade press maps identification to 500 px/m [48][49]. The library takes the level and edition from the design (V1 item 6).
- **PoE class 5 to 8 wattage:** Netgear gives switch-side allocations of 45 W (class 5) and 60 W (classes 6 to 8) on standard switches, and 45, 60, 75 and 90 W only on its high-power models. A search snippet attributes 40 to 71.3 W to the switch side, but those look like device-side figures [57]. The library uses only the allocation method and the switch's own datasheet.
- **UK bell cut-off:** 20 minutes in council guidance against 15 in one borough's installer document [75][163]. The library records the local value (I4 item 6).
- **Field authoring:** no product read lets field users add single items to a template-based checklist. But SafetyCulture gives every user of a new organisation template edit rights by default [12], so "products keep authoring with administrators" holds for most products read, not all. Absence in the products read is not proof that none allow it.

## 7. Recommendations

1. **Starter library (proof of concept for device and site checks).** Use section 3's checklists as starter content, each in the home the index gives it:
   - Device-attached checklists go into story 5.7. Overlapping camera items fold into the existing camera starter, and V4 merges into story 7.2's PTZ starter.
   - System-level checklists go into story 5.16's site-check starters.
   - Door, bus, run and closet checklists wait for their attachment point in Epic 7.
   - Task lists and maintenance come later.

   Ship **U** items as "define for your project", or drop them. *Basis:* the item-level confidence marks; 424 of the 493 items (86 percent) are H or M. *Feeds:* PRD FR-29 and FR-43 wording, and the acceptance criteria of stories 5.7, 5.16 and 7.2.
2. **Ownership: layered, with a narrow field addition.**
   - Ship a read-only, versioned starter library.
   - An Administrator turns starters and country packs on or off at the installation (company) level, and projects start from what is on.
   - Editors adjust per project as today.
   - Later, a company copies and edits its own library.
   - In the field shell, a technician may add an *optional* check, marked as added in the field. It is never required and never changes an existing check. This amends story 5.1.

   *Basis:* most products read have administrators author, the field complete, and versions frozen per checklist [5][7][9][8]. The trade splits the work between two parties [10][11]. Medium confidence, because SafetyCulture's open default is a counter-example [12] and no security-integrator tool was evidenced. *Feeds:* a new Epic 5 story (library and packs), a later Epic 5 story (company editing), and a field-shell story.
3. **Placement: no new epic.**
   - Epic 5 takes edits to stories 5.7 and 5.16, plus new stories for the library switch, the field addition and company editing.
   - Epic 7 takes door checks (beside story 7.4) and bus, run and closet checks (beside stories 7.9 and 7.6).
   - Epic 6 takes maintenance checklists.
   - After the proof of concept: company library editing, bus, run and closet checks, task lists, the field addition and maintenance.

   *Basis:* every finding reuses Epic 5's check model. The split in section 5.4 is a scope judgement for Kevin. *Feeds:* the `bmad-correct-course` proposal.
4. **Decide on suggested values.** Either keep starters threshold-free with Needs definition, or allow a hint value with its authority and source that an Editor must accept. *Basis:* insight 4. *Feeds:* story 5.7's "Limits and values" rule.
5. **Starter content rule for secrets.** Every check that sets a key, password or code records that it was stored in the owner's credential store, never the value. *Basis:* insight 3. This is already consistent with NFR-5 and story 5.11.

## 8. Open questions

| Question | What it would take |
|---|---|
| How security-integrator tools (SiteOwl, System Surveyor, D-Tools, simPRO, SecurityTrax) handle checklist ownership | Read their help centres or ask a user; none was reached this run |
| Whether installers want to author their own checklists, or only add site-specific items | Interviews with two or three installers or commissioning technicians; no user-voice evidence was gathered |
| Intercom audio, echo, tamper and video-at-answering-unit test methods | Read the 2N configuration manual and an Axis or Zenitel intercom manual (certificate and 404 errors this run) |
| Voltage-drop-under-load and UPS runtime methods and figures | An Altronix or LifeSafety Power application note |
| UK intrusion maintenance and handover detail (NSI NCP 120.1, EN 50131-7) | The NCP 120.1 PDF returned 401; a readable copy or BSI summary |
| EN 50131-1 grades and environmental classes; EN 50136-1 category timings; SIA DC-09 supervision intervals | Standards previews or a manufacturer's grade guide |
| Stairwell re-entry and elevator lobby conditions by edition | An Allegion iDigHardware article or a fire marshal guideline |
| A manufacturer's figure for the RS-485 A-B resistance reading | A controller commissioning note; the 60 Ω value is arithmetic from the termination rule |
| UL 294 standby levels after the 2019 revision | UL's own summary of the current edition |
| Whether the 2025 IEC 62676-4 levels map onto DORI | The standard or IEC's own summary |

## 9. Staleness map

Computed with `recon_kit.py staleness` from the claims ledger in `.memlog.md`. The windows come from the domain pack: regulatory 12 months (it says to verify on every use), standards and products 18 months, technical practice 36 months. "Past window" means the source's publication date is older than its window. Every source was still published when it was read on 2026-12-04, so those claims are current as of today but rest on old documents.

| Claim | Class | Published | Re-check by | State |
|---|---|---|---|---|
| [27] US sensor-release conditions | regulatory | 2020-11 | 2021-11 | past window: re-check against the adopted edition before shipping D2 |
| [51] NSI NCP 104.3 handover requirements | standard | 2017-11 | 2019-05 | past window: check for a newer NCP 104 issue |
| [81] UK intrusion maintenance frequency | standard | 2020-01 | 2021-07 | past window: check NCP 120 |
| [69] Monitoring account on-test procedure | technical | 2019-05 | 2022-05 | past window |
| [1] RS-485 termination | technical | 2021-05 | 2024-05 | past window (physics, low risk) |
| [35] Lock suppression diodes | technical | 2021-07 | 2024-07 | past window, disputed |
| [20] OSDP and Wiegand attack research | technical | 2023-08 | 2026-08 | past window: check for newer research |
| [25] RS-485 common return | technical | 2023-12 | 2026-12 | due now, disputed |
| [29] IBC section numbers by edition | regulatory | 2026-04 | 2027-04 | current |
| [75] English bell cut-off | regulatory | n.d. (read 2026-12) | 2027-12 | current, disputed |
| [14] SIA OSDP guidance | standard | 2026-02 | 2027-08 | current |
| [48] IEC 62676-4:2025 levels | standard | 2026-09 | 2028-03 | current |
| [5][7] Product template behaviour | product | read 2026-12 | 2028-06 | current |
| [57] PoE class allocation | technical | read 2026-12 | 2029-12 | current, disputed |

The earliest re-check date is already past (2019-05, NCP 104.3). Before any code or country pack ships, run a Refresh on the regulatory and standards rows.

## Source appendix

Every inline [n] resolves here. "Kind" is the researcher's primary or secondary call. Confidence is the researcher's rating of how well the source was read (a primary document read only through a search summary is medium at best). Each row's text is the first finding the report cites it for.

| [n] | Title (finding it supports, abridged) | Publisher | Pub date | Accessed | Kind | Confidence |
|---|---|---|---|---|---|---|
| [1] | SLLA272D: The trunk is terminated with 120 ohm resistors, one at each cable end, matched to Z0 = 120 ohm; stubs should be as short as possible. | [Texas Instruments](https://www.ti.com/lit/an/slla272d/slla272d.pdf) | May 2021 | 2026-12-04 | primary | high |
| [2] | HS2016/32/64/128 Reference Manual (search extracts): DSC PowerSeries Neo zones can be set for a single EOL (one 5.6 kΩ) or a double EOL (two 5.6 kΩ). DEOL supervision is enabled in section... | [DSC / Johnson Controls](https://www.dsc.com/neo-mft/docs/hs2016-32-64-128_rme_v1-1_en_29009047r001.pdf) | n.d. (v1.1) | 2026-12-04 | primary (search extracts) | medium |
| [3] | How Do I Program a Wired Zone on a Vista Panel? / Vista-15P/20P hardwire zones: On Honeywell/Resideo VISTA-15P/20P, zone 1 must be wired with a 2 kΩ EOL (tighter tolerance, about 100 Ω). Zones 2–8 can be programmed... | [Alarm Grid; GeoArm (dealers)](https://www.alarmgrid.com/faq/how-do-i-configure-a-wired-zone-on-a-vista-panel) | n.d. | 2026-12-04 | secondary | medium |
| [4] | Sensor release electrically locked egress doors: Manual release for sensor release: egress side, within 5 ft of the door, 40 to 48 in above floor, labelled "PUSH TO EXIT", directly cuts... | [Minnesota State Fire Marshal](https://dps.mn.gov/divisions/sfm/fire-code/fire-code-information-topic/sensor-release-electrically-locked-egress-doors) | n.d. | 2026-12-04 | primary | high |
| [5] | Create a Company Level Inspection Template; Company Inspections: Procore has inspection templates at two levels, company and project. Its documented best practice is to build templates at company... | [Procore (support)](https://support.procore.com/products/online/user-guide/company-level/inspections/tutorials/create-a-company-level-inspection-template) | n.d. | 2026-12-04 | primary | high (excerpt) |
| [6] | Project Inspections (permissions table): In Procore, creating a company-level inspection template needs Admin permission on the company Inspections tool. Creating, editing or... | [Procore (support)](https://support.procore.com/products/online/user-guide/project-level/inspections) | n.d. | 2026-12-04 | primary | high |
| [7] | Create Checklist Templates in BIM 360: In Autodesk BIM 360 / Build, project administrators create checklist templates for quality, safety, punch-list or commissioning checks.... | [Autodesk](https://help.autodesk.com/cloudhelp/ENU/BIM360D-Field-Management/files/About-Templates-and-Checklists/GUID-CA43357F-0018-458A-B49D-A66D65688319.html) | n.d. | 2026-12-04 | primary | high |
| [8] | Use form triggers: ServiceTitan form triggers attach a form to jobs of a given job type, among other triggers. A "Required" trigger stops a job advancing... | [ServiceTitan](https://help.servicetitan.com/docs/use-form-triggers.md) | n.d. | 2026-12-04 | primary | medium (excerpt) |
| [9] | Procore SOP: Inspections (customer-published company process page on Procore's site): In Procore, project templates can be changed throughout the project, but a change reaches only checklists created afterwards from that... | [Procore-hosted customer SOP](https://support.procore.com/tc/Koester/Procore_SOP/Inspections) | n.d. | 2026-12-04 | secondary | medium (excerpt) |
| [10] | A11 Commissioning Process (NY OGS master spec); 01 91 13 Systems Commissioning and Testing Overview (Kentucky FAC): In commissioning specifications, the commissioning authority (CxA) develops the functional performance test procedures, and the... | [NY Office of General Services; Commonwealth of Kentucky](https://online2.ogs.ny.gov/DNC/MasterSpec24/pdf/A11CommissioningProcess.pdf) | 2024 / 2013 | 2026-12-04 | primary (owner specs) | medium (excerpt) |
| [11] | Section 01 91 13 Commissioning (Columbia University); NY OGS; Kentucky: Contractors and subcontractors fill in and document the prefunctional (verification) checklists and do startup and initial checkout. The... | [Columbia University Facilities; NY OGS; Kentucky FAC](https://designconstruct.cufo.columbia.edu/sites/designconstruct.cufo.columbia.edu/files/content/Design%20Requirements/SECTION%20019113%20COMMISSIONING.pdf) | n.d. | 2026-12-04 | primary (owner specs) | medium (excerpt) |
| [12] | SafetyCulture help (template access): SafetyCulture warns that users with "Conduct, edit" can change a template's structure, which can cause data-access problems.... | [SafetyCulture](https://help.safetyculture.com/001074) | n.d. | 2026-12-04 | primary | medium (excerpt) |
| [13] | Open Supervised Device Protocol: OSDP was created 2008 by HID, Mercury and Lenel, owned by SIA since 2012; approved by IEC as IEC 60839-11-5:2020 (May 2020); Secure... | [Security Industry Association](https://www.securityindustry.org/industry-standards/open-supervised-device-protocol/) | n.d. | 2026-12-04 | primary | high |
| [14] | Implementing OSDP Access Control? Follow This Simple Checklist: Use OSDP Verified peripheral devices (readers). A "supports OSDP" claim does not prove interoperability, while devices on SIA's OSDP... | [Security Industry Association (SIA)](https://www.securityindustry.org/2026/02/10/implementing-osdp-access-control-follow-this-simple-checklist/) | 2026-02-10 | 2026-12-04 | primary | high |
| [15] | LibOSDP secure channel documentation: Install mode is an insecure, provisioning-time mode in which the reader accepts the published default key SCBK-D and the controller sets... | [goToMain/libosdp (open-source implementation)](https://rust-digger.code-maven.com/src/libosdp-sys-3.0.8/vendor/doc/libosdp/secure-channel.rst) | n.d. | 2026-12-04 | secondary | medium |
| [16] | Protocols / Osdp / SecureInstallMode Value: A reader manufacturer's manual says install mode allows authentication with SCBK-D, and the following osdp_KEYSET installs the SCBK and... | [Baltech (reader manufacturer)](https://docs.baltech.de/refman/cfg/protocols/osdp/secureinstallmode.html) | n.d. | 2026-12-04 | primary | medium |
| [17] | Configuring HID Signo readers for OSDP install mode (Synergis IX Deployment Guide): HID Signo readers on Genetec Synergis IX are set up in the HID Reader Manager mobile app: enable OSDP and V2 compliance, set the... | [Genetec](https://techdocs.genetec.com/r/en-US/SynergisTM-IX-Deployment-Guide/Configuring-HID-Signo-readers-for-OSDP-install-mode) | n.d. | 2026-12-04 | primary | high |
| [18] | Adding OSDP (Secure Channel) readers to a Mercury controller: OSDP readers on a Mercury controller (Synergis Cloud Link): select OSDP 2 with "Secured" on, set the address and baud rate, then run... | [Genetec](https://synergis-cloudlink-help.genetec.com/en/EN/SSW/T_SSW_AddingOSDPv2ReadersToMercuryController.html) | n.d. | 2026-12-04 | primary | high |
| [19] | Deister TSU200 reader with SIC (iProtect installation manual): Once a key is set in a reader, the system cannot clear or rewrite it, which OSDP does not allow. Clearing it requires the reader... | [TKH Security](https://tkhsecurity.atlassian.net/wiki/x/awDXQAI) | n.d. | 2026-12-04 | primary | medium |
| [20] | Breaking into secure facilities with OSDP: OSDP encryption is optional; the reader's initial capability reply is unencrypted so an attacker can force a downgrade; a controller... | [Bishop Fox](https://bishopfox.com/blog/breaking-into-secure-facilities-with-osdp) | 2023-08-09 | 2026-12-04 | secondary (security research) | high |
| [21] | BLEKey (Black Hat USA 2015); NetSPI; LRQA (search summaries): Being attached directly to the Wiegand lines lets such a device replay captured credentials and write arbitrary data (BLEKey research);... | [Black Hat / NetSPI / LRQA](https://www.blackhat.com/docs/us-15/materials/us-15-Evenchick-Breaking-Access-Controls-With-BLEKey-wp.pdf) | 2015; n.d. | 2026-12-04 | secondary (not opened) | medium |
| [22] | HID Signo Reader Install Guide PLT-03704 Rev A.4: HID Signo reader: Wiegand max 500 ft with 18 AWG (152 m), 300 ft with 20 AWG (91 m); RS-485 max bus 4,000 ft with 24 AWG (1,219 m), max... | [HID Global (distributor mirror lsc.com.au)](https://lsc.com.au/Documents/Hid%20Signo%20Installation%20Guide.pdf) | Nov 2022 | 2026-12-04 | primary | high |
| [23] | search result summaries of HID/Verkada/Schneider documents: Older HID guides (iCLASS SE RPKCL40E, CX-8525) state 500 ft at 22 AWG; other controller vendors state less (Verkada 250 ft at 22 AWG;... | [various](https://usermanual.wiki/HID-Global/RPKCL40E/info) | n.d. | 2026-12-04 | primary (not opened; search snippets only) | low |
| [24] | RS-485 Design Guide (SLLA272D), section 6 Bus Termination and Stub Length: RS-485 recommends cable with a characteristic impedance of 120 ohm. Terminate the trunk with a 120 ohm resistor at each end, with... | [Texas Instruments](https://www.ti.com/document-viewer/lit/html/SLLA272D/GUID-D689C67D-ED23-477F-BC1E-F680139458AB) | 2008-02, rev. D 2021-05 | 2026-12-04 | primary | high |
| [25] | Schneider FA221785: The RS-485 standard does not specify a ground wire, but one is needed as a return path for common-mode currents; where ground is used as... | [Schneider Electric](https://www.se.com/us/en/faqs/FA221785/) | 2023-12-19 | 2026-12-04 | primary | medium |
| [26] | Polarities for Differential Pair Signals: The RS-485 standard counts the bus as "0/ON" when VA > VB, but almost all transceiver makers label the pins the other way round, so... | [Advantech (B&B)](https://www.advantech.com/en/resources/white-papers/2fde048f-f42c-439b-b0a9-485cd548f172) | n.d. | 2026-12-04 | primary | medium |
| [27] | Doors in the means of egress: electrical locking systems permitted by the codes: Sensor release locking (2018 IBC 1010.1.9.9): a sensor near the door releases the electric lock when an approaching occupant is... | [ICC Building Safety Journal](https://www.iccsafe.org/building-safety-journal/bsj-technical/doors-in-the-means-of-egress-electrical-locking-systems-permitted-by-the-codes/) | 2020-11-02 | 2026-12-04 | primary | high |
| [28] | Decoded: Access-Controlled Egress Doors: NFPA 101 2018 retitled the section "Sensor-Release of Electrical Locking Systems" (was "Access-Controlled Egress Door Assemblies"); IBC... | [iDigHardware (Allegion)](https://idighardware.com/2017/07/decoded-access-controlled-egress-doors-august-2017/) | 2017-07-06 | 2026-12-04 | secondary (manufacturer code consultant) | high |
| [29] | Decoded: Locks on Dwelling Units and Sleeping Units: 2024 IBC/IFC special locking sections: 1010.2.10 door hardware release, 1010.2.11 sensor release, 1010.2.12 delayed egress (15 s, 30 s... | [iDigHardware (Allegion)](https://idighardware.com/?p=37430) | 2026-04-02 | 2026-12-04 | secondary (manufacturer trade) | high |
| [30] | search excerpts of iDigHardware pages and Austin Fire Dept Electrical Locking System Guideline: Section numbers move between editions (sensor release is 1010.1.9.9 in 2018, 1010.2.12 in 2021, 1010.2.11 in 2024); a fire department... | [iDigHardware / City of Austin](https://austintexas.gov/sites/default/files/files/Fire/FireMarshal/AFD%20Electrical%20Locking%20System%20Guideline.pdf) | n.d. | 2026-12-04 | secondary | medium |
| [31] | FIA Guidance on BS 7273-4:2015+A2:2023 (search excerpt); BSI product page: BS 7273-4 sets three actuation categories (A critical, B standard, C indirect) with guidance for electronically locked escape doors;... | [Fire Industry Association; BSI](https://www.fia.uk.com/static/7d26914e-2452-4d27-a818874c2c2aceb1/FIA-Guidance-on-BS-7273-4-2015-A2-2023.pdf) | 2023 | 2026-12-04 | primary | medium |
| [32] | HES 5200 Install Instructions; SECO-LARM SD-995C24 manual (search excerpts): Many electric strikes are field-convertible between fail-safe and fail-secure (e.g. HES 5200 by moving selector pins); most ship... | [HES / ASSA ABLOY; SECO-LARM](https://cdn11.bigcommerce.com/s-iqhkw55zf5/content/product-attachments/HES_5200_Install_Instructions.pdf) | 2021 (file date) | 2026-12-04 | primary | medium |
| [33] | Von Duprin 6211 electric strike installation instructions (search excerpt); Farnell strike datasheet: Strikes are commonly dual-voltage with different current per voltage (e.g. 300 mA at 12 VDC, 150 mA at 24 VDC); Allegion warns not to... | [Allegion; Farnell](https://us.allegion.com/content/dam/allegion-us-2/web-documents-2/InstallInstructions/Von_Duprin_6211_6211DS_Electric_Strike_Single_Door_Mortise_or_Cylindrical_Application_Installation_Instructions_107682.pdf) | n.d. | 2026-12-04 | primary | medium |
| [34] | Securitron Magnalock manuals (search summaries): Securitron: Magnalocks are internally suppressed, so an MOV is not needed; where an MOV is used it has no polarity and goes as close to... | [Securitron / ASSA ABLOY](https://manualmachine.com/securitron/mm15g/6894250-installation-instructions) | n.d. | 2026-12-04 | primary (not opened) | medium |
| [35] | Application Note AN-31 Lock Output Diode Protection: LifeSafety Power AN-31: inductive locks generate a reverse-polarity back-EMF spike when power is removed; good practice is a reverse... | [LifeSafety Power](https://www.lifesafetypower.com/docs/an31_diode_protection.pdf) | July 2021 | 2026-12-04 | primary | high |
| [36] | Does access control locking hardware require a diode or MOV (search summary): Alarm.com: adding an external diode or MOV to a lock with internal protection can cause delayed or failed unlocking; for 12/24 VDC... | [Alarm.com](https://answers.alarm.com/Partner/Installation_and_Troubleshooting/Access_Control/Access_Control_Entry_Exit_Devices/Access_Control_Locking_Hardware/Does_Access_Control_locking_hardware_require_a_diode_or_MOV) | n.d. | 2026-12-04 | primary (not opened) | medium |
| [37] | Door Held Open Alarm (definition): A door-held-open alarm occurs after an authorised entry when the door stays open longer than the programmed alarm shunt time. | [US DOE Directives](https://www.directives.doe.gov/terms_definitions/door-held-open-alarm) | n.d. | 2026-12-04 | primary | high |
| [38] | Bosch B9512G control panel manual (search excerpt): Shunt time lets a door be opened without the point going to alarm/trouble; an extend time can prolong strike, buzz and shunt when the... | [Bosch](https://www.manualslib.com/manual/1286448/Bosch-B9512g.html?page=231) | n.d. | 2026-12-04 | primary | medium |
| [39] | What do the different Door States in ACT mean?: "Forced" = door opened without an authorised access event; "held" is a distinct state. | [Purdue University](https://service.purdue.edu/TDClient/32/Purdue/KB/Article/2351/What-do-the-different-Door-States-in-ACT-mean) | n.d. | 2026-12-04 | secondary | medium |
| [40] | Electronic Access Door Commissioning Form (search excerpt): An owner's door commissioning form checks: activate REX, hold the door open and confirm the held alarm, confirm reader piezo / local... | [Missouri S&T Design & Construction](https://designconstruction.mst.edu/media/campussupport/designconstruction/documents/contractordocuments/Electronic%20Access%20Door%20Commissioning%20Form%20(1).pdf) | 2016, mod. 2025 | 2026-12-04 | secondary (owner spec) | medium |
| [41] | Altronix installation manuals AL201ULB, AL600ULXB, AL400UL, AMC series (search summaries): Altronix access power supplies: AC fail and low battery supervision are form C relay contacts (some add battery-presence supervision);... | [Altronix](https://s3.amazonaws.com/s3-absupply-net/pdf/altronix_al600ulxb_inst.pdf) | n.d. | 2026-12-04 | primary (not opened) | medium |
| [42] | Altronix manuals (search summaries): Altronix fire alarm interface: dry trigger input (AL175ULX); NC, NO or polarity-reversal input from an FACP signalling circuit (ACMCBJ... | [Altronix](https://www.altronix.com/library/pdf/installation_instructions/ACMCBJseries.pdf) | n.d. | 2026-12-04 | primary (not opened) | medium |
| [43] | Decoded: Code requirements for UL 294 (Doors & Hardware Dec 2015): UL 294 rates standby power in four levels: I none, II at least 30 min, III at least 2 h, IV at least 4 h; level should be marked on... | [iDigHardware (Allegion)](https://idighardware.com/2015/11/decoded-code-requirements-for-ul-294-standard-for-access-control-system-units-december-2015/) | 2015-11 | 2026-12-04 | secondary | medium |
| [44] | UL 294 product page; Intertek UL 294 notice: UL 294 current edition is Ed. 8 (2023); a 2019 revision changed standby power requirements and added controlled/delayed egress and PoE... | [ANSI webstore; Intertek](https://www.intertek.com/life-safety-security/standards/ul-294/) | 2023 / 2019 | 2026-12-04 | primary | medium |
| [45] | IACR ePrint 2023/450; IPVM card copier test / HID 125 kHz reports (summaries): 125 kHz prox cards send a fixed, unencrypted number that cheap copiers clone; this cannot be fixed by firmware or software. | [IACR; IPVM](https://eprint.iacr.org/2023/450.pdf) | 2023 | 2026-12-04 | secondary (research / trade) | high |
| [46] | Legacy access card migration guide: While a multi-technology reader still accepts legacy prox, a cloned legacy badge still opens the door; set a date to switch legacy... | [NHI Mgmt Group](https://nhimg.org/legacy-access-card-migration-guide) | n.d. | 2026-12-04 | secondary | medium |
| [47] | HID Standard Profile makes Seos as vulnerable as 125 kHz for downgrade attack: Seos/iCLASS SE can be downgraded on readers left with 125 kHz/legacy fallback enabled; mitigation is disabling legacy fallback in reader... | [IPVM](https://new.ipvm.com/reports/seos-downgrade) | n.d. | 2026-12-04 | secondary | medium |
| [48] | Pixel density based on IEC 62676-4:2025: IEC 62676-4:2025 replaces DORI with seven levels: Overview 20 px/m, Outline 40, Discern 80 (low pixel density object, LPDO); Perceive... | [Axis Communications](https://whitepapers.axis.com/en/pixel-density-based-on-iec-62676-4-2025) | 2026-09 | 2026-12-04 | primary | high |
| [49] | Hikvision aligns with OODPCVS: Axis gives no numeric mapping between the 2014 and 2025 levels. Secondary press says that identifying a person or reading a plate moves... | [SecurityInformed](https://www.securityinformed.com/news/hikvision-aligns-oodpcvs-modern-security-co-3425-ga.1768487958.html) | n.d. | 2026-12-04 | secondary | medium |
| [50] | CAST resources for the crime prevention industry: The UK Home Office/CAST CCTV test kit includes a 12-face identification test, a 9-segment registration plate legibility test, a colour... | [UK Home Office / gov.uk](https://www.gov.uk/guidance/cast-resources-for-the-crime-prevention-industry) | 2013, updated 2016-08-26 | 2026-12-04 | primary | high |
| [51] | NCP 104.3 s.9: Image chain consistency (live, replay and export) should be tested under best-case and worst-case lighting, and testing must cover the... | [NSI](https://www.nsi.org.uk/wp-content/uploads/2018/11/NCP-104.3-Code-of-Practice-Design-Installation-and-Maintenance-CCTV-Nov-2017.pdf) | 2017-11 | 2026-12-04 | primary | high |
| [52] | AXIS OS Hardening Guide: Hardening starts from factory default, then the device is upgraded to the latest firmware on an LTS or active track. Firmware is signed... | [Axis Communications](https://help.axis.com/axis-os-hardening-guide) | 2026-11 | 2026-12-04 | primary | high |
| [53] | Securing Network Infrastructure Devices (ST18-001): Segment networks by role/function and use VLAN ACLs to block traffic between VLANs; limit lateral (peer-to-peer) communication. | [CISA](https://cisa.gov/tips/st18-001) | page states 2006-09-06 (archived) | 2026-12-04 | primary (government) | high |
| [54] | Initial configuration tasks list (XProtect 2022 R2): VMS initial configuration order: check storage and archiving settings for each recording server, detect hardware, configure cameras,... | [Milestone Systems](https://doc.milestonesys.com/2022R2/en-US/standard_features/sf_mc/sf_mcnodes/sf_0optionsmenus/mc_initialconfigurationtasks.htm) | 2022 | 2026-12-04 | primary | high |
| [55] | 12 best practices for Milestone XProtect: Check DNS resolution of the core components, time synchronisation across all devices (evidential value), and firewall exceptions for... | [Milestone](https://www.milestonesys.com/articles/best-practices-milestone-xprotect/) | 2024-12-17 | 2026-12-04 | primary | high |
| [56] | EPA 817-R-12-002, App. A.6–A.7: The EPA's sample video server and workstation forms cover: software restarts after a reboot; an alarm is raised on video loss; recording... | [US EPA](https://19january2021snapshot.epa.gov/sites/static/files/2015-06/documents/commissioning_security_systems_for_drinking_water_utilities.pdf) | 2012-02 | 2026-12-04 | primary | high |
| [57] | Power over Ethernet (PoE) standards and compatibility: PoE classes and power: class 1 PD 0.44-3.84 W / PSE 4.0 W; class 2 PD 3.84-6.49 W / PSE 7.0 W; class 0 and 3 PD up to 12.95 W / PSE 15.4... | [Netgear](https://kb.netgear.com/12902/Power-over-Ethernet-PoE-standards-and-compatibility) | n.d. | 2026-12-04 | primary (manufacturer) | high |
| [58] | What's the Difference Between Channel and Component Standards?: Testing the permanent link is recommended; channel tests have more headroom and can hide patch cord faults; swapping cords after a... | [Fluke Networks](https://www.flukenetworks.com/blog/cabling-chronicles/whats-difference-between-channel-and-component-standards) | 2020-11-04 | 2026-12-04 | primary (manufacturer) | high |
| [59] | Single Connector Permanent Link - DTX (snippet): Using a "golden patch cord" to approximate permanent-link testing is not recommended for warranty testing. | [Fluke Networks](https://ko.flukenetworks.com/knowledge-base/dtx-cableanalyzer/single-connector-permanent-link-dtx-cableanalyzer) | n.d. | 2026-12-04 | primary (snippet only) | medium |
| [60] | Fiber Optic Power Loss Budget - FTI Packages: Loss budget example: 0.75 dB per mated connector, 0.3 dB per splice, multimode fibre 3.5 dB/km at 850 nm and 1.5 dB/km at 1300 nm; a 50... | [Fluke Networks](https://www.flukenetworks.com/knowledge-base/fti-packages/fiber-optic-power-loss-budget-fti-packages) | 2014-04-03 | 2026-12-04 | primary | high |
| [61] | Standard Compliant Certification Best Practices (white paper): Inspect every end face before connecting, including test reference cords, patch cords, connectors and the tester's own ports; if dirty... | [Fluke Networks](https://flukenetworks.com/createpdf/en/edocs/white-paper-standard-compliant-certification-best-practices) | n.d. | 2026-12-04 | primary | medium (search summary) |
| [62] | What is Fiber Inspection?: "Inspect Before You Connect" four steps: inspect, clean if dirty, re-inspect, connect only when both ends are clean. | [VIAVI Solutions](https://www.viavisolutions.com/en-uk/what-fiber-inspection) | n.d. | 2026-12-04 | primary (test-equipment manufacturer) | medium |
| [63] | ANSI/TIA-606-B cable labeling standards; TIA-606-C: TIA-606: every cable (and pathway) is labelled at both ends, and each label identifies the termination points; labels must be legible... | [DuraLabel; Brady](https://resources.duralabel.com/articles/ansi-tia-606-b-cable-labeling-standards) | n.d. | 2026-12-04 | secondary (vendor summary) | medium |
| [64] | A standard labeled with logical solutions; ANSI/TIA-606-B approved; TIA-606-C (Brady): TIA-606 Class 2 covers a single building with multiple telecom spaces; Class 2 administers horizontal links, grounding/bonding,... | [Cabling Installation & Maintenance; Brady](https://www.cablinginstall.com/home/article/16466183/a-standard-labeled-with-logical-solutions) | 2012 / n.d. | 2026-12-04 | secondary | medium |
| [65] | AXIS Network Switches Hardening Guide: Switch hardening for surveillance networks: administratively disable unused ports; enable per-port limit control (number of MAC/VLAN... | [Axis Communications](https://help.axis.com/axis-network-switches-hardening-guide) | 2026-10 (v1.0 2022-09) | 2026-12-04 | primary | high |
| [66] | Multicast Forwarding: IGMP Snooping Querier; Layer 2 Multicast and Troubleshooting: IGMP snooping needs an IGMP querier; without one membership is incomplete and snooping is unreliable. A switch querier serves a Layer 2... | [Cisco (small business switch help); Cisco Meraki](https://www.cisco.com/assets/sol/sb/Switches_Emulators_v2_3_5_xx/help/250/tesla_250_olh/ts_multicast_forwarding_14_06.html) | n.d. | 2026-12-04 | primary | high |
| [67] | VISTA-15P/15PSIA/20P/20PSIA Installation and Setup Guide: VISTA: loss of communication with a zone expander or wireless receiver shows "CHECK xx", where xx is the device address. Fixed-word... | [Honeywell/Resideo](https://alarmgrid.com/documents/honeywell-vista-15p-15psia-20p-and-20psia-install-guide) | n.d. | 2026-12-04 | primary (mirror) | high |
| [68] | DSC HS2032 manual, "Double End of Line (DEOL) Resistors" (ManualsLib): DSC DEOL loop states by resistance: 0 Ω shorted (tamper), 5,600 Ω contact closed, 11,200 Ω contact open, infinite broken wire (tamper). | [DSC](https://www.manualslib.com/manual/1293156/Dsc-Hs2032.html?page=5) | n.d. | 2026-12-04 | primary (via mirror) | medium |
| [69] | SOP ALR-002 NRMA Alarm Account Testing; How to test alarm signals: Before testing, the technician calls the monitoring centre (or uses the dealer portal), gives the account number and passcode, and has... | [US Navy CNRMA; GeoArm](https://cnrma.cnic.navy.mil/Portals/81/CNRMA/Documents/SOP%20ALR-002%20ver%201_0%2009MAY19%20NRMA%20Alarm%20Account%20Testing.pdf) | 2019-05-09 | 2026-12-04 | primary (government SOP) / secondary | high |
| [70] | ANSI/SIA CP-01-2019 Standard: ANSI/SIA CP-01-2019 is the current ANSI-approved revision of the false-alarm reduction standard. It covers event recognition,... | [Security Industry Association](https://www.securityindustry.org/industry-standards/ansi-sia-cp-01/) | n.d. (2019 revision) | 2026-12-04 | primary | high |
| [71] | Easy Series (ICP-EZM2) Installer Guide, 7.0 Reference Materials, SIA CP-01 table (ManualsLib mirror): CP-01 para 4.2.2.1: exit time must be programmable from 45 s to 2 min (255 s max). The panel ships at 60 s, which is also the... | [Bosch Security Systems](https://Manualslib.com/manual/835624/Bosch-Icp-Ezm2.html?page=70) | n.d. | 2026-12-04 | primary (manufacturer, via mirror) | medium |
| [72] | EN 50136-1:2012 catalogue / sample: EN 50136-1 defines ten alarm transmission system categories: SP1 to SP6 (single path) and DP1 to DP4 (dual path, with alternate paths).... | [CENELEC (via iTeh)](https://standards.iteh.ai/catalog/standards/clc/f655e4d2-aa75-419f-8e2d-f971b0790359/en-50136-1-2012) | 2012 | 2026-12-04 | primary (catalogue) | medium |
| [73] | BS 8243 preview: BS 8243:2021 is the code of practice for designing, installing and configuring intruder and hold-up alarm systems that generate... | [BSI (ANSI webstore preview)](https://webstore.ansi.org/preview-pages/BSI/preview_30411821.pdf) | 2021 | 2026-12-04 | primary (preview) | medium |
| [74] | PD 6662 preview: PD 6662:2017 replaced PD 6662:2010 (withdrawn 31 May 2019). A compliance claim should state the security grade and the notification... | [BSI (ANSI webstore preview)](https://webstore.ansi.org/preview-pages/BSI/preview_30344811.pdf) | 2017 | 2026-12-04 | primary (preview) | medium |
| [75] | Intruder Alarms (council pages: Test Valley, Somerset): English council guidance: alarms should have an automatic cut-out that silences **both internal and external sounders** within 20... | [UK local authorities](https://www.testvalley.gov.uk/housingandenvironmentalhealth/environmentalprotection/noisenuisance/intruder-alarms) | n.d. | 2026-12-04 | primary (government guidance) | medium |
| [76] | 2N IP Configuration Manual 2.49; 2N wiki SIP page (search snippets; direct fetch failed on certificate): On a 2N IP intercom, each SIP account shows a Registration State (unregistered, registering, registered, unregistering) and a Failure... | [2N](https://wiki.2n.com/download/attachments/104869246/2N_IP_Configuration_Manual_EN_2.49.pdf) | n.d. | 2026-12-04 | primary | medium |
| [77] | 2N configuration docs (search snippets); ProVu guide: On 2N switch (door relay) settings, the output type must suit the lock ("Normal" usually for fail-secure, "Inverted" for fail-safe). A... | [2N / ProVu](https://blog.provu.co.uk/2n-ip-intercoms-basic-configuration-guide/) | 2021-01-19 | 2026-12-04 | secondary | medium |
| [78] | IX Series Application Note: Configuring Door Release: Aiphone IX: by default, initial programming can let every master release every door. To partition door release, enter the same... | [Aiphone](https://www.aiphone.com/wp-content/uploads/IX-Series-Configuring-Door-Release.pdf) | n.d. | 2026-12-04 | primary | high |
| [79] | Power surges (white paper): Use shielded cable (STP) for surge protection; the shield only diverts surge energy if it has an unbroken path to ground through the PoE... | [Axis](https://whitepapers.axis.com/cs-cz/power-surges) | n.d. | 2026-12-04 | primary | high |
| [80] | Master Specification 28 1300 Access Control, s.3: Owner specification: the contractor demonstrates the access control system to the owner's representative. As-built drawings (.rvt, .dwg,... | [University of Houston](https://www.uh.edu/facilities-planning-construction/vendor-resources/owners-design-criteria/master-specs/28-1300-access-control-08.2023.pdf) | 2023-08 | 2026-12-04 | primary | high |
| [81] | Do I need a maintenance contract?: Alarm systems that signal to an approved alarm receiving centre (ARC) should be serviced twice a year, and audible-only systems once a... | [NSI](https://nsi.org.uk/?p=23415) | 2020-01-20 | 2026-12-04 | primary | high |
| [82] | Use form triggers; Add technician forms in ServiceTitan Mobile: In ServiceTitan, a form becomes required only when its trigger tag is already on the job, and the check runs at job completion. Forms... | [ServiceTitan](https://help.servicetitan.com/docs/add-technician-forms-in-servicetitan-mobile.md) | n.d. | 2026-12-04 | primary | medium (excerpt) |
| [83] | Manage and use templates in the Template Center: CxPlanner's Template Center draws on personal templates, company templates, project-specific templates and a vendor library of 171... | [CxPlanner (help)](https://help.cxplanner.com/en-us/article/manage-and-use-templates-in-the-template-center-16ho0v7/) | n.d. | 2026-12-04 | primary | medium (excerpt) |
| [84] | 01 91 13 General Commissioning Requirements (Univ. of Houston); Kentucky 01 91 13: Some owner specs require contractors to review and accept the CxA's test procedures (Houston), or require final functional test... | [University of Houston; Kentucky FAC](https://www.uh.edu/facilities-planning-construction/vendor-resources/owners-design-criteria/master-specs/pdf/01-91-13-fl-general-commissioning-reqmts.pdf) | n.d. / 2013 | 2026-12-04 | primary (owner specs) | medium (excerpt) |
| [85] | SIA OSDP Verified: OSDP Verified tests a device's conformance to the SIA OSDP standard and related performance profiles; verified products are listed on... | [Security Industry Association](https://www.securityindustry.org/industry-standards/open-supervised-device-protocol/sia-osdp-verified/) | n.d. | 2026-12-04 | primary | high |
| [86] | How to enable Secure Channel with OSDP readers: Put the reader in Install Mode before enabling Secure Channel, or the reader cannot set up the secure link. (extract) | [Genea (cloud access control vendor)](https://help.getgenea.com/en/articles/11456264-how-to-enable-secure-channel-with-osdp-readers) | n.d. | 2026-12-04 | primary | medium |
| [87] | Enabling OSDP Secure Channel readers on AXIS A1601 controllers (search summary): Genetec Synergis with AXIS A1601 (firmware 1.84.4+): tick "Reader is OSDP", choose connection setting "Encrypted"; reuse an existing key... | [Genetec / Axis](https://techdocs.genetec.com/r/en-US/SynergisTM-Appliance-Configuration-Guide-11.4.1/Enabling-OSDP-Secure-Channel-readers-on-AXIS-A1601-controllers) | n.d. | 2026-12-04 | primary (search summary, page not opened) | medium |
| [88] | LibOSDP: Commands and Replies: OSDP commands/replies: osdp_LED (0x69) reader LEDs; osdp_BUZ (0x6A) buzzer; osdp_LSTAT/LSTATR local status; osdp_ISTAT/ISTATR inputs;... | [LibOSDP project](https://doc.osdp.dev/protocol/commands-and-replies.html) | n.d. | 2026-12-04 | secondary | medium |
| [89] | Understanding Card Data Formats (white paper): H10301 26-bit format: even parity bit, 8-bit facility code, 16-bit card number (1 to 65,535), odd parity bit; facility code range given... | [HID Global (hosted copy)](https://wcm-cce.cldnet.analog.com/media/en/technical-documentation/tech-articles/hid-understanding_card_data_formats-wp-en.pdf) | n.d. | 2026-12-04 | primary | medium |
| [90] | 281300 Access Controls System Design Guidelines (search snippet only): Owner guideline: usernames and passwords on control panels must not stay at the defaults. The owner provides login credentials, and... | [University of Missouri System (Missouri S&T)](https://umsystem.edu/sites/default/files/media/fa/fpd/docs/281300%20Access%20Controls%20System%20Design%20Guidelines_MST%20only.pdf) | n.d. | 2026-12-04 | primary | low |
| [91] | Mercury LP1502 Installation Guide: The Mercury LP1502 has eight inputs (door contacts, exit buttons, alarm contacts), each configurable as supervised or unsupervised. A... | [HID Global / Mercury Security](https://manualshive.com/en/manual/hid/mercury-lp1502/2129455?page=14) | 2021-06 | 2026-12-04 | primary (third-party copy) | medium |
| [92] | RS-485 Quick-Start Sheet / Design Guide: Daisy chain is the preferred topology. Without termination, the whole bus behaves as one large stub, which limits bandwidth. (extract) | [Texas Instruments](https://e2e.ti.com/cfs-file/__key/telligent-evolution-components-attachments/00-138-00-00-00-20-73-38/RS_2D00_485-Quick_2D00_Start-Sheet.pdf) | n.d. | 2026-12-04 | primary | medium |
| [93] | RS-485 Design Guide (SLLA272), and FAQ FA221785: A unit load is about 12 kohm, and standard drivers must drive 32 unit loads. Fractional-load transceivers (for example 1/4 UL) allow... | [Texas Instruments; Schneider Electric](https://www.se.com/ca/en/faqs/FA221785/) | n.d. | 2026-12-04 | primary | medium |
| [94] | AN-960 RS-485/RS-422 Circuit Implementation Guide: Terminate RS-485 at the master node and at the slave node farthest from the master. (extract) | [Analog Devices](https://analog.com/en/resources/app-notes/an-960.html) | n.d. | 2026-12-04 | primary | medium |
| [95] | AN1986 External Fail-Safe Biasing of RS-485 Networks: External fail-safe biasing holds an idle or open bus in a known state. On long buses, biasing at both ends keeps VAB constant. (extract) | [Renesas (Intersil)](https://renesas.com/en/document/apn/an1986-external-fail-safe-biasing-rs-485-networks) | n.d. | 2026-12-04 | primary | medium |
| [96] | SSZTCC0; SLYT514: Bias resistor values depend on the receiver's maximum threshold. The main drawback of failsafe biasing is common-mode loading, and... | [Texas Instruments](https://ti.com/lit/pdf/slyt514) | n.d. | 2026-12-04 | primary | medium |
| [97] | ds16f95qml polarity issue / SLLA572: A TI engineer on TI's forum confirms the A/B naming difference and says connections do not normally need reversing. Some transceivers... | [Texas Instruments (E2E forum, app note)](https://e2e.ti.com/support/interface-group/interface/f/interface-forum/1321330/ds16f95qml-polarity-issue-for-a-b-positive-negative) | n.d. | 2026-12-04 | secondary | medium |
| [98] | Access Expert supervised inputs EOL resistor configuration: Two-resistor (series/parallel) EOL wiring detects both short and open. Resistor placement differs between controller families (Continuum... | [Schneider Electric community](https://community.se.com/t5/Building-Automation-Knowledge/Access-Expert-supervised-inputs-EOL-resistor-configuration/ta-p/375445) | n.d. | 2026-12-04 | secondary | medium |
| [99] | Altronix AL400ULXJ, AL1024ULXB2, AL175ULX, AL1024ULACM installation guides (search excerpts): Access control power supplies: standby batteries must match the output voltage setting; battery size comes from a worksheet / table of... | [Altronix](https://www.altronix.com/library/pdf/installation_instructions/AL400ULXJ.pdf) | various | 2026-12-04 | primary | medium |
| [100] | Securitron M32/M62/M82B and M370/M380 installation instructions (search excerpts): Maglock bond sensor (BondSTAT) gives an SPDT dry contact reporting lock bond status to access control or alarm (30 VDC, 1 A max);... | [Securitron / ASSA ABLOY](https://manualmachine.com/securitron/m62f/6895498-installation-instructions) | Rev F 2011 / Rev G | 2026-12-04 | primary | medium |
| [101] | iDigHardware search results: NFPA 101 numbering differs by edition (7.2.1.6.2 or 7.2.1.6.3 in different posts); permission comes from the occupancy chapters;... | [iDigHardware](https://idighardware.com/sla/) | n.d. | 2026-12-04 | secondary | medium |
| [102] | Avoiding nuisance door forced open alarms: A REX sensor that keeps re-triggering keeps forced-door alarms shunted until relock; REX sensor placement/timing causes nuisance or... | [Schneider Electric community](https://community.se.com/t5/Building-Automation-Knowledge/Avoiding-nuisance-door-forced-open-alarms/ta-p/6017) | n.d. | 2026-12-04 | secondary | low |
| [103] | Door held open, contact, request to exit troubleshooting: Troubleshooting guidance: test the real outcome at the door first, then the app/cloud path separately; set held-open time to the... | [Security Wholesalers (AU)](https://www.securitywholesalers.com.au/guides/technical-support-guides/access-control-support/door-held-open-contact-request-to-exit-troubleshooting/) | n.d. | 2026-12-04 | secondary | medium |
| [104] | Configuring Mercury door forced open shunting on doors: Mercury door-forced shunt timer (DoorForceOpenShunt) ignores door-forced events for a per-door time in seconds; default 0 disables; it... | [Genetec](https://synergis-cloudlink-help.genetec.com/en/SCL_ConfiguringMercuryDoorForcedOpenShuntingOnDoors.html) | n.d. | 2026-12-04 | primary | high |
| [105] | Why we've amended the actuation of release mechanisms for doors standard: BS 7273-4 A1:2021 addressed confusion between red fire alarm call points and door release units on electronically locked doors, which... | [BSI](https://knowledge.bsigroup.com/articles/why-weve-amended-the-actuation-of-release-mechanisms-for-doors-standard) | 2021 | 2026-12-04 | primary | medium |
| [106] | HID 26-bit credentials format H10301: Ordering compatible credentials requires the format (e.g. H10301), the site facility code and the starting card number. | [ID Enhancements (reseller)](https://www.id-enhancements.com/hid-26bit-credentials-format-h10301/) | n.d. | 2026-12-04 | secondary | medium |
| [107] | AXIS Perimeter Defender: Perimeter analytics placement: minimum mounting height depends on detection distance (2.5 m for 20 m up to 6 m for 500 m). The image... | [Axis](https://help.axis.com/en/axis-perimeter-defender) | 2026-03 | 2026-12-04 | primary | high |
| [108] | PTZ Configuration (NVR manual); PTZ OSD manual: PTZ privacy masks vary. Some stay fixed to the scene through pan, tilt and zoom; on older designs the mask appears only when the camera... | [Milesight; Clinton Electronics](https://www.milesight.com/support/download/document-center/nvr-series/web/en/user-manual/ptz-configuration.html) | n.d. / 2017 | 2026-12-04 | primary | medium |
| [109] | The Rotakin conundrum / CCTV guide: Rotakin is a 1.6 m human-silhouette test target from the UK Police Scientific Development Branch, introduced in 1994. | [IFSEC Global](https://www.ifsecglobal.com/video-surveillance/the-rotakin-conundrum/) | n.d. | 2026-12-04 | secondary | medium |
| [110] | AXIS P5676-LE / P3224-V user manuals: A PTZ preset is a stored pan/tilt/zoom position. A guard tour cycles through presets in a fixed or random order with set dwell times.... | [Axis (hosted on manualslib)](https://www.manualslib.com/manual/3236125/Axis-P5676-Le.html?page=31) | n.d. | 2026-12-04 | primary (third-party host) | medium |
| [111] | How to set PTZ control; PTZ Configuration: A PTZ returns to home after a configurable idle time, and a value of zero disables the return. | [Uniview; Milesight](https://www.uniview.com/res/201905/30/20190530_1728640_How-to-set-PTZ-control_850816_168459_0.pdf) | 2019 | 2026-12-04 | primary | medium |
| [112] | XProtect VMS Deployment Best Practice Guide (MCIT): Milestone's deployment guide covers preparing storage, checking access to remote storage (the service account needs full file access on... | [Milestone](https://download.milestonesys.com/MTSKB/KB000012496/XProtect-VMS-Deployment-Best-Practice-Guide-MCIT.pdf) | n.d. | 2026-12-04 | primary | medium (search snippet only) |
| [113] | Learn About PoE (snippet) / Power over Ethernet: 802.3af/at devices are Type 1 (classes 0-3) or Type 2 (class 4); 802.3bt devices are Type 3 (classes 5-6) or Type 4 (classes 7-8). | [Microchip / Wikipedia](https://developerhelp.microchip.com/xwiki/bin/view/applications/ethernet/poe/standards/) | n.d. | 2026-12-04 | primary (snippet only) | medium |
| [114] | PoE copper cables tech brief (snippet): TSB-184-A limits temperature rise at the centre of a PoE cable bundle to 15 degrees C; rise depends on bundle size, current, number of... | [Panduit](https://distributorportal.panduit.com/content/dam/panduit/en/landing-pages/NI-ENT-PoECopperCablesCOTB05.pdf) | n.d. | 2026-12-04 | primary (snippet only) | medium |
| [115] | A practical approach to implementing power delivery over structured cabling: Example from TSB-184-A tables: Cat 5e, all pairs at 600 mA, 20 C ambient, 15 C rise reached at about 61 cables in air or 37 in conduit;... | [Cabling Installation & Maintenance](https://www.cablinginstall.com/connectivity/article/16467760/a-practical-approach-to-implementing-power-delivery-over-structured-cabling) | n.d. | 2026-12-04 | secondary | medium |
| [116] | Power over Ethernet FAQ (snippet): TSB-184-A and ISO/IEC TS 29125 recommend Cat 6A for 4-pair PoE because it allows larger bundles for a given current and ambient. | [CommScope](https://Commscope.com/globalassets/digizuite/3162-power-over-ethernet-faq-co-112026-en.pdf) | 2026-11 (file name) | 2026-12-04 | primary (snippet only) | medium |
| [117] | TIA-606-C standard requirements for cable-plant administration (snippet); AKCP 606-D: Permanent records must cross-reference all identifier information; TIA-606 has editions B, C and D, so check which edition the project... | [Cabling Installation & Maintenance; AKCP](https://www.cablinginstall.com/cable/article/14035166/tia-606-c-standard-requirements-for-cable-plant-administration) | n.d. | 2026-12-04 | secondary | medium |
| [118] | IP Video Surveillance Design Guide: Resolution (with frame rate and compression) drives camera bandwidth; the design guide has sections on bandwidth requirements and LAN... | [Cisco](https://www3-realm.cisco.com/en/US/docs/solutions/Enterprise/Video/IPVS/IPVS_DG/IPVSchap4.html) | n.d. (legacy) | 2026-12-04 | primary | low (page timed out; search snippet only) |
| [119] | Determining camera bandwidth / 7 Questions to Ask in Bandwidth Calculation: Identify bandwidth usage at various locations on the network as part of design. | [SecurityInfoWatch](https://www.securityinfowatch.com/video-surveillance/article/10892478/determining-camera-bandwidth?page=2) | n.d. | 2026-12-04 | secondary | low |
| [120] | 2020 National Electrical Code and data/comm cables; Cable jacket ratings, uses and substitutions: NEC communications cables (Article 800): CMP, CMR, CMG, CM, CMX; Class 2/3 cables (Article 725): CL2P/CL2R/CL2/CL2X, CL3P/CL3R/CL3/CL3X,... | [Cabling Installation & Maintenance; Cables To Go](https://www.cablinginstall.com/design-install/article/14071222/2020-national-electrical-code-and-datacomm-cables) | 2020 / n.d. | 2026-12-04 | secondary | medium |
| [121] | Construction Products Regulation (CPR); CPR - the cable as a supporting pillar in fire protection: EU CPR Euroclasses for data cables: B2ca (highest for sheathed cables), Cca, Dca, Eca (lowest); B2ca/Cca/Dca are tested to EN 50399 and... | [Wieland Electric; Lapp Group](https://www.wieland-electric.com/en/home/construction-products-regulation/) | n.d. | 2026-12-04 | primary (manufacturers) | high |
| [122] | Unshielded Twisted Pair Cabling Installation Practices: Pulling tension should not exceed 110 N (25 lbf) for 4-pair cables. | [ETC support](https://support.etcconnect.com/ETC/FAQ/Unshielded_Twisted_Pair_Cabling_Installation_Practices) | n.d. | 2026-12-04 | secondary (manufacturer of other equipment, citing TIA) | medium |
| [123] | Installation Guidelines for Telecommunications Cable: An owner's installation spec: Cat 6A horizontal bend radius 4x diameter; tensile load at most 25 lb; ties must not strain or compress... | [Montana State University UIT](https://montana.edu/uit/wiringguidelines/install-guide-tele-cable.html) | n.d. | 2026-12-04 | secondary (owner specification) | high (for what the owner requires) |
| [124] | Copper cable installation guidelines: Minimum bend radius for UTP horizontal cable is 4 times the cable diameter. | [Black Box](https://blackbox.com/en-au/insights/black-box-explains/copper-cable/copper-cable-installation-guidelines) | n.d. | 2026-12-04 | secondary (vendor explainer) | medium |
| [125] | Obey the Bend: Bending Radius of Cable: 4x OD is the static bend radius for U/UTP where the manufacturer gives no figure. Store slack in a figure-8 while keeping the minimum... | [trueCABLE (author listed as Fluke CCTT certified)](https://truecable.com/blogs/cable-academy/minimum-bend-radius) | n.d. | 2026-12-04 | secondary | medium |
| [126] | How much separation is required between communications cables and power cords?: TIA-569-C addresses separation between telecom and power cables; the distance varies and is not given in the FAQ. | [Schneider Electric](https://www.se.com/uk/en/faqs/FA235449/) | n.d. | 2026-12-04 | primary | low |
| [127] | Installing Cable: For RJ-45 terminations, untwist no more than 1 in (2.54 cm) of the cable. | [Extreme Networks documentation](https://documentation.extremenetworks.com/summit-old/GUID-528A58EA-7393-4DDB-9E54-68E8EF8B5E32.shtml) | n.d. | 2026-12-04 | primary (network equipment manufacturer, generic advice) | medium |
| [128] | Permanent link adapter guide (snippet): Permanent link length limit is 90 m for Cat 5e/6/6A (ISO Class D/E/EA/FA) and 24 m for Cat 8. | [Fluke Networks](https://s3.amazonaws.com/download.flukenetworks.com/Download/Asset/7002344-b-en.pdf) | n.d. | 2026-12-04 | primary (snippet only) | medium |
| [129] | Category 6 cable; Belden Cat 6 techdata: A Cat 6 permanent link is about 90 m of solid horizontal cable; patch cords make up the rest of the 100 m channel. Current spec family... | [Wikipedia; Belden](https://www.wikipedia.org/wiki/Cat_6A) | n.d. | 2026-12-04 | secondary / primary | medium |
| [130] | 6 essential tips testing guide / Right way to certify fibre (snippets): Fibre: end-face contamination is the leading cause of link failure; inspect both sides of every mated pair, including test reference... | [Fluke](https://images.a.fluke.com/Web/FlukeCorporation/{43a687de-46d9-4cb0-9f6b-21055226e0c1}_net-260271-emea-en-6-essential-tips-testing-guide.pdf) | n.d. | 2026-12-04 | primary (snippet only) | medium |
| [131] | (snippet, Fluke/Viavi guides): Re-inspect after every cleaning attempt and repeat until the end face is clean. | [Fluke / Viavi](https://images.a.fluke.com/Web/FlukeCorporation/{6b1a1e0d-fe1a-451a-ba84-a0184129ad15}_net-260559-en-emea-right-way-to-certify-fibre-testing-guide-w.pdf) | n.d. | 2026-12-04 | primary (snippet only) | medium |
| [132] | Easier Fiber End Face Inspections: Key Changes to IEC 61300-3-35: IEC 61300-3-35 grades end faces by defects and scratches in zones (core, cladding, adhesive, contact); criteria vary by connector type... | [Fluke Networks](https://www.flukenetworks.com/blog/cabling-chronicles/easier-fiber-end-face-inspection) | n.d. (after 2022) | 2026-12-04 | primary | medium |
| [133] | Making sure CertiFiber Pro output ports are clean (snippet): Inspect the tester's own output/input ports too; a clean cord does not help if the tester port is dirty. | [Fluke Networks](https://de.flukenetworks.com/knowledge-base/certifiber-pror/making-sure-certifiber-pror-output-ports-are-clean) | n.d. | 2026-12-04 | primary (snippet only) | medium |
| [134] | Cable Testing 101: But the standard says 0.75 dB!: The TIA 0.75 dB per mated pair is a worst-case allowance; real estimates should use the connector manufacturer's specification... | [Fluke Networks](https://de.flukenetworks.com/blog/cabling-chronicles/cable-testing-101-standard-says-075-db) | n.d. | 2026-12-04 | primary | medium (search summary, page not read) |
| [135] | Link Loss Uncensored; loss estimation: The 0.3 dB splice limit is dated relative to modern fusion splicing (typically a few hundredths of a dB); splice-on connectors may need... | [ISE Magazine; The Fiber Optic Association](https://www.isemag.com/fttx-optical-networks/article/14268572/link-loss-uncensored) | 2018 / n.d. | 2026-12-04 | secondary | low |
| [136] | (snippets, Fluke/Viavi/Corning): Tier 1 (OLTS, ISO "basic") uses the 1-jumper reference as the preferred method, referencing out an encircled-flux-compliant launch cord... | [Fluke / Viavi](https://www.Viavisolutions.com/en-us/literature/four-factors-accurate-fiber-certification-white-papers-books-en.pdf) | 2022-10-27 (metadata) | 2026-12-04 | primary (snippet only) | medium |
| [137] | New Loss Budget Values for Reference Grade Connectors in ANSI/TIA-568.3-D: ANSI/TIA-568.3-D adds lower loss values when reference-grade connectors are mated with standard-grade ones (relevant to test reference... | [Fluke Networks](https://flukenetworks.com/content/new-loss-budget-values-reference-grade-connectors-ansitia-5683-d) | n.d. | 2026-12-04 | primary | medium (search summary, page not read) |
| [138] | (snippet): Tier 2 (OTDR) testing is done only after Tier 1 passes, and only if the project requires it. | [Fluke](https://www.flukenetworks.com/createpdf/en/edocs/olts-otdr-complete-testing-strategy) | n.d. | 2026-12-04 | primary (snippet only) | medium |
| [139] | State IT standard S3550 (cites TIA/EIA-606-A): Both ends of each cable carry the identical identifier. | [State of Idaho ITS](https://its.idaho.gov/psg/s3550.pdf) | n.d. | 2026-12-04 | primary (owner spec, snippet) | medium |
| [140] | Boiling down the 606-A labeling standard: Under 606-A the horizontal link identifier took the form fs-an (telecom space, patch panel letter(s), port number). | [Cabling Installation & Maintenance](https://www.cablinginstall.com/connectivity/article/16465694/boiling-down-the-606a-labeling-standard) | n.d. | 2026-12-04 | secondary | low (superseded edition) |
| [141] | 27 05 53 Identification for Communications Systems: Owner specs require labels meeting UL 969 legibility, defacement, exposure and adhesion requirements. | [University of Houston](https://www.uh.edu/facilities-planning-construction/vendor-resources/owners-design-criteria/master-specs/27-0553-identification-for-communications-systems-04-2026.pdf) | 2026-04 | 2026-12-04 | primary (owner spec, snippet) | medium |
| [142] | Section 27 05 26 grounding and bonding (several): TIA-607 roles as summarised in owner specs: TMGB bonds to the building grounding electrode system; a TGB is the common bonding point in... | [Pinellas County; Northwestern Univ.; Panduit spec template](https://pinellas.gov/wp-content/uploads/2025/10/2022-Pinellas-County-Division-27_SECTION-27-05-26.pdf) | 2022 / n.d. | 2026-12-04 | secondary (owner specs) / primary (Panduit template) | medium |
| [143] | B5512/B4512/B3512 UL Installation Manual (search extracts); B6512/B5512/B4512/B3 Installation Manual: Bosch B-series manuals say to connect earth ground before any other connection, to a recommended reference such as a grounding rod or... | [Bosch Security Systems](https://cdn.commerce.boschsecurity.com/public/documents/B6512_B5512_B4512_B3_Installation_Manual_enUS_10684263563.pdf) | n.d. | 2026-12-04 | primary (read through search extracts, not the PDF) | medium |
| [144] | LT-2031 wiring application note / 711 zone expander guide (search extract): DMP recommends 18 or 22 AWG **unshielded** wire for keypad bus and LX-Bus circuits, and says not to use twisted pair or shielded wire... | [DMP](https://www.dmp.com/assets/LT-2031.pdf) | n.d. | 2026-12-04 | primary | medium |
| [145] | B6512 manual (search extract): Bosch B6512 (same SDI2 design): unshielded cable only. Maximum overall cable length falls as cable capacitance rises, with a system... | [Bosch](https://www.manualslib.com/manual/1444491/Bosch-B6512.html?page=80) | n.d. | 2026-12-04 | primary (mirror) | medium |
| [146] | DMP 711 Zone Expander Module Installation Guide (search extract): A DMP module guide gives about 500 ft (22 AWG) and 1,000 ft (18 AWG) per circuit to keep auxiliary power within limits, and a 2,500 ft... | [DMP (mirror on manuals.plus)](https://manuals.plus/?p=1968275) | n.d. | 2026-12-04 | primary (mirror) | medium |
| [147] | LT-2031 (search extract): DMP's 710 Bus Splitter/Repeater is the listed way to extend total wire length on an LX-Bus or keypad bus. Panel-specific limits are in... | [DMP](https://assets.dmp.com/assets/LT-1233.pdf) | n.d. | 2026-12-04 | primary | medium |
| [148] | B9512G/B8512G Installation Manual (search extract): Bosch B9512G/B8512G: each SDI2 bus supports up to 99 devices and the SDI2 terminals are supervised. SDI2 wiring recommendations are in... | [Bosch](https://www.manualslib.com/manual/1172295/Bosch-B9512g.html) | 2021-12 / 2022-01 | 2026-12-04 | primary (mirror) | medium |
| [149] | B5512 Reference/Installation Manual; B520 Installation Guide (search extracts): Bosch B-series manuals contain a "Standby battery requirements and calculations" section. The B520 auxiliary power module has its own... | [Bosch](https://cdn.commerce.boschsecurity.com/public/documents/B520_Inguide_Installation_Manual_enUS_9007209939958667.pdf) | n.d. | 2026-12-04 | primary (search extracts) | medium |
| [150] | DSC PowerSeries Neo – Battery Replacement: DSC PowerSeries Neo battery size is chosen from the required standby time using a calculated capacity. UL installations need a sealed... | [Alert 360 (dealer knowledge base)](https://support.alert360.com/knowledge/dsc-powerseries-neo-battery-replacement/) | n.d. | 2026-12-04 | secondary | medium |
| [151] | DSC PC1832 manual (ManualsLib): With DEOL, DSC panels report both short and open as tamper, and also treat a Keybus fault and zone-expander supervisory as tamper. The... | [DSC](https://www.manualslib.com/manual/1031986/Dsc-Pc1832.html?page=13) | n.d. | 2026-12-04 | primary (older model, via mirror) | low |
| [152] | Intruder alarm completion and handover paperwork v1.2 (search extract): A third-party UK completion and handover template checks that all devices are the specified grade or higher. For grade 3 it checks back... | [SafetyCulture public library](https://public-library.safetyculture.io/products/intruder-alarm-completion-and-handover-paperwork-v1-2-6ynbquqli8frm0i9) | n.d. | 2026-12-04 | secondary | low |
| [153] | UL 681: UL 681 covers installation criteria for protective wiring and devices in burglar and holdup alarm systems for premises, safes, vaults... | [UL Standards & Engagement (via GlobalSpec, ANSI)](https://standards.globalspec.com/std/14544082/ul-681) | 2014 (ed. 15) | 2026-12-04 | primary (catalogue) | medium |
| [154] | Vista-15P/20P hardwire zones: The EOL resistor must sit at the far end of the loop, at the last device. Otherwise the zone is not properly supervised and may not... | [GeoArm; Alarm Grid](https://support.geoarm.com/honeywell/vista15p-20p/hardwirezones) | n.d. | 2026-12-04 | secondary | medium |
| [155] | HS2016-HS2128 V1.13 Installation Guide (search extract): The DSC Neo installation guide has a table of maximum wire length to the EOL resistor (3,000 to 7,800 ft, 914 to 2,377 m). It depends on... | [DSC](https://cdn.shopify.com/s/files/1/1659/9809/files/HS2016-HS2032-HS2064_HS2128_V1-13_IG_Eng_R003.pdf) | n.d. | 2026-12-04 | primary (search extract) | low |
| [156] | Honeywell IS2560 install guide; 2GIG PIR100-345 guide; Interlogix DD300: PIR mounting height depends on the model: Honeywell IS2560 2.3–2.7 m, 2GIG PIR100 2.3 m, Interlogix 1.8–3.0 m. Height changes the... | [Honeywell; 2GIG; Interlogix](https://alarmgrid.com/documents/honeywell-is2560-install-guide) | n.d. | 2026-12-04 | primary (via mirrors) | medium |
| [157] | Bosch detector installation manual; Interlogix DD300 manual; Honeywell 998PI (search extracts): PIR detectors should not face windows, uninsulated walls, moving objects, heat or ventilation sources, large metal objects, direct... | [Bosch; Interlogix; Honeywell/Ademco](https://cdn.commerce.boschsecurity.com/public/documents/Installation_Manual_enUS_2569283339.pdf) | n.d. | 2026-12-04 | primary (search extracts) | medium |
| [158] | FG-1625F dealer data sheet: Honeywell FlexGuard FG-1625 glassbreak detector: no minimum range and a maximum of 25 ft (7.6 m) to the glass. | [Honeywell](https://prod-edam.honeywell.com/content/dam/honeywell-edam/hbt/en-us/documents/literature-and-specs/datasheets/hon-ba-fg-1625f-dealer-data-sheet.pdf) | n.d. | 2026-12-04 | primary | medium |
| [159] | 2GIG PIR1E-345 guide; DSC BV-300D manual; Inner Range detector guide: The walk test uses the detector's LED or walk-test mode: walk across the field of view and the LED flashes on each detection. DSC says... | [2GIG/Brinks Home; DSC; Inner Range](https://brinkshome.com/help-center/articles/11-2gig-motion-detector-model-pir1e-345-guide) | n.d. | 2026-12-04 | primary/secondary | medium |
| [160] | FG-701 user guide; FG-1625R install guide: FlexGuard detectors that have a test mode must be in it for accurate FG-701 simulator testing. Window coverings are closed and the... | [Honeywell (via Alarm Grid / SlideShare mirrors)](https://alarmgrid.com/documents/honeywell-fg701-user-guide) | n.d. | 2026-12-04 | primary (via mirror) | medium |
| [161] | Code of Practice on Noise from Audible Intruder Alarms 1982: Defra's Code of Practice on Noise from Audible Intruder Alarms (1982, republished as a PDF in 2012) has sections on installation,... | [Defra / GOV.UK](https://www.gov.uk/government/publications/code-of-practice-on-noise-from-audible-intruder-alarms-1982) | 1982 (PDF 2012) | 2026-12-04 | primary | medium (headings only) |
| [162] | Audible intruder alarm guidance and key holder registration form: Royal Greenwich ties the 20-minute cut-out to the Clean Neighbourhoods and Environment Act 2005. Councils' powers of entry apply after... | [Royal Borough of Greenwich](https://www.royalgreenwich.gov.uk/download/downloads/id/507/audible_intruder_alarm_guidance_and_key-holder_registration_form.pdf) | n.d. | 2026-12-04 | primary (government guidance) | medium |
| [163] | Camden document (search extract): A Camden installer document refers to a **15-minute** limit as meeting current intruder alarm installation standards, which conflicts... | [London Borough of Camden](https://camdocs.camden.gov.uk/CMWebDrawer/Record/5603030/file/document) | n.d. | 2026-12-04 | primary (government) | low |
| [164] | SIA updates DC-09 standard: SIA DC-09 is an ANSI-approved IP alarm transmission protocol with a defined supervision message (section 5.5.2). A 2026 revision adds... | [Security Today (trade press)](https://securitytoday.com/articles/2026/03/04/sia-updates-dc-09-standard-for-enhanced-alarm-communication.aspx) | 2026-03-04 | 2026-12-04 | secondary | medium |
| [165] | Security alarm service certification: UL's alarm service certification shows subscribers and authorities that a system is installed, serviced and maintained to the applicable... | [UL Solutions](https://www.ul.com/services/security-alarm-service-certification) | n.d. | 2026-12-04 | primary | medium |
| [166] | Surety / monitoring provider FAQs (search extracts): How long an account stays on test depends on the provider (examples: 1 hour, up to 24 hours). | [dealers](https://suretyhome.com/faq/what-is-test-mode-and-how-do-i-enable-it/) | n.d. | 2026-12-04 | secondary | medium |
| [167] | How to test alarm signals: Confirmation from an interactive-services portal (for example the Alarm.com network operations centre) does not show the central station... | [GeoArm](https://www.geoarm.com/how-to-test-alarm-signals.html) | n.d. | 2026-12-04 | secondary | medium |
| [168] | Standards Keep Your Alarm Panels Under Control: Most user-caused false alarms occur during the exit process, and short entry/exit delays are a common cause. When silent exit is used,... | [Security Sales & Integration](https://www.securitysales.com/business/standards-keep-your-alarm-panels-under-control-article/) | n.d. | 2026-12-04 | secondary | medium |
| [169] | LT-2010 (CP-01 application note): DMP describes an "Exit Error" feature that lets the central station recognise an arming error without dispatching police, plus... | [DMP](https://www.dmp.com/assets/LT-2010.pdf) | n.d. | 2026-12-04 | primary (search extract only) | low |
| [170] | Preventing nuisance from intruder alarms: Councils advise nominating two keyholders who can attend within about 20 minutes, and some (Basingstoke, Epsom and Ewell) ask that the... | [Basingstoke and Deane BC](https://www.basingstoke.gov.uk/intruder-alarms) | n.d. | 2026-12-04 | primary (government guidance) | medium |
| [171] | CLC/TS 50131-7:2010 catalogue entry: CLC/TS 50131-7 (application guidelines) covers the design, planning, operation, installation, commissioning and maintenance of intrusion... | [iTeh Standards (CENELEC catalogue); BSI Knowledge](https://standards.iteh.ai/catalog/standards/clc/0cf6f1cd-52ac-4f11-88b8-e1849afb76dd/clc-ts-50131-7-2003) | 2010 | 2026-12-04 | primary (catalogue page) | medium |
| [172] | WB-HA / WB-HE Instructions: Aiphone wall boxes WB-HA/WB-CA: mount at 48 in AFF to put the camera at 60 in, or 44 in AFF to put the call button at 48 in. | [Aiphone](https://www.aiphone.com/wp-content/uploads/WB-HA-WB-HE-Instr.pdf) | n.d. | 2026-12-04 | primary | medium |
| [173] | IX-DVM Installation Manual; IX-EA Installation Manual: Aiphone IX-DVM door station: recommended mounting height 1,500 mm (to centre of box per IX-EA manual), maximum 1,850 mm. | [Aiphone](https://www.aiphone.com/wp-content/uploads/IX-DVM-Installation-Manual.pdf) | n.d. | 2026-12-04 | primary | medium |
| [174] | Aiphone product page / WB-HA data sheet: Aiphone describes call, communication and door-release LED indicators so deaf or hard-of-hearing visitors can see system status; WB-HA... | [Aiphone](https://www.aiphone.com/wp-content/uploads/WB-HA-Data-Sheet.pdf) | n.d. | 2026-12-04 | primary | medium |
| [175] | Aiphone IX installation manuals, RY-IP44 instructions (search snippets): Aiphone IX stations cannot operate until they are programmed per the Setting Manual after installation. Relay adaptors (IXW-MA/MAA,... | [Aiphone](https://www.aiphone.com/wp-content/uploads/RY-IP44-Instructions.pdf) | n.d. | 2026-12-04 | primary | medium |
| [176] | Register 2N IP Intercom with Yeastar P-Series PBX (search snippet): When a 2N intercom registers as a PBX extension, the PBX side shows REGISTERED on success. The default SIP port is 5060. | [Yeastar](https://help.yeastar.com/en/p-series-appliance-edition/integrations/2n-intercom/register-2n-ip-intercom-with-yeastar-p-series-pbx-system.html) | n.d. | 2026-12-04 | primary (for that PBX) | medium |
| [177] | 2N IP Configuration Manual EN 2.35: 2N SIP setup needs proxy and registrar addresses and ports (proxy port typically 5060) and registration enabled; with no SIP proxy,... | [2N](https://wiki.2n.com/download/attachments/65376743/2N_IP_Configuration_Manual_EN_2.35.pdf) | n.d. | 2026-12-04 | primary | medium |
| [178] | Configure Call and Door Release for PBX Extensions on the Intercom: 2N door release by DTMF is configured on a switch (Switch 1): enable the switch, set one or more DTMF activation codes; any SIP endpoint... | [Yeastar (integration guide for 2N)](https://help.yeastar.com/en/p-series-appliance-edition/integrations/2n-intercom/configure-call-and-door-release-for-pbx-extensions-on-the-intercom.html) | n.d. | 2026-12-04 | secondary (third-party vendor doc) | medium |
| [179] | 2N IP Intercoms - Basic Configuration Guide: Integrator guidance: read the specific model's installation manual before configuring; a factory reset erases all configuration. | [ProVu (distributor blog)](https://blog.provu.co.uk/?p=9939) | n.d. | 2026-12-04 | secondary | medium |
| [180] | Division 27 05 26 Grounding and Bonding specs; TIA-607-B summary: TIA-607 (revisions B to D cited in practice) defines a TMGB bonded to building service ground, room TGBs, a bonding backbone (TBB) and... | [University of Houston; NYU Langone; Wikipedia](https://www.uh.edu/facilities-planning-construction/vendor-resources/owners-design-criteria/master-specs/pdf/27-0526-grounding-and-bonding-for-communications-systems-08.2023.pdf) | 2023 | 2026-12-04 | secondary (owner specs summarising the standard) | medium |
| [181] | DTK-iBNCHD Installation / Product Manual: DITEK DTK-iBNCHD coax protectors: install one at the camera and one at the head end; designed for externally mounted cameras without a... | [DITEK (via distributor-hosted copy)](https://cdn.adiglobaldistribution.us/adina/Upload_DK-IBNCHD_ProductManual.pdf) | n.d. | 2026-12-04 | primary | medium |
| [182] | Waterproof and Lightning Protection Installation Guide: Use a single common grounding point for the system; do not use building lightning rods or down conductors as equipment ground. (Same... | [TP-Link / Omada](https://www.tp-link.com/en/support/faq/4523/) | n.d. | 2026-12-04 | primary (manufacturer, consumer/SMB) | low |
| [183] | IK & IP Ingress Protection Rating: IP codes are defined by IEC 60529; IP66 = dust-tight and protected against powerful water jets; IK codes are defined by IEC/EN 62262... | [JVSG (vendor blog)](https://www.jvsg.com/ip-rating-ik-rating/) | n.d. | 2026-12-04 | secondary | medium |
| [184] | Alvium camera housings; Security Today "Outside the Walls": A missing, damaged or displaced seal means an enclosure should not be treated as meeting its stated ingress class; temperature swings... | [Acal BFi; Security Today](https://www.acalbfi.com/technologies/imaging/camera-housings/visible-camera-housings/alvium-camera-housings/) | 2021 (ST) / n.d. | 2026-12-04 | secondary | medium |
| [185] | Regulations: consumer connectable product security: UK consumer connectable product security regime (PSTI Act 2022 and Regulations, in force 29 April 2024): bans universal default and... | [UK Government (DSIT)](https://www.gov.uk/guidance/regulations-consumer-connectable-product-security) | 2024 | 2026-12-04 | primary | high |
| [186] | Issue: Section 889 Compliance; SIA analysis: NDAA FY2019 section 889, implemented in FAR subpart 4.21 (52.204-24/-25/-26, effective 13 Aug 2019 for part A), prohibits federal... | [Security Industry Association](https://www.securityindustry.org/advocacy/policy-priorities/section-889-compliance/) | 2020-2023 | 2026-12-04 | primary (industry body) | high |
| [187] | UGA design standards (search snippet only): Owner closeout standard: the contractor schedules training with the project manager, and training sessions are videotaped by a third... | [University of Georgia](https://www.architects.uga.edu/sites/default/files/documents/standards/design_standards_-_project_closeout_01_77_00.pdf) | n.d. | 2026-12-04 | primary | low |
| [188] | NU 28 1300 Access Control (search snippet only): Owner standard: record documentation consists of as-built drawings and O&M manuals, and as-built device locations go into the owner's... | [Northwestern University](https://www.northwestern.edu/facilities/docs/contractor-docs/nu_28-1300-2022.1---access-control.pdf) | 2022 | 2026-12-04 | primary | low |
| [189] | NSF 350.2 / NSF 351.1 marking tables, NSI circular (search snippets): NSI assessment marking tables penalise a missing demonstration or handover document and an incomplete commissioning or handover process.... | [NSI](https://documents.nsi.org.uk/wp-content/uploads/2018/02/NSF-351.1-Marking-table-for-CCTV-systems-installed-to-NCP-104-Issue-3-Jan-2018.pdf) | 2018-01 | 2026-12-04 | primary | medium |
| [190] | Intruder alarm service terms; BSI product pages for BS 9263 and CLC/TS 50131-7: UK intruder alarm maintenance: a provider's service terms (based on PD 6662) list two site visits per year, or one site visit plus one... | [TIS (provider); BSI](https://knowledge.bsigroup.com/products/intruder-and-hold-up-alarm-systems-commissioning-maintenance-and-remote-support-code-of-practice-1) | 2016 | 2026-12-04 | secondary (frequency) / primary (standard identity) | medium |
| [191] | Bosch B9512G manual (p.15); Honeywell MPA2 manual (p.13); DSC battery replacement: Bosch control panel manual and DSC support advise replacing standby batteries every 3 to 5 years; Honeywell MPA2 access control manual... | [Bosch; Honeywell; Alert360 (dealer)](https://www.manualslib.com/manual/1777753/Bosch-B9512g.html?page=15) | n.d. | 2026-12-04 | primary (manufacturer manuals via mirror) | medium |
| [192] | FG-1625R install guide; Alarm Grid FAQ: Honeywell advises testing the FG-1625R/RT glassbreak at least once a year. A dealer adds retesting whenever the room's acoustics change,... | [Honeywell; Alarm Grid](https://www.alarmgrid.com/documents/honeywell-fg1625r-install-guide) | n.d. | 2026-12-04 | primary/secondary | medium |
| [193] | Manage template and inspection access rules (help article; help.safetyculture.com now redirects to help.mitti.com): SafetyCulture controls templates per user or group with three access levels: Conduct; Conduct and edit (content and access rules); and... | [SafetyCulture](https://help.mitti.com/000137) | updated 2026-11-23 | 2026-12-04 | primary | high |


## 3. The starter library

### How to read it

- Each checklist names what it **applies to** (a device type, a door, a bus, a closet, a system or a task), who **ticks** it, and which items a **designer reviews**.
- Each item is phrased as something observable, with the expected result where one exists. Its **phase** is Inst (Installation), Conf (Configuration) or Test (Testing), matching the plan's three groups.
- **Conf.** is the confidence mark (H, M, L, U; see section 1). **Varies by** names what changes the item or its value (country, code edition, manufacturer, project). A dash means no variation was found.
- **Src** cites the source appendix. "(derived)" means arithmetic from a cited rule, not a quoted figure.
- Manufacturer figures in an item (for example "VISTA example: 2 kΩ") are hints for whoever defines the project's check, not values the application should supply (see insight 4).
- Items marked **U** are kept because installers commonly do them, but no source was found this run. They should ship as "define for your project", or be dropped.



Packs that should ship off by default: **US egress locking** (D2), **UK fire release** (D6 items 8 and 9), **CP-01** (I6), **UK and EU intrusion** (the grade, transmission-category, confirmation and bell cut-off items in I1, I3, I4, I5 and I7), and **US federal buyer** (X5 item 17).

What this adds beyond the examples Kevin gave (OSDP keys, install mode, re-testing, camera and network configuration, panels, 120 Ω termination):

- **Door and egress safety:** the door as a test unit (D4), egress-code locking (D2), fire release (D6) and lock suppression (D1).
- **Hardening and credential risk:** device and switch hardening as one baseline (X5, N2), legacy credential risk (D7) and Wiegand risk (A2).
- **Video quality:** image verification on recordings by day and night (V3) and retention proved after the period (V7).
- **Intrusion process:** monitoring-centre test etiquette (I5) and false-alarm settings (I6).
- **Cabling and premises:** cable certification and fibre inspection (N4, N5) and closet readiness (X4).
- **Lifecycle tasks:** bench staging (T1), decommissioning and reader re-keying on swap (T2), integration tests (T3), the handover account and credential steps (T4) and maintenance against the commissioning baseline (T5).
