# Digest: intrusion detection installation and commissioning (round 1, assistant 1)

Area: intruder (burglar) alarm installation and commissioning. Evidence was retrieved on 2026-12-04 under a budget of about 20 tool calls. Several primary PDFs could not be read: the CP-01-2019 PDF and the DSC Neo installation guide came back as unreadable binary, the DMP LT-2010 returned 403, and the Bosch CDN and its mirror would not connect. Where that happened, the claims rest on search-result extracts of manufacturer manuals and are marked medium or low.

## Claims

| id | claim | source title | publisher | URL | pub date | accessed | primary/secondary | confidence |
|---|---|---|---|---|---|---|---|---|
| C1 | ANSI/SIA CP-01-2019 is the current ANSI-approved revision of the false-alarm reduction standard. It covers event recognition, information handling sequences, installer programming options and recommended compliance test procedures, and it added guidance on informative signals and remote devices. The full text is sold through the SIA store. | ANSI/SIA CP-01-2019 Standard | Security Industry Association | https://www.securityindustry.org/industry-standards/ansi-sia-cp-01/ | n.d. (2019 revision) | 2026-12-04 | primary | high |
| C2 | CP-01 para 4.2.2.1: exit time must be programmable from 45 s to 2 min (255 s max). The panel ships at 60 s, which is also the recommended value. | Easy Series (ICP-EZM2) Installer Guide, 7.0 Reference Materials, SIA CP-01 table (ManualsLib mirror) | Bosch Security Systems | https://Manualslib.com/manual/835624/Bosch-Icp-Ezm2.html?page=70 | n.d. | 2026-12-04 | primary (manufacturer, via mirror) | medium |
| C3 | CP-01 4.2.2.2 and 4.2.2.3: exit progress annunciation (which may be disabled for silent exit) and exit-time restart (when nobody exits after a full arm) must be options. Both ship enabled and are recommended enabled. | same as C2 | Bosch | same as C2 | n.d. | 2026-12-04 | primary (via mirror) | medium |
| C4 | CP-01 4.2.3.1: entry delay programmable from 30 s to 4 min, shipping at 30 s. Recommended at least 30 s, with entry delay plus abort window not exceeding 1 min. | same as C2 | Bosch | same as C2 | n.d. | 2026-12-04 | primary (via mirror) | medium |
| C5 | CP-01 4.2.5.1: an abort window is required for non-fire zones, programmable from 15 to 45 s and shipping at 30 s. Abort annunciation (no alarm was sent) and cancel annunciation (a cancel was sent) are required options, shipping enabled. | same as C2 | Bosch | same as C2 | n.d. | 2026-12-04 | primary (via mirror) | medium |
| C6 | CP-01 4.3.2: swinger shutdown is required for all non-fire zones after one or two trips (programmable), shipping and recommended at one. It may be disabled only on non-police-response zones. | same as C2 | Bosch | same as C2 | n.d. | 2026-12-04 | primary (via mirror) | medium |
| C7 | CP-01 4.3.1: cross zoning is a required option, shipping disabled. It is recommended enabled with two or more zones, and the cross-zone time is set per walk path in the premises. CP-01 4.2.6: duress is optional, ships disabled, and duplicate or derivative user codes are not allowed. | same as C2 | Bosch | same as C2 | n.d. | 2026-12-04 | primary (via mirror) | medium |
| C8 | CP-01 4.3.3 and 4.5: fire alarm verification and call-waiting cancel are required options that ship disabled. Fire verification is recommended enabled unless the sensors self-verify, and call-waiting cancel is recommended if the user has call waiting. | same as C2 | Bosch | same as C2 | n.d. | 2026-12-04 | primary (via mirror) | medium |
| C9 | CP-01 4.2.2.5: auto stay arm on unvacated premises is recommended enabled. The requirement text for this row did not extract cleanly. | same as C2 | Bosch | same as C2 | n.d. | 2026-12-04 | primary (via mirror) | low |
| C10 | Most user-caused false alarms occur during the exit process, and short entry/exit delays are a common cause. When silent exit is used, CP-01 doubles the exit delay for that cycle. | Standards Keep Your Alarm Panels Under Control | Security Sales & Integration | https://www.securitysales.com/business/standards-keep-your-alarm-panels-under-control-article/ | n.d. | 2026-12-04 | secondary | medium |
| C11 | The Bosch Easy Series system test exercises every point, every output, the control panel and the communicator (installer guide section 5.0). | same as C2 | Bosch | same as C2 | n.d. | 2026-12-04 | primary (via mirror) | medium |
| C12 | Bosch B-series manuals say to connect earth ground before any other connection, to a recommended reference such as a grounding rod or cold water pipe, with 14–16 AWG wire. Telephone or electrical ground must not be used, and no other panel terminal should be connected to earth. | B5512/B4512/B3512 UL Installation Manual (search extracts); B6512/B5512/B4512/B3 Installation Manual | Bosch Security Systems | https://cdn.commerce.boschsecurity.com/public/documents/B6512_B5512_B4512_B3_Installation_Manual_enUS_10684263563.pdf | n.d. | 2026-12-04 | primary (read through search extracts, not the PDF) | medium |
| C13 | Bosch B-series manuals contain a "Standby battery requirements and calculations" section. The B520 auxiliary power module has its own battery standby chart and allows at most 36 Ah. | B5512 Reference/Installation Manual; B520 Installation Guide (search extracts) | Bosch | https://cdn.commerce.boschsecurity.com/public/documents/B520_Inguide_Installation_Manual_enUS_9007209939958667.pdf | n.d. | 2026-12-04 | primary (search extracts) | medium |
| C14 | DSC PowerSeries Neo battery size is chosen from the required standby time using a calculated capacity. UL installations need a sealed rechargeable lead-acid or gel battery, and the charge current can be programmed to 400 or 700 mA. | DSC PowerSeries Neo – Battery Replacement | Alert 360 (dealer knowledge base) | https://support.alert360.com/knowledge/dsc-powerseries-neo-battery-replacement/ | n.d. | 2026-12-04 | secondary | medium |
| C15 | DSC PowerSeries Neo zones can be set for a single EOL (one 5.6 kΩ) or a double EOL (two 5.6 kΩ). DEOL supervision is enabled in section [013] (option 1 OFF, option 2 ON). | HS2016/32/64/128 Reference Manual (search extracts) | DSC / Johnson Controls | https://www.dsc.com/neo-mft/docs/hs2016-32-64-128_rme_v1-1_en_29009047r001.pdf | n.d. (v1.1) | 2026-12-04 | primary (search extracts) | medium |
| C16 | DSC DEOL loop states by resistance: 0 Ω shorted (tamper), 5,600 Ω contact closed, 11,200 Ω contact open, infinite broken wire (tamper). | DSC HS2032 manual, "Double End of Line (DEOL) Resistors" (ManualsLib) | DSC | https://www.manualslib.com/manual/1293156/Dsc-Hs2032.html?page=5 | n.d. | 2026-12-04 | primary (via mirror) | medium |
| C17 | DSC DEOL works with normally closed devices only, and the manual says normally closed (no-EOL) loops must not be used in UL installations. | same as C16 | DSC | same as C16 | n.d. | 2026-12-04 | primary (via mirror) | medium |
| C18 | With DEOL, DSC panels report both short and open as tamper, and also treat a Keybus fault and zone-expander supervisory as tamper. The source is the older PC1832 manual. | DSC PC1832 manual (ManualsLib) | DSC | https://www.manualslib.com/manual/1031986/Dsc-Pc1832.html?page=13 | n.d. | 2026-12-04 | primary (older model, via mirror) | low |
| C19 | The DSC Neo installation guide has a table of maximum wire length to the EOL resistor (3,000 to 7,800 ft, 914 to 2,377 m). It depends on wire gauge, but which gauge goes with which length was not verified. | HS2016-HS2128 V1.13 Installation Guide (search extract) | DSC | https://cdn.shopify.com/s/files/1/1659/9809/files/HS2016-HS2032-HS2064_HS2128_V1-13_IG_Eng_R003.pdf | n.d. | 2026-12-04 | primary (search extract) | low |
| C20 | On Honeywell/Resideo VISTA-15P/20P, zone 1 must be wired with a 2 kΩ EOL (tighter tolerance, about 100 Ω). Zones 2–8 can be programmed NO, NC or EOL, with 2 kΩ for EOL. | How Do I Program a Wired Zone on a Vista Panel? / Vista-15P/20P hardwire zones | Alarm Grid; GeoArm (dealers) | https://www.alarmgrid.com/faq/how-do-i-configure-a-wired-zone-on-a-vista-panel | n.d. | 2026-12-04 | secondary | medium |
| C21 | The EOL resistor must sit at the far end of the loop, at the last device. Otherwise the zone is not properly supervised and may not report a cut wire. | Vista-15P/20P hardwire zones | GeoArm; Alarm Grid | https://support.geoarm.com/honeywell/vista15p-20p/hardwirezones | n.d. | 2026-12-04 | secondary | medium |
| C22 | CLC/TS 50131-7 (application guidelines) covers the design, planning, operation, installation, commissioning and maintenance of intrusion and hold-up systems, including inspection, functional testing and commissioning, and is aimed at installers and commissioning engineers handing systems over. Requirements themselves are in EN 50131-1. One listing shows the 2010 TS as withdrawn. | CLC/TS 50131-7:2010 catalogue entry | iTeh Standards (CENELEC catalogue); BSI Knowledge | https://standards.iteh.ai/catalog/standards/clc/0cf6f1cd-52ac-4f11-88b8-e1849afb76dd/clc-ts-50131-7-2003 | 2010 | 2026-12-04 | primary (catalogue page) | medium |
| C23 | Honeywell FlexGuard FG-1625 glassbreak detector: no minimum range and a maximum of 25 ft (7.6 m) to the glass. | FG-1625F dealer data sheet | Honeywell | https://prod-edam.honeywell.com/content/dam/honeywell-edam/hbt/en-us/documents/literature-and-specs/datasheets/hon-ba-fg-1625f-dealer-data-sheet.pdf | n.d. | 2026-12-04 | primary | medium |
| C24 | FlexGuard detectors that have a test mode must be in it for accurate FG-701 simulator testing. Window coverings are closed and the simulator held behind them, pointed at the detector, and the detector LED shows the hit. The FG-1625R guide says to hold the simulator within 15 ft of the detector. | FG-701 user guide; FG-1625R install guide | Honeywell (via Alarm Grid / SlideShare mirrors) | https://alarmgrid.com/documents/honeywell-fg701-user-guide | n.d. | 2026-12-04 | primary (via mirror) | medium |
| C25 | Honeywell advises testing the FG-1625R/RT glassbreak at least once a year. A dealer adds retesting whenever the room's acoustics change, for example new window coverings. | FG-1625R install guide; Alarm Grid FAQ | Honeywell; Alarm Grid | https://www.alarmgrid.com/documents/honeywell-fg1625r-install-guide | n.d. | 2026-12-04 | primary/secondary | medium |
| C26 | PIR detectors should not face windows, uninsulated walls, moving objects, heat or ventilation sources, large metal objects, direct sunlight, or draughts from fans or air conditioning (Bosch, Honeywell, Interlogix). | Bosch detector installation manual; Interlogix DD300 manual; Honeywell 998PI (search extracts) | Bosch; Interlogix; Honeywell/Ademco | https://cdn.commerce.boschsecurity.com/public/documents/Installation_Manual_enUS_2569283339.pdf | n.d. | 2026-12-04 | primary (search extracts) | medium |
| C27 | PIR mounting height depends on the model: Honeywell IS2560 2.3–2.7 m, 2GIG PIR100 2.3 m, Interlogix 1.8–3.0 m. Height changes the detection pattern. | Honeywell IS2560 install guide; 2GIG PIR100-345 guide; Interlogix DD300 | Honeywell; 2GIG; Interlogix | https://alarmgrid.com/documents/honeywell-is2560-install-guide | n.d. | 2026-12-04 | primary (via mirrors) | medium |
| C28 | The walk test uses the detector's LED or walk-test mode: walk across the field of view and the LED flashes on each detection. DSC says to walk-test again after any repositioning, and Inner Range recommends a walk test at least yearly. | 2GIG PIR1E-345 guide; DSC BV-300D manual; Inner Range detector guide | 2GIG/Brinks Home; DSC; Inner Range | https://brinkshome.com/help-center/articles/11-2gig-motion-detector-model-pir1e-345-guide | n.d. | 2026-12-04 | primary/secondary | medium |
| C29 | Before testing, the technician calls the monitoring centre (or uses the dealer portal), gives the account number and passcode, and has the operator confirm the account is on test. Afterwards the technician confirms each signal arrived and has the account taken off test. Testing without this risks dispatch and fines. | SOP ALR-002 NRMA Alarm Account Testing; How to test alarm signals | US Navy CNRMA; GeoArm | https://cnrma.cnic.navy.mil/Portals/81/CNRMA/Documents/SOP%20ALR-002%20ver%201_0%2009MAY19%20NRMA%20Alarm%20Account%20Testing.pdf | 2019-05-09 | 2026-12-04 | primary (government SOP) / secondary | high |
| C30 | How long an account stays on test depends on the provider (examples: 1 hour, up to 24 hours). | Surety / monitoring provider FAQs (search extracts) | dealers | https://suretyhome.com/faq/what-is-test-mode-and-how-do-i-enable-it/ | n.d. | 2026-12-04 | secondary | medium |
| C31 | Confirmation from an interactive-services portal (for example the Alarm.com network operations centre) does not show the central station received the signal, so the central station has to be checked directly. | How to test alarm signals | GeoArm | https://www.geoarm.com/how-to-test-alarm-signals.html | n.d. | 2026-12-04 | secondary | medium |
| C32 | DMP describes an "Exit Error" feature that lets the central station recognise an arming error without dispatching police, plus adjustable entry and exit times per door. Seen in a search extract only: the document returned 403. | LT-2010 (CP-01 application note) | DMP | https://www.dmp.com/assets/LT-2010.pdf | n.d. | 2026-12-04 | primary (search extract only) | low |

Summary: 32 claims. 23 are primary (including manufacturer documents read through mirrors or search extracts) and 9 secondary.

## Proposed checklists

### 1. Intrusion panel installation and power
- Applies to: an intrusion control panel or auxiliary power supply at installation.
- Ticked by: installer.

| # | item | phase | conf. | claims | VARIES |
|---|---|---|---|---|---|
| 1.1 | Connect earth ground before any other panel wiring, to the reference the manufacturer recommends (for example a ground rod or cold water pipe) with the specified wire gauge. The connection is not to telephone or electrical ground, and no other panel terminal is bonded to earth. | Installation | medium | C12 | manufacturer (Bosch 14–16 AWG); local electrical code |
| 1.2 | Wire the panel's AC transformer or power supply to an outlet or circuit that a user cannot switch off. Unverified this run: see gaps. | Installation | low | (none, see gaps) | code, manufacturer |
| 1.3 | Work out the standby battery from the panel's and every device's standby and alarm current, using the manufacturer's calculation section or chart. Record the required hours and Ah, and fit a battery at least that size. | Installation | medium | C13, C14 | listing or grade (standby hours set by UL listing, EN grade, AHJ); manufacturer |
| 1.4 | Fit the battery type the listing requires (sealed lead-acid or gel for UL) and set the programmable charge current to suit the battery. | Installation / Configuration | medium | C14 | manufacturer; listing |
| 1.5 | Stay within the auxiliary power module's maximum battery capacity, for example 36 Ah on the Bosch B520. | Installation | medium | C13 | manufacturer |
| 1.6 | Remove AC: panel stays up on battery and AC-fail trouble appears (and is reported once the programmed delay passes). Restore AC: trouble clears. | Testing | low | C11 (system test covers panel), C29 | manufacturer (AC-fail report delay) |
| 1.7 | Open the panel enclosure: tamper event shown at the keypad (and reported if programmed). | Testing | low | C18 (tamper behaviour) | manufacturer |
| 1.8 | Change installer and master codes from the factory defaults and record the new codes in the secure handover record. | Configuration | low | (none, see gaps) | manufacturer |
| 1.9 | Do not create duplicate or derivative user codes. Leave duress disabled unless the customer asks for it. | Configuration | medium | C7 | project |

### 2. Zone wiring and EOL supervision
- Applies to: every hardwired zone or loop.
- Ticked by: installer, and the commissioning technician for the tests.

| # | item | phase | conf. | claims | VARIES |
|---|---|---|---|---|---|
| 2.1 | Look up the panel's EOL value and fit that resistor, for example 2 kΩ on VISTA-P or 5.6 kΩ on DSC Neo. Never use a resistor from another brand by habit. | Installation | medium | C15, C20 | manufacturer |
| 2.2 | Fit the EOL resistor at the last device on the loop, not at the panel terminals. | Installation | medium | C21 | — |
| 2.3 | Where tamper supervision on the loop is needed, wire double EOL with NC devices, using the manufacturer's resistor pair (for example two 5.6 kΩ on DSC). | Installation | medium | C15, C17 | manufacturer; grade or project |
| 2.4 | Set each zone's supervision type in programming to match its wiring (for example DSC section [013] options for DEOL). | Configuration | medium | C15 | manufacturer |
| 2.5 | On UL installations, use no unsupervised normally closed loops. | Installation | medium | C17 | listing |
| 2.6 | Check loop length against the manufacturer's maximum wire length to EOL for the gauge used. | Installation | low | C19 | manufacturer; wire gauge |
| 2.7 | Measure each loop at the panel with the device closed. The reading matches the EOL value within the panel's tolerance (DSC DEOL: about 5.6 kΩ closed, about 11.2 kΩ open). | Testing | medium | C16, C20 | manufacturer |
| 2.8 | Open each device: zone shows open. Short the loop: zone shows tamper or alarm per programming. Cut the loop: zone shows trouble or tamper. Each restores when the fault is removed. | Testing | medium | C16, C18, C21 | manufacturer, grade |
| 2.9 | Fault a known-good loop by jumpering or fitting the bare EOL at the panel terminals. If the zone stays faulted, the problem is in the panel or programming, not the field wiring. | Testing | low | C20 | manufacturer |

### 3. Detector placement and walk test
- Applies to: PIR, dual-technology and glassbreak detectors.
- Ticked by: installer, and the commissioning technician for the walk test.

| # | item | phase | conf. | claims | VARIES |
|---|---|---|---|---|---|
| 3.1 | Mount each PIR at the height its own manual gives (about 1.8–3.0 m depending on the model) and record the height. | Installation | medium | C27 | manufacturer, model |
| 3.2 | Confirm the PIR does not look at windows, direct sunlight, heaters or radiators, HVAC vents, fans or moving objects. | Installation | medium | C26 | — |
| 3.3 | Put each detector in walk-test mode or enable its LED, then walk across the field of view at the far edge of the intended coverage: the LED shows each crossing. | Testing | medium | C28 | manufacturer |
| 3.4 | Walk-test again after any repositioning or change of mounting height. | Testing | medium | C27, C28 | — |
| 3.5 | Mount glassbreak detectors within the maximum range to the protected glass that the manufacturer states (for example 25 ft / 7.6 m on the FG-1625). | Installation | medium | C23 | manufacturer, model |
| 3.6 | Test each glassbreak detector with the manufacturer's simulator, the detector in test mode, window coverings closed and the simulator behind them: the detector LED confirms. | Testing | medium | C24 | manufacturer |
| 3.7 | Use the panel's walk-test or system-test mode to confirm every detector reports to its correct zone number and name. | Testing | medium | C11 | manufacturer |
| 3.8 | Record that detectors need retesting at least yearly, and after acoustic or layout changes, in the maintenance handover. | Testing | medium | C25, C28 | project, maintenance contract |

### 4. Sounder and tamper tests
- Applies to: internal and external sounders, plus enclosure and device tampers.
- Ticked by: commissioning technician.
- Thin evidence: most items are low.

| # | item | phase | conf. | claims | VARIES |
|---|---|---|---|---|---|
| 4.1 | Run the panel's system test: every programmed output, including the sounders, operates. | Testing | medium | C11 | manufacturer |
| 4.2 | Open each device and enclosure tamper: tamper shown at the keypad, and reported when monitored. | Testing | low | C18 | manufacturer, grade |
| 4.3 | Disconnect the bell or sounder circuit: bell-supervision trouble appears where the panel supervises it. Unverified this run. | Testing | low | (none) | manufacturer |
| 4.4 | Confirm that a Keybus or bus fault, or a missing expander, is reported as trouble or tamper. | Testing | low | C18 | manufacturer |

### 5. Communicator and monitoring-station test signals
- Applies to: any system reporting to a monitoring centre.
- Ticked by: commissioning technician.

| # | item | phase | conf. | claims | VARIES |
|---|---|---|---|---|---|
| 5.1 | Call the monitoring centre (or use its dealer portal), give the account number and passcode, and have the operator confirm the account is on test before sending anything. | Testing | high | C29 | monitoring centre procedure |
| 5.2 | Note how long the account will stay on test and finish inside it, or extend it. | Testing | medium | C30 | monitoring centre (for example 1 h to 24 h) |
| 5.3 | Send a test signal over each path (alarm on each zone, restore, tamper, AC fail, low battery, open/close). Monitoring centre confirms each one arrived on the correct account and zone. | Testing | medium | C29, C11 | project signal list |
| 5.4 | Where an interactive-services platform is in the path, confirm receipt with the central station itself, not only the platform's portal. | Testing | medium | C31 | provider |
| 5.5 | Have the monitoring centre take the account off test and confirm it is live, then record the operator and time. | Testing | high | C29 | — |
| 5.6 | Program the communicator and confirm the communicator test passes in the panel's system test. | Configuration / Testing | medium | C11 | manufacturer |

### 6. False-alarm reduction settings (CP-01)
- Applies to: panels sold or installed as CP-01-compliant (US jurisdictions that require it).
- Ticked by: installer at programming, designer at review.

| # | item | phase | conf. | claims | VARIES |
|---|---|---|---|---|---|
| 6.1 | Set exit time between 45 s and 2 min (default and recommended 60 s), long enough for the real exit path. | Configuration | medium | C2, C10 | jurisdiction; panel |
| 6.2 | Leave exit progress annunciation enabled. If silent exit is used, check the exit time doubles for that cycle. | Configuration | medium | C3, C10 | panel |
| 6.3 | Leave exit-time restart enabled, and auto stay arm on unvacated premises enabled. | Configuration | medium | C3, C9 | panel |
| 6.4 | Set entry delay to at least 30 s (range 30 s–4 min), with entry delay plus abort window no more than 1 min. | Configuration | medium | C4 | panel, jurisdiction |
| 6.5 | Leave the abort window enabled on all non-fire zones (15–45 s, default 30 s), with abort and cancel annunciation enabled. | Configuration | medium | C5 | panel |
| 6.6 | Set swinger shutdown to one trip on all non-fire zones. Disable it only on non-police-response zones. | Configuration | medium | C6 | panel |
| 6.7 | Where motion detectors overlap, enable cross zoning across two or more zones, with the cross-zone time set from the walk path. | Configuration | medium | C7 | premises layout |
| 6.8 | Enable fire alarm verification unless the smoke sensors self-verify. Enable call-waiting cancel if the customer's line has call waiting. | Configuration | medium | C8 | panel, line type |
| 6.9 | Arm with an exit error (door left open, re-entry): exit-time restart or exit error behaves as programmed, and the central station sees an exit-error or recent-closing signal, not an unexplained alarm. | Testing | low | C3, C32 | panel, monitoring centre |
| 6.10 | Trigger an alarm and disarm inside the abort window: the keypad shows that no alarm was sent. Repeat after the window closes: a cancel is sent and shown. | Testing | medium | C5 | panel |

### 7. Intrusion system handover to user
- Applies to: end of commissioning.
- Ticked by: commissioning technician.
- Thin evidence.

| # | item | phase | conf. | claims | VARIES |
|---|---|---|---|---|---|
| 7.1 | Explain exit and entry times, the abort or cancel window and what the keypad shows, because most false alarms come from the exit process. | Testing | medium | C10, C5 | — |
| 7.2 | Hand over a record of the commissioning tests, zone list, as-installed device locations and programming, and any temporary disconnections. | Testing | low | C22 | country (EN 50131-7 / PD 6662 in Europe and UK) |
| 7.3 | Tell the user to call the monitoring centre and put the account on test before any user test, and give them the test procedure. | Testing | medium | C29 | monitoring centre |
| 7.4 | Agree the maintenance interval (for example detectors retested at least yearly) and record it. | Testing | low | C25, C28, C22 | contract, grade, country |
| 7.5 | Have the user set their own user codes, with no duplicate or derivative codes and duress disabled unless it was agreed. | Configuration | medium | C7 | — |

## Leads and gaps

- **CP-01 text.** The primary PDF (SIA draft) would not extract: the fetch returned binary, and a local text extraction was unavailable. The CP-01 values above come from Bosch's compliance table, whose rows did not align cleanly. Cross-check them against another manufacturer's table (DMP LT-2010 returned 403; Honeywell and Resideo and DSC CP-01 tables are leads). The Security Sales claim that silent exit doubles the exit delay is secondary.
- **UL 681, UL 1023, UL 639, NFPA 731, EN 50131-1 grades, PD 6662, BS 8243.** None was searched successfully within the budget. Standby hours by listing (for example UL residential versus commercial burglary), EN grade-specific requirements, UK confirmed-alarm (BS 8243) commissioning, and the NFPA 731 installation and testing scope are all still open. A dedicated round should target their official pages.
- **CLC/TS 50131-7** was confirmed in scope (installation, commissioning, maintenance, handover), but the clauses were not read, and one listing shows the 2010 edition withdrawn. The current edition needs confirming.
- **Not evidenced this run, so kept low or left out:**
  - transformer on an unswitched circuit
  - default installer code values (for example DSC 5555) and the need to change them
  - keypad and expander bus length, wire gauge and addressing (Bosch SDI2, DSC Corbus, Vista ECP)
  - bell supervision
  - AC-fail report delay and low-battery thresholds
  - periodic test timer intervals
  - SIA DC-09 and Contact ID format settings and receiver configuration
  - dual-path supervision intervals
  - door contact gap figures
  - shock sensor sensitivity testing
  - microwave or dual-tech adjustment
  - pet immunity
  - environmental sensors
- **Primary PDFs not read.** The Bosch B5512 UL installation manual (CDN DNS failure, mirror refused) and the DSC Neo V1.13 installation guide (binary, encrypted) are the best single sources for most of these gaps. Retry them, or try ManualsLib page views.
- **Contradictions.**
  - Glassbreak test distance: the FG-1625R guide says hold the simulator within 15 ft, another guide says stand within 6 ft, and the detector range is 25 ft. The model's own instructions decide.
  - PIR mounting height varies by model (1.8–3.0 m), so no universal figure is given.
- **Leads:**
  - the US Navy CNRMA SOP ALR-002 (alarm account testing) may hold a fuller on-test and off-test procedure worth reading in full
  - Bosch Easy Series section 5.0 system test
  - DSC HS2032 manual pages on ManualsLib for DEOL and tamper behaviour
