# Intrusion detection: gaps, round 2, digest 1

Scope: a follow-up round on keypad and expander buses, sounders, communicators, standards, installer codes and handover for intrusion (burglar alarm) commissioning. Budget used: 20 tool calls. Pages read in full or in part: Resideo/Honeywell VISTA-15P/20P installation guide (AlarmGrid mirror, two parts). Bosch, DMP and DSC PDFs were fetched but came back as unreadable binary or failed DNS, so their figures below come from search-result extracts of those manufacturers' documents. Those claims are marked medium confidence at most.

## Claims

| id | claim | source title | publisher | URL | pub date | accessed | primary/secondary | confidence |
|---|---|---|---|---|---|---|---|---|
| C1 | DMP recommends 18 or 22 AWG **unshielded** wire for keypad bus and LX-Bus circuits, and says not to use twisted pair or shielded wire for those data circuits. | LT-2031 wiring application note / 711 zone expander guide (search extract) | DMP | https://www.dmp.com/assets/LT-2031.pdf | n.d. | 2026-12-04 | primary | medium |
| C2 | A DMP module guide gives about 500 ft (22 AWG) and 1,000 ft (18 AWG) per circuit to keep auxiliary power within limits, and a 2,500 ft cap on any one circuit whatever the gauge. | DMP 711 Zone Expander Module Installation Guide (search extract) | DMP (mirror on manuals.plus) | https://manuals.plus/?p=1968275 | n.d. | 2026-12-04 | primary (mirror) | medium |
| C3 | DMP says wire type, length, noise sources, device count and connections all affect a bus installation, and that no single rule guarantees a proper one. Voltage at each device matters. | LT-2031 | DMP | https://www.dmp.com/assets/LT-2031.pdf | n.d. | 2026-12-04 | primary | medium |
| C4 | DMP's 710 Bus Splitter/Repeater is the listed way to extend total wire length on an LX-Bus or keypad bus. Panel-specific limits are in the XR150/XR550 installation guide (LT-1233; LT-1233CAN and LT-1233INT for Canada and international). | LT-2031 (search extract) | DMP | https://assets.dmp.com/assets/LT-1233.pdf | n.d. | 2026-12-04 | primary | medium |
| C5 | VISTA-15P/20P: keypad wire gauge depends on the current on the run and the run length. At 50 mA or less: 22 AWG 900 ft, 20 AWG 1,400 ft, 18/16 AWG 1,500 ft. At 600 mA, 22 AWG allows only 75 ft. | VISTA-15P/15PSIA/20P/20PSIA Installation and Setup Guide | Honeywell/Resideo (AlarmGrid mirror) | https://alarmgrid.com/documents/honeywell-vista-15p-15psia-20p-and-20psia-install-guide | n.d. (rev. C 3/15 also listed) | 2026-12-04 | primary (mirror) | high |
| C6 | VISTA: all wire runs combined must not exceed 1,500 ft with unshielded quad cable, or 750 ft with shielded cable. | same | Honeywell/Resideo | same | n.d. | 2026-12-04 | primary (mirror) | high |
| C7 | VISTA: up to 8 standard keypads at addresses 16 to 23. Address 16 is the first keypad and is always enabled. Addresses must not be duplicated. Keypad options are set in fields *190 to *196. | same | Honeywell/Resideo | same | n.d. | 2026-12-04 | primary (mirror) | high |
| C8 | VISTA: loss of communication with a zone expander or wireless receiver shows "CHECK xx", where xx is the device address. Fixed-word keypads show "lxx", or "91" if field *199 is set. Expander wiring faults show "CHECK/FAULT/ALARM xx Wire Expansion". | same | Honeywell/Resideo | same | n.d. | 2026-12-04 | primary (mirror) | high |
| C9 | VISTA: the bell (alarm) output is 12 VDC on terminals 3(+)/4(-), with at most 2 A total. In UL installations, alarm plus auxiliary output must not exceed 600 mA combined, with at most 500 mA auxiliary. An aux load over 600 mA needs a supplementary supply, which for UL must be listed and battery-backed. | same | Honeywell/Resideo | same | n.d. | 2026-12-04 | primary (mirror) | high |
| C10 | VISTA: bell supervision is enabled in field *91 and needs an 820 ohm EOL resistor across the **last sounder**, not at the panel terminals. Bell supervision is required for fire installations. | same | Honeywell/Resideo | same | n.d. | 2026-12-04 | primary (mirror) | high |
| C11 | VISTA: the default installer code is 4112, and the guide says to change the default for security. The master code is changed with installer code + 8 + 02 + new code. | same | Honeywell/Resideo | same | n.d. | 2026-12-04 | primary (mirror) | high |
| C12 | VISTA-20P stores 100 events (15P stores 50). The log can be viewed with the downloader software or at the keypad with the installer or master code. | same | Honeywell/Resideo | same | n.d. | 2026-12-04 | primary (mirror) | high |
| C13 | VISTA reporting formats: Low Speed, Sescoa/Rad, Express and Contact ID. A Contact ID message holds subscriber ID, qualifier (new/restore), 3-digit event code, 2-digit partition and 3-digit zone/user. Event codes: 601 manual dialer test, 602 periodic test, 607 walk test. | same | Honeywell/Resideo | same | n.d. | 2026-12-04 | primary (mirror) | high |
| C14 | VISTA dialer: 8 attempts to the primary number and 8 to the secondary. When all fail, the keypad shows "COMM. FAILURE" or "FC". | same | Honeywell/Resideo | same | n.d. | 2026-12-04 | primary (mirror) | high |
| C15 | VISTA walk test: installer code + 5 [TEST] + 0, logged as 607. The outside sounder chirps about 1 s on entry; a weak or missing battery can leave it silent and send a low-battery report. The keypad beeps every 30 s, and test mode ends with installer code + OFF or automatically after 4 h. Wireless PIRs transmit only after 3 min of no motion. | same (part 2) | Honeywell/Resideo | same | n.d. | 2026-12-04 | primary (mirror) | high |
| C16 | VISTA Go/No Go test for wireless: installer code + # + 4 per partition, then fault each transmitter. Three beeps and the zone number confirm. If there is no beep, move the transmitter a few inches. Do not hold it in the hand while testing. | same (part 2) | Honeywell/Resideo | same | n.d. | 2026-12-04 | primary (mirror) | high |
| C17 | VISTA dialer test (installer code + 5 + 1): success shows "PHONE OKAY" and sends 601. It checks only line integrity, **not** whether each report reaches the receiver. | same (part 2) | Honeywell/Resideo | same | n.d. | 2026-12-04 | primary (mirror) | high |
| C18 | VISTA periodic test report: enabled in field *64 (code 602). Interval options are 24 h, weekly or 28 days. The first report goes 12 h after the command, so set the real-time clock first. | same (part 2) | Honeywell/Resideo | same | n.d. | 2026-12-04 | primary (mirror) | high |
| C19 | Bosch B9512G/B8512G: each SDI2 bus supports up to 99 devices and the SDI2 terminals are supervised. SDI2 wiring recommendations are in section 18.5.1 (2021-12 manual) and 7.5.1 (UL manual). | B9512G/B8512G Installation Manual (search extract) | Bosch | https://www.manualslib.com/manual/1172295/Bosch-B9512g.html | 2021-12 / 2022-01 | 2026-12-04 | primary (mirror) | medium |
| C20 | Bosch B6512 (same SDI2 design): unshielded cable only. Maximum overall cable length falls as cable capacitance rises, with a system limit of 140 nF. The device's own documentation gives the distance allowed from the panel. | B6512 manual (search extract) | Bosch | https://www.manualslib.com/manual/1444491/Bosch-B6512.html?page=80 | n.d. | 2026-12-04 | primary (mirror) | medium |
| C21 | Bosch B915 keypad: maximum SDI2 wiring distance 300 m (984 ft) with 18 to 22 AWG unshielded wire. | B915 data / installation manual (search extract) | Bosch | https://cdn.commerce.boschsecurity.com/public/documents/B915_Installation_Manual_enUS_15485454347.pdf | n.d. | 2026-12-04 | primary | medium |
| C22 | DSC PowerSeries Neo: the panel continuously monitors trouble conditions and shows them audibly and visually at the keypad. The reference manual has Module Supervision and Bell/Siren Operation sections, and bell trouble is a keypad trouble indication. | HS2016/32/64/128 Reference Manual v1.1 (search extract) | DSC (Johnson Controls) | https://www.dsc.com/neo-mft/docs/hs2016-32-64-128_rme_v1-1_en_29009047r001.pdf | n.d. | 2026-12-04 | primary | low |
| C23 | English council guidance: alarms should have an automatic cut-out that silences **both internal and external sounders** within 20 minutes. It must work on mains or battery, and must not auto-reset into repeated 20-minute soundings. A flashing light may keep going after the sounder stops. | Intruder Alarms (council pages: Test Valley, Somerset) | UK local authorities | https://www.testvalley.gov.uk/housingandenvironmentalhealth/environmentalprotection/noisenuisance/intruder-alarms | n.d. | 2026-12-04 | primary (government guidance) | medium |
| C24 | Royal Greenwich ties the 20-minute cut-out to the Clean Neighbourhoods and Environment Act 2005. Councils' powers of entry apply after 20 min of continuous or 1 h of intermittent sounding. | Audible intruder alarm guidance and key holder registration form | Royal Borough of Greenwich | https://www.royalgreenwich.gov.uk/download/downloads/id/507/audible_intruder_alarm_guidance_and_key-holder_registration_form.pdf | n.d. | 2026-12-04 | primary (government guidance) | medium |
| C25 | Councils advise nominating two keyholders who can attend within about 20 minutes, and some (Basingstoke, Epsom and Ewell) ask that the council and police be told who they are. | Preventing nuisance from intruder alarms | Basingstoke and Deane BC | https://www.basingstoke.gov.uk/intruder-alarms | n.d. | 2026-12-04 | primary (government guidance) | medium |
| C26 | A Camden installer document refers to a **15-minute** limit as meeting current intruder alarm installation standards, which conflicts with the 20-minute figure in C23. | Camden document (search extract) | London Borough of Camden | https://camdocs.camden.gov.uk/CMWebDrawer/Record/5603030/file/document | n.d. | 2026-12-04 | primary (government) | low |
| C27 | Defra's Code of Practice on Noise from Audible Intruder Alarms (1982, republished as a PDF in 2012) has sections on installation, maintenance and reliability, the requirement to fit an automatic cut-out, key-holder response time, and nominating key-holders to the police. Only the headings were readable. | Code of Practice on Noise from Audible Intruder Alarms 1982 | Defra / GOV.UK | https://www.gov.uk/government/publications/code-of-practice-on-noise-from-audible-intruder-alarms-1982 | 1982 (PDF 2012) | 2026-12-04 | primary | medium (headings only) |
| C28 | EN 50136-1 defines ten alarm transmission system categories: SP1 to SP6 (single path) and DP1 to DP4 (dual path, with alternate paths). They are graded on transmission time, reporting time (Table 3, maximum reporting time), interconnection monitoring and availability. The verification interval is in clause 7.4. | EN 50136-1:2012 catalogue / sample | CENELEC (via iTeh) | https://standards.iteh.ai/catalog/standards/clc/f655e4d2-aa75-419f-8e2d-f971b0790359/en-50136-1-2012 | 2012 | 2026-12-04 | primary (catalogue) | medium |
| C29 | A UK monitoring-path supplier notice maps old grades to SP/DP categories: about 25 h catastrophic-failure reporting for the grade 2 equivalent, and for grade 3 SP3/DP2 with 31 min / 11 min figures. **The page could not be re-read.** | Important installer information, June 2019 (search extract) | CSL Group | https://csl-group.com/uk/news/important-installer-information-june-2019-15836.html | 2019-06 | 2026-12-04 | secondary | low |
| C30 | BS 8243:2021 is the code of practice for designing, installing and configuring intruder and hold-up alarm systems that generate confirmed alarms. The 2021 revision made sequential confirmation optional, where the earlier text required it on all systems. | BS 8243 preview | BSI (ANSI webstore preview) | https://webstore.ansi.org/preview-pages/BSI/preview_30411821.pdf | 2021 | 2026-12-04 | primary (preview) | medium |
| C31 | PD 6662:2017 replaced PD 6662:2010 (withdrawn 31 May 2019). A compliance claim should state the security grade and the notification option of the system. | PD 6662 preview | BSI (ANSI webstore preview) | https://webstore.ansi.org/preview-pages/BSI/preview_30344811.pdf | 2017 | 2026-12-04 | primary (preview) | medium |
| C32 | A third-party UK completion and handover template checks that all devices are the specified grade or higher. For grade 3 it checks back tampers on detectors and a setting time of at least 30 s when set remotely (app or fob). | Intruder alarm completion and handover paperwork v1.2 (search extract) | SafetyCulture public library | https://public-library.safetyculture.io/products/intruder-alarm-completion-and-handover-paperwork-v1-2-6ynbquqli8frm0i9 | n.d. | 2026-12-04 | secondary | low |
| C33 | UL 681 covers installation criteria for protective wiring and devices in burglar and holdup alarm systems for premises, safes, vaults and ATMs. Residential systems fall under UL 1641. The current listing is edition 15 (2014). | UL 681 | UL Standards & Engagement (via GlobalSpec, ANSI) | https://standards.globalspec.com/std/14544082/ul-681 | 2014 (ed. 15) | 2026-12-04 | primary (catalogue) | medium |
| C34 | UL's alarm service certification shows subscribers and authorities that a system is installed, serviced and maintained to the applicable requirements (the alarm certificate). | Security alarm service certification | UL Solutions | https://www.ul.com/services/security-alarm-service-certification | n.d. | 2026-12-04 | primary | medium |
| C35 | NFPA 731 revision records: the 2025 cycle adds monitoring services and systems to the premises security system types and adds a cyber security section. Section 5.3 covers interior detection. | NFPA 731 First Draft records | NFPA | https://docinfofiles.nfpa.org/files/AboutTheCodes/731/731_F2025_PMM_AAA_FD_FRreport.pdf | 2024 | 2026-12-04 | primary | low (fragments) |
| C36 | SIA DC-09 is an ANSI-approved IP alarm transmission protocol with a defined supervision message (section 5.5.2). A 2026 revision adds auto-commissioning and encryption key rotation and stays backward compatible. | SIA updates DC-09 standard | Security Today (trade press) | https://securitytoday.com/articles/2026/03/04/sia-updates-dc-09-standard-for-enhanced-alarm-communication.aspx | 2026-03-04 | 2026-12-04 | secondary | medium |

Totals: 36 claims; 31 from primary sources (manufacturer, standards body or government, including mirrors), 5 secondary (C29, C32, C36, and the extract-only C26 and C22 are low confidence).

## Proposed checklists

### 1. Intrusion panel installation and power — updated items
When: every intrusion control panel, at first installation or panel replacement. Who ticks: installer; reviewed by the commissioning technician.

| # | Item | Phase | Conf. | Claims | VARIES |
|---|---|---|---|---|---|
| 1 | Plan the keypad/expander bus run: record the total combined run length and the current drawn on each run, and check both against the panel's wire table (for example VISTA: 1,500 ft combined unshielded or 750 ft shielded; 22 AWG at 50 mA is good for 900 ft) | Installation | high | C5, C6 | manufacturer |
| 2 | Use the bus cable the panel maker specifies: for example DMP and Bosch SDI2 call for unshielded and not twisted pair, and VISTA gives quad cable with a shorter limit for shielded cable. Record the cable type used | Installation | medium | C1, C6, C20 | manufacturer |
| 3 | For capacitance-limited buses (for example Bosch SDI2, 140 nF system limit), work out the cable capacitance from the datasheet value per metre times the total length, and check it is under the limit | Installation | medium | C20 | manufacturer |
| 4 | Check each bus device against its own distance limit from the panel (for example B915 keypad 300 m at 18 to 22 AWG) | Installation | medium | C21, C20 | manufacturer/device |
| 5 | Where a run is over the limit, fit the manufacturer's repeater or splitter (for example DMP 710) or a local power supply rather than lengthening the run | Installation | medium | C4, C2 | manufacturer |
| 6 | With all devices connected and powered, measure the voltage at the farthest keypad/expander: at or above the device's minimum operating voltage per manufacturer | Testing | medium | C3 | manufacturer |
| 7 | Set a unique address on every keypad/expander, record it on the device schedule, and check there are no duplicates (for example VISTA keypads 16 to 23, the first at 16) | Configuration | high | C7, C19 | manufacturer |
| 8 | Enrol/enable each addressed device in panel programming (for example VISTA *190 to *196) and check each keypad shows normal status | Configuration | high | C7 | manufacturer |
| 9 | Device supervision test: unplug the bus data or power to one keypad/expander at a time and check the panel reports a trouble that names the device (for example VISTA "CHECK xx" / "91"; Bosch SDI2 supervised; DSC module supervision). Reconnect it and check the restore | Testing | high | C8, C19, C22 | manufacturer |
| 10 | Fill in the current-draw worksheet: total aux plus bell load within the panel rating (for example VISTA alarm output 2 A max; UL 600 mA combined, 500 mA aux) | Installation | high | C9 | manufacturer, UL or not |
| 11 | Where the load is over the panel's aux rating, fit a supplementary supply; for UL work it must be listed and battery-backed. Check its own battery and trouble output are wired to a supervised zone | Installation | high | C9 | code (UL) |
| 12 | Size the standby battery for the required standby and alarm time, and record the calculation | Installation | low | (none this round; unverified belief) | country/standard/grade |
| 13 | Change the default installer code (for example VISTA 4112) to a site-unique code held in the company's record, not on site. Check the old code no longer opens programming | Configuration | high | C11 | manufacturer |
| 14 | Set installer lockout (where the panel offers it) to company policy, and record whether it is on. **Not evidenced this round; check per manufacturer** | Configuration | low | (none) | manufacturer/company |
| 15 | Set the panel clock and date before enabling timed events (periodic tests depend on it) | Configuration | high | C18 | — |
| 16 | Record grade and environmental class (EN 50131 markets) or UL 681/1641 classification (US) on the design schedule, and check every component's marked grade or listing is at least the system's | Installation | medium | C31, C32, C33 | country/standard |

### 2. Sounder and tamper tests — updated items
When: every bell/siren/strobe circuit and every external sounder. Who ticks: installer, then commissioning technician.

| # | Item | Phase | Conf. | Claims | VARIES |
|---|---|---|---|---|---|
| 1 | Wire the bell circuit and fit the supervision EOL resistor where the manufacturer specifies it, across the last sounder and not at the panel terminals (for example VISTA 820 ohm, enabled by *91) | Installation | high | C10 | manufacturer |
| 2 | Check the total sounder current is within the bell-output rating (for example VISTA 2 A; UL combined limit) | Installation | high | C9 | manufacturer, UL |
| 3 | Bell supervision test: open the bell circuit at the last sounder and check the panel reports a bell trouble; restore it and check the trouble clears | Testing | high | C10, C22 | manufacturer |
| 4 | Where the system also signals fire, check bell supervision is enabled (VISTA says it is required) | Configuration | high | C10 | code |
| 5 | Program the bell cut-off time to the local legal limit and record the value. England: internal and external sounders silenced within 20 minutes; some installer specs use 15 minutes | Configuration | medium | C23, C24, C26 | country/local authority/spec |
| 6 | Time an alarm with a stopwatch: the internal and external sounders both stop at or before the programmed cut-off, on mains and again on battery only | Testing | medium | C23 | country |
| 7 | Check the sounder does not re-sound in a repeated cycle after cut-off (no auto-reset into a new full sounding for the same event) | Testing | medium | C23 | country/manufacturer |
| 8 | Check the strobe keeps flashing after the sounder cuts off, where the design or local guidance wants that | Testing | medium | C23 | country/project |
| 9 | External sounder with its own battery (SAB): with the panel in alarm, cut the hold-off/trigger wiring or remove the sounder's mains feed and check it self-activates and the panel reports a tamper. **Mechanism not evidenced this round; per manufacturer** | Testing | low | (none) | manufacturer/country |
| 10 | Open the external sounder cover and lift it off the wall (front and back tamper where fitted): tamper alarm or trouble at the panel in each case; restore | Testing | low | C32 | grade/manufacturer |
| 11 | Open each detector, keypad, expander and panel lid in turn: each tamper is reported against the right device or zone. Grade 3 detectors also need back-tamper tests | Testing | medium | C32 | grade |
| 12 | Walk-test entry: confirm the outside sounder chirps about 1 s; if it stays silent, check the battery (a weak battery can mute it) | Testing | high | C15 | manufacturer |
| 13 | Before any sounder test, warn neighbours and occupants, and put the account on test with the monitoring centre | Testing | low | (none) | — |
| 14 | Record the sounder test results (time to cut-off, tamper results) on the commissioning sheet | Testing | medium | C27 | — |

### 3. Communicator and monitoring-station test signals — updated items
When: any monitored system (PSTN, IP, cellular, dual path). Who ticks: commissioning technician, together with the monitoring centre operator.

| # | Item | Phase | Conf. | Claims | VARIES |
|---|---|---|---|---|---|
| 1 | Record the account number, receiver numbers/IP addresses and reporting format agreed with the monitoring centre (for example Contact ID, SIA DC-09 over IP) | Configuration | high | C13, C36 | monitoring centre/manufacturer |
| 2 | Choose and record the ATS category required for the grade (EN 50136-1 SP1 to SP6 / DP1 to DP4) or the UL line-security level, and configure primary and backup paths to suit | Configuration | medium | C28, C29, C34 | country/grade/insurer |
| 3 | Set the path supervision (polling) interval to the value the category or listing needs, and record it. **The values come from the standard's Table 3 or the listing, not from here** | Configuration | medium | C28, C36 | standard/category |
| 4 | Set the periodic test report interval (for example 24 h, weekly or 28 days; VISTA *64) after setting the clock. Check the first test arrives at the expected time (VISTA: 12 h after the command) | Configuration | high | C18 | standard/monitoring contract |
| 5 | Call the monitoring centre and put the account on test, recording the operator's name or reference and the test window | Testing | low | (none this round) | monitoring centre |
| 6 | Run the panel's communicator test (for example VISTA installer + 5 + 1, "PHONE OKAY", 601). Do not treat a pass as proof that reports reach the receiver: it checks only the line | Testing | high | C17 | manufacturer |
| 7 | Send one signal of each type in use: burglary per area, tamper, hold-up/duress, fire if any, AC fail, low battery, open/close, walk test (607), manual test (601). Check with the operator that each was received with the right zone and user number | Testing | high | C13, C15 | project |
| 8 | Check each restore message (Contact ID qualifier "restore") arrives as well as the alarm | Testing | high | C13 | format |
| 9 | Fail the primary path (unplug the network or disconnect the line) and check the backup path carries a test alarm and the panel and centre report the path failure within the category's time | Testing | medium | C28, C14 | category |
| 10 | Fail all paths and check the keypad shows a communication failure after the retries (for example VISTA 8 + 8 attempts, "COMM. FAILURE"/"FC") | Testing | high | C14 | manufacturer |
| 11 | Where confirmation is used (UK, BS 8243), trigger two separate detectors and check the centre receives a confirmed alarm; trigger one and check it does not | Testing | medium | C30 | country |
| 12 | For DC-09 over IP, record whether encryption is on and its key, and confirm the receiver accepts the supervision messages | Configuration | medium | C36 | receiver/manufacturer |
| 13 | Restore every path, take the account off test with the operator, and record the time and reference | Testing | low | (none) | monitoring centre |
| 14 | Next day: confirm with the centre that the first periodic test was received | Testing | medium | C18 | — |

### 4. Intrusion system handover to user — updated items
When: at practical completion of any intrusion system. Who ticks: commissioning technician, countersigned by the customer.

| # | Item | Phase | Conf. | Claims | VARIES |
|---|---|---|---|---|---|
| 1 | Demonstrate arming and disarming of each area/partition, including entry/exit times, and have the user do it themselves | Testing | low | (none this round) | — |
| 2 | Set the master code with the user (for example VISTA installer + 8 + 02 + new code) and show them how to add and delete user codes. Check the default master code no longer works | Configuration | high | C11 | manufacturer |
| 3 | Explain and demonstrate duress code/hold-up use where fitted, and confirm the centre receives it as duress | Testing | medium | C13 | project |
| 4 | Explain the bell cut-off and what happens after it (strobe may keep going) | Testing | medium | C23 | country |
| 5 | Collect at least two keyholders who can attend within about 20 minutes, give them to the monitoring centre, and tell the user about any council or police registration | Configuration | medium | C25, C24, C27 | country/local authority |
| 6 | Brief the user on avoiding false alarms (doors and windows closed, pets, drafts and heaters near PIRs, testing with the centre first). Record that the briefing was given | Testing | low | C27 | — |
| 7 | Show the user how to read trouble messages (for example "CHECK xx", "COMM FAILURE") and who to call | Testing | high | C8, C14 | manufacturer |
| 8 | Show the user how to view the event log (for example VISTA 100 events via master code) | Testing | high | C12 | manufacturer |
| 9 | Hand over the zone list (zone number, location, type, area), the user guide and the maintenance schedule | Testing | medium | C27 | — |
| 10 | Issue the compliance certificate stating grade and notification option (UK, PD 6662/BS 8243), or the UL alarm certificate where one is contracted (US) | Testing | medium | C31, C34 | country/insurer |
| 11 | Record the installer code change and confirm the installer code is not given to the user | Configuration | high | C11 | company |
| 12 | Before leaving, read the event log back to commissioning: every test signal, tamper and restore is there, with no unexplained trouble | Testing | high | C12 | — |
| 13 | Confirm the account is off test and the system is armed or disarmed as the customer wants | Testing | low | (none) | — |

### 5. Detector placement and walk test — updated items
When: every detection zone at commissioning and after changes. Who ticks: installer, then commissioning technician.

| # | Item | Phase | Conf. | Claims | VARIES |
|---|---|---|---|---|---|
| 1 | Check every detector's marked grade and environmental class (or UL listing) meets the system's, against the specification | Installation | medium | C32, C33 | country/standard |
| 2 | Mount and aim detectors to the design. UL 681 sets the extent of protection for commercial premises, and UL 1641 for residential | Installation | low | C33 | country/standard |
| 3 | Enter walk test mode (for example VISTA installer + 5 + 0) and confirm the 607 walk-test event is logged and, if monitored, sent | Testing | high | C15, C13 | manufacturer |
| 4 | Walk every detector's coverage from its edges inward and confirm the keypad responds for the right zone and the dead areas match the design | Testing | low | C15 | manufacturer/project |
| 5 | Wireless PIRs: wait at least 3 minutes with no motion before each walk (VISTA wireless PIR lockout) | Testing | high | C15 | manufacturer |
| 6 | Wireless signal margin: run the Go/No Go test (for example installer + # + 4), fault each transmitter in its mounted position without holding it, three beeps and the right zone shown; reposition if not | Testing | high | C16 | manufacturer |
| 7 | Open and close every door/window contact and confirm the zone opens and restores at the keypad | Testing | low | (none) | — |
| 8 | Open each detector's cover (and lift it off the wall where back tamper is fitted) and confirm the tamper is reported | Testing | medium | C32 | grade |
| 9 | For confirmed alarm systems (BS 8243), check confirmation pairs of detectors are separate devices with non-overlapping coverage as designed | Configuration | low | C30 | country |
| 10 | Exit walk test (installer code + OFF) and confirm normal status. Note that walk test ends by itself after 4 h | Testing | high | C15 | manufacturer |
| 11 | Record each zone's result (pass/fail, notes) on the zone list for handover | Testing | medium | C27 | — |

## Leads and gaps

- **Not retrieved this round:** EN 50131-1 grade definitions (1 to 4) and environmental classes (I to IV), and EN 50131-7 application-guide content on commissioning, handover and maintenance. None of the searches spent here reached them; the next round should search the CENELEC/iTeh sample of EN 50131-7 and a manufacturer's EN-grade guide (Texecom, Pyronix).
- **Installer lockout and code-change mechanics** beyond VISTA's default (4112) were not found for DMP, Bosch or DSC. DSC's user-side "lockout due to invalid attempts" exists, but installer lockout was not evidenced.
- **Bell cut-off defaults** for each panel were not found (the VISTA field was not in the text read). The UK limit is 20 minutes in council guidance (C23, C24), but a Camden document says 15 minutes (C26). This is likely an installation standard or spec figure versus the legal limit and is unresolved. The statute text and the Defra 1982 Code body (C27; PDF unreadable) were not read.
- **SAB/self-activating external sounder** behaviour and hold-off wiring were not evidenced; item 2.9 is low confidence.
- **ATS category timings** (SP2/DP2 reporting times, polling intervals) remain unverified. C29 is a secondary table that could not be re-read. Get EN 50136-1 Table 3 or a monitoring-centre/manufacturer guide to the PD 6669 grade-to-ATS mapping.
- **UL 1610/UL 1023 line-security intervals** and the NFPA 731 scope wording were not retrieved (C35 is fragments only).
- **SIA DC-09 supervision interval values** were not retrieved; only the existence of a supervision message (C36).
- **Bus supervision on DMP and DSC:** what the keypad shows when a DMP keypad or a DSC Corbus module is unplugged is unconfirmed. The DMP LT-1233 and DSC reference manual PDFs downloaded as unreadable binary, and the Bosch CDN failed DNS. Retry through text mirrors (manualslib pages for the specific sections, or manualmachine).
- **Unverified items**, marked "(none)", came from general practice and should be confirmed before going into the library: battery sizing record (1.12), putting the account on and off test (3.5, 3.13), the arm/disarm demo (4.1), contact tests (5.7), and the neighbour warning (2.13).
