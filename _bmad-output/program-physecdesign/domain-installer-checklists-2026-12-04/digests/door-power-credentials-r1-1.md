# Digest: door hardware, locking, power supplies, life safety and credentials (r1-1)

Research run 2026-12-04. 19 tool calls. Several manufacturer PDFs (Altronix AL400ULXB2/AL1024ULXB2 family, HES 5200, a university door commissioning form, FIA guidance on BS 7273-4) could not be read as text by the fetch tool, so claims drawn from them rest on search-result excerpts and are marked medium or low. No standard text was read; standards are summarised from public sources only.

## Claims

| id | claim | source title | publisher | URL | pub date | accessed | primary/secondary | confidence |
|---|---|---|---|---|---|---|---|---|
| C1 | Sensor release locking (2018 IBC 1010.1.9.9): a sensor near the door releases the electric lock when an approaching occupant is detected; permitted in all occupancies except Group H; a manual unlocking device near the door must directly interrupt power to the lock. | Doors in the means of egress: electrical locking systems permitted by the codes | ICC Building Safety Journal | https://www.iccsafe.org/building-safety-journal/bsj-technical/doors-in-the-means-of-egress-electrical-locking-systems-permitted-by-the-codes/ | 2020-11-02 | 2026-12-04 | primary | high |
| C2 | Door hardware release (2018 IBC 1010.1.9.10): a switch in the door hardware, operated by the egress action (push bar, lever), directly cuts power to the lock; all occupancies except Group H. | same as C1 | ICC Building Safety Journal | same as C1 | 2020-11-02 | 2026-12-04 | primary | high |
| C3 | For sensor-release doors the door locking system units must be listed to UL 294. | Sensor release electrically locked egress doors | Minnesota State Fire Marshal | https://dps.mn.gov/divisions/sfm/fire-code/fire-code-information-topic/sensor-release-electrically-locked-egress-doors | n.d. (2020 MSFC) | 2026-12-04 | primary | high |
| C4 | Manual release for sensor release: egress side, within 5 ft of the door, 40 to 48 in above floor, labelled "PUSH TO EXIT", directly cuts lock power independent of other electronics, door stays unlocked at least 30 s. | same as C3 | Minnesota State Fire Marshal | same as C3 | n.d. | 2026-12-04 | primary | high |
| C5 | Where a fire alarm or sprinkler system is interconnected, its activation unlocks the door and it stays unlocked until that system is reset. | same as C3 | Minnesota State Fire Marshal | same as C3 | n.d. | 2026-12-04 | primary | high |
| C6 | Loss of power to the occupant sensor or to the lock / locking control system must unlock the door. | same as C3 | Minnesota State Fire Marshal | same as C3 | n.d. | 2026-12-04 | primary | high |
| C7 | Test monthly both primary release functions (sensor and manual button; cover the motion sensor to test the button); test annually the fire alarm and sprinkler interconnections and loss-of-power fail-safe, by someone knowledgeable (typically fire alarm or low-voltage contractor). | same as C3 | Minnesota State Fire Marshal | same as C3 | n.d. | 2026-12-04 | primary | high |
| C8 | 2024 IBC/IFC special locking sections: 1010.2.10 door hardware release, 1010.2.11 sensor release, 1010.2.12 delayed egress (15 s, 30 s if AHJ approves), 1010.2.13 controlled egress I-1/I-2, 1010.2.14 elevator lobby doors, 1010.2.15 correctional; UL 294 or UL 1034 listing is required within those sections, not for access-controlled doors that are readily openable from the egress side (1010.2.9). State/local codes differ; the AHJ interprets. | Decoded: Locks on Dwelling Units and Sleeping Units | iDigHardware (Allegion) | https://idighardware.com/?p=37430 | 2026-04-02 | 2026-12-04 | secondary (manufacturer trade) | high |
| C9 | Section numbers move between editions (sensor release is 1010.1.9.9 in 2018, 1010.2.12 in 2021, 1010.2.11 in 2024); a fire department guideline cross-references editions. | search excerpts of iDigHardware pages and Austin Fire Dept Electrical Locking System Guideline | iDigHardware / City of Austin | https://austintexas.gov/sites/default/files/files/Fire/FireMarshal/AFD%20Electrical%20Locking%20System%20Guideline.pdf | n.d. | 2026-12-04 | secondary | medium |
| C10 | Many electric strikes are field-convertible between fail-safe and fail-secure (e.g. HES 5200 by moving selector pins); most ship fail-secure but some ship fail-safe, so the installed mode must be checked. | HES 5200 Install Instructions; SECO-LARM SD-995C24 manual (search excerpts) | HES / ASSA ABLOY; SECO-LARM | https://cdn11.bigcommerce.com/s-iqhkw55zf5/content/product-attachments/HES_5200_Install_Instructions.pdf | 2021 (file date) | 2026-12-04 | primary | medium |
| C11 | Strikes are commonly dual-voltage with different current per voltage (e.g. 300 mA at 12 VDC, 150 mA at 24 VDC); Allegion warns not to connect 24 VDC to a strike configured for 12 VDC. | Von Duprin 6211 electric strike installation instructions (search excerpt); Farnell strike datasheet | Allegion; Farnell | https://us.allegion.com/content/dam/allegion-us-2/web-documents-2/InstallInstructions/Von_Duprin_6211_6211DS_Electric_Strike_Single_Door_Mortise_or_Cylindrical_Application_Installation_Instructions_107682.pdf | n.d. | 2026-12-04 | primary | medium |
| C12 | One manufacturer requires a voltage regulator for all fail-safe applications of its strike. | Hager 2930 instructions I-EA00076 Rev04 (search excerpt) | Hager | https://hagerco.com/Files/Images/Images/Instructions/I-EA00076-Rev04.pdf | n.d. | 2026-12-04 | primary | low |
| C13 | Strike installation sheets give a wire-gauge table by round-trip cable distance and voltage. | HES 5200 Install Instructions (search excerpt) | HES / ASSA ABLOY | same as C10 | 2021 | 2026-12-04 | primary | medium |
| C14 | Maglock bond sensor (BondSTAT) gives an SPDT dry contact reporting lock bond status to access control or alarm (30 VDC, 1 A max); armature alignment tolerances are critical for bond and door-position sensing; output sense selectable by jumper on some models. | Securitron M32/M62/M82B and M370/M380 installation instructions (search excerpts) | Securitron / ASSA ABLOY | https://manualmachine.com/securitron/m62f/6895498-installation-instructions | Rev F 2011 / Rev G | 2026-12-04 | primary | medium |
| C15 | Securitron Magnalocks are internally suppressed, so an external MOV is not needed with them (stated in another Securitron product manual); other loads may need one. | Securitron TSH Touch Sense Handle installation instructions (search excerpt) | Securitron / ASSA ABLOY | https://cdn11.bigcommerce.com/s-iqhkw55zf5/content/product-attachments/Securitron_TSH_Touch%20Sense_Handle_Installation_Instructions.pdf | n.d. | 2026-12-04 | primary | medium |
| C16 | Access control power supplies: standby batteries must match the output voltage setting; battery size comes from a worksheet / table of standby and 5-minute alarm current; 40/65 AH batteries need a separate enclosure; charger current is limited (e.g. 3.6 A max on one board). | Altronix AL400ULXJ, AL1024ULXB2, AL175ULX, AL1024ULACM installation guides (search excerpts) | Altronix | https://www.altronix.com/library/pdf/installation_instructions/AL400ULXJ.pdf | various | 2026-12-04 | primary | medium |
| C17 | UL 294 rates standby power in four levels: I none, II at least 30 min, III at least 2 h, IV at least 4 h; level should be marked on equipment; model codes do not state which level is required. | Decoded: Code requirements for UL 294 (Doors & Hardware Dec 2015) | iDigHardware (Allegion) | https://idighardware.com/2015/11/decoded-code-requirements-for-ul-294-standard-for-access-control-system-units-december-2015/ | 2015-11 | 2026-12-04 | secondary | medium |
| C18 | UL 294 current edition is Ed. 8 (2023); a 2019 revision changed standby power requirements and added controlled/delayed egress and PoE requirements. | UL 294 product page; Intertek UL 294 notice | ANSI webstore; Intertek | https://www.intertek.com/life-safety-security/standards/ul-294/ | 2023 / 2019 | 2026-12-04 | primary | medium |
| C19 | BS 7273-4 sets three actuation categories (A critical, B standard, C indirect) with guidance for electronically locked escape doors; where a door fits more than one category, the highest applies. | FIA Guidance on BS 7273-4:2015+A2:2023 (search excerpt); BSI product page | Fire Industry Association; BSI | https://www.fia.uk.com/static/7d26914e-2452-4d27-a818874c2c2aceb1/FIA-Guidance-on-BS-7273-4-2015-A2-2023.pdf | 2023 | 2026-12-04 | primary | medium |
| C20 | BS 7273-4 A1:2021 addressed confusion between red fire alarm call points and door release units on electronically locked doors, which caused unwanted alarms. | Why we've amended the actuation of release mechanisms for doors standard | BSI | https://knowledge.bsigroup.com/articles/why-weve-amended-the-actuation-of-release-mechanisms-for-doors-standard | 2021 | 2026-12-04 | primary | medium |
| C21 | A door-held-open alarm occurs after an authorised entry when the door stays open longer than the programmed alarm shunt time. | Door Held Open Alarm (definition) | US DOE Directives | https://www.directives.doe.gov/terms_definitions/door-held-open-alarm | n.d. | 2026-12-04 | primary | high |
| C22 | Shunt time lets a door be opened without the point going to alarm/trouble; an extend time can prolong strike, buzz and shunt when the door stays open. | Bosch B9512G control panel manual (search excerpt) | Bosch | https://www.manualslib.com/manual/1286448/Bosch-B9512g.html?page=231 | n.d. | 2026-12-04 | primary | medium |
| C23 | Mercury door-forced shunt timer (DoorForceOpenShunt) ignores door-forced events for a per-door time in seconds; default 0 disables; it restarts each time the door closes; needs minimum controller firmware. | Configuring Mercury door forced open shunting on doors | Genetec | https://synergis-cloudlink-help.genetec.com/en/SCL_ConfiguringMercuryDoorForcedOpenShuntingOnDoors.html | n.d. | 2026-12-04 | primary | high |
| C24 | An owner's door commissioning form checks: activate REX, hold the door open and confirm the held alarm, confirm reader piezo / local audible on held door, exit from the secure side without alarm. | Electronic Access Door Commissioning Form (search excerpt) | Missouri S&T Design & Construction | https://designconstruction.mst.edu/media/campussupport/designconstruction/documents/contractordocuments/Electronic%20Access%20Door%20Commissioning%20Form%20(1).pdf | 2016, mod. 2025 | 2026-12-04 | secondary (owner spec) | medium |
| C25 | A REX sensor that keeps re-triggering keeps forced-door alarms shunted until relock; REX sensor placement/timing causes nuisance or missed forced alarms. | Avoiding nuisance door forced open alarms | Schneider Electric community | https://community.se.com/t5/Building-Automation-Knowledge/Avoiding-nuisance-door-forced-open-alarms/ta-p/6017 | n.d. | 2026-12-04 | secondary | low |
| C26 | Troubleshooting guidance: test the real outcome at the door first, then the app/cloud path separately; set held-open time to the approved operational requirement, not just to silence alarms. | Door held open, contact, request to exit troubleshooting | Security Wholesalers (AU) | https://www.securitywholesalers.com.au/guides/technical-support-guides/access-control-support/door-held-open-contact-request-to-exit-troubleshooting/ | n.d. | 2026-12-04 | secondary | medium |
| C27 | "Forced" = door opened without an authorised access event; "held" is a distinct state. | What do the different Door States in ACT mean? | Purdue University | https://service.purdue.edu/TDClient/32/Purdue/KB/Article/2351/What-do-the-different-Door-States-in-ACT-mean | n.d. | 2026-12-04 | secondary | medium |
| C28 | 125 kHz prox cards send a fixed, unencrypted number that cheap copiers clone; this cannot be fixed by firmware or software. | IACR ePrint 2023/450; IPVM card copier test / HID 125 kHz reports (summaries) | IACR; IPVM | https://eprint.iacr.org/2023/450.pdf | 2023 | 2026-12-04 | secondary (research / trade) | high |
| C29 | While a multi-technology reader still accepts legacy prox, a cloned legacy badge still opens the door; set a date to switch legacy reading off. | Legacy access card migration guide | NHI Mgmt Group | https://nhimg.org/legacy-access-card-migration-guide | n.d. | 2026-12-04 | secondary | medium |
| C30 | Secure cards configured so the reader reads only the card serial number (CSN) give no more security than prox. | same as C29 | NHI Mgmt Group | same as C29 | n.d. | 2026-12-04 | secondary | medium |
| C31 | Seos/iCLASS SE can be downgraded on readers left with 125 kHz/legacy fallback enabled; mitigation is disabling legacy fallback in reader configuration. | HID Standard Profile makes Seos as vulnerable as 125 kHz for downgrade attack | IPVM | https://new.ipvm.com/reports/seos-downgrade | n.d. | 2026-12-04 | secondary | medium |
| C32 | Pair credential migration with OSDP Secure Channel because the Wiegand reader-to-panel link is also weak. | same as C29 | NHI Mgmt Group | same as C29 | n.d. | 2026-12-04 | secondary | medium |
| C33 | H10301 26-bit format: even parity bit, 8-bit facility code, 16-bit card number (1 to 65,535), odd parity bit; facility code range given as 0 or 1 to 255 (sources differ). | Understanding Card Data Formats (white paper) | HID Global (hosted copy) | https://wcm-cce.cldnet.analog.com/media/en/technical-documentation/tech-articles/hid-understanding_card_data_formats-wp-en.pdf | n.d. | 2026-12-04 | primary | medium |
| C34 | Ordering compatible credentials requires the format (e.g. H10301), the site facility code and the starting card number. | HID 26-bit credentials format H10301 | ID Enhancements (reseller) | https://www.id-enhancements.com/hid-26bit-credentials-format-h10301/ | n.d. | 2026-12-04 | secondary | medium |

Primary: C1-C7, C10-C16, C18-C23, C33 (21 of 34).

## Proposed checklists

### 1. Electrified lock / strike installation
When: any electric strike, electrified mortise/cylindrical lock or electrified exit device. Who: installer; commissioning technician signs the last items.

| # | item | phase | conf | claims | VARIES |
|---|---|---|---|---|---|
| 1 | Record the lock's required fail mode from the door schedule (fail-safe or fail-secure) and confirm the device is physically set to that mode (selector pins/screw/jumper) before mounting. | Installation | medium | C10 | project; manufacturer |
| 2 | Confirm the lock's voltage setting matches the supply output (12 or 24 VDC, AC/DC) before first power-up; never apply 24 VDC to a 12 VDC configured device. | Installation | medium | C11 | manufacturer |
| 3 | Record the lock's rated current at the chosen voltage from its data sheet for the power budget. | Installation | medium | C11, C16 | manufacturer |
| 4 | Choose cable gauge from the manufacturer's round-trip-distance table; record run length and gauge. | Installation | medium | C13 | manufacturer |
| 5 | With the lock energised, measure voltage at the lock terminals (not at the supply): within the manufacturer's stated operating range. | Testing | low (unverified belief: standard practice, no source read) | C13 | manufacturer |
| 6 | Where the manufacturer requires a regulator or suppression device (e.g. regulator for fail-safe strikes, MOV or diode for unsuppressed coils), confirm it is fitted at the lock; skip where the device is internally suppressed. | Installation | low | C12, C15 | manufacturer |
| 7 | Check keeper/latch alignment: door closes and latches without binding; latch engages the strike with the door at rest and with light pressure (preload) on the door. | Installation | low (unverified belief) | - | manufacturer |
| 8 | Wire the lock or latchbolt monitoring switch (if fitted) to the controller input and confirm locked/unlocked status changes in the software. | Testing | medium | C14 | manufacturer |
| 9 | Remove power and confirm the lock goes to its scheduled fail state (fail-safe: free; fail-secure: locked from outside, free egress from inside). | Testing | medium | C6, C10 | code; project |
| 10 | For any lock that holds the egress side locked, confirm which special locking section applies (door hardware release, sensor release, delayed or controlled egress) and that the locking unit is UL 294 (or UL 1034) listed. | Configuration | high | C2, C3, C8 | country; code edition; AHJ |

### 2. Maglock and egress compliance (US model codes)
When: electromagnetic lock or any electrified lock that locks the egress side, sensor-release arrangement. Who: designer at review; installer; commissioning technician.

| # | item | phase | conf | claims | VARIES |
|---|---|---|---|---|---|
| 1 | Identify the adopted code edition and section for this door (sensor release is 1010.1.9.9 / 1010.2.12 / 1010.2.11 in 2018 / 2021 / 2024 IBC) and confirm with the AHJ. | Configuration | high | C8, C9 | jurisdiction; edition |
| 2 | Confirm the occupancy is not Group H. | Configuration | high | C1, C8 | code |
| 3 | Confirm the maglock / locking system units carry a UL 294 listing. | Installation | high | C3, C8 | country |
| 4 | Mount the egress-side sensor so it detects an occupant approaching the door; walk toward the door: lock releases before the occupant reaches it. | Testing | high | C1, C4 | code; manufacturer |
| 5 | Mount the manual release on the egress side within 5 ft of the door, 40 to 48 in above floor, signed "PUSH TO EXIT". | Installation | high | C4 | jurisdiction |
| 6 | Cover the motion sensor, press the button: lock power drops directly (wired in series with lock power, not only via controller) and the door stays unlocked at least 30 s. | Testing | high | C1, C4, C7 | jurisdiction |
| 7 | Trigger the fire alarm (or sprinkler flow) interface: door unlocks and stays unlocked until the fire system is reset. | Testing | high | C5, C7 | jurisdiction; AHJ |
| 8 | Remove power to the sensor, then to the lock/control system: door unlocks in each case. | Testing | high | C6, C7 | code |
| 9 | Align the armature per manufacturer tolerance and confirm the bond sensor output reports secure/not secure at the controller. | Installation | medium | C14 | manufacturer |
| 10 | Hand the owner the testing duty: monthly test of sensor and button, annual test of fire interface and power-loss release, with record forms. | Testing | high | C7 | jurisdiction |

### 3. Request-to-exit and door position switch
When: any controlled door with DPS and REX. Who: installer; commissioning technician.

| # | item | phase | conf | claims | VARIES |
|---|---|---|---|---|---|
| 1 | Confirm the REX type per door schedule (PIR, pushbutton, exit device switch, lever switch) and whether it must also cut lock power (code-required on sensor-release doors). | Configuration | high | C1, C2, C4 | code; project |
| 2 | Aim/mask the PIR REX so it covers only the egress approach and does not see the door gap or the secure side; confirm a hand slid through the gap does not trigger it. | Installation | low (unverified belief) | C25 | manufacturer |
| 3 | Set REX input sense (N/O or N/C) and supervision in the controller to match the wiring; confirm the input changes state in software. | Configuration | medium | C26 | manufacturer |
| 4 | Open the door: DPS reports open within a second; close it: reports closed. | Testing | medium | C24, C27 | - |
| 5 | Exit from the secure side using the REX: no forced alarm and no held alarm when the door closes within the shunt time. | Testing | medium | C24 | - |
| 6 | Check REX re-trigger behaviour: standing in front of the door does not keep the forced alarm shunted indefinitely; record the REX hold time. | Testing | low | C25 | manufacturer |
| 7 | On a maglock, confirm the bond sensor and DPS together distinguish "door closed but unlocked" from "secure". | Testing | medium | C14 | manufacturer |

### 4. Door end-to-end function test
When: every access-controlled door at commissioning, and after any change. Who: commissioning technician, with a second person at the head end if remote.

| # | item | phase | conf | claims | VARIES |
|---|---|---|---|---|---|
| 1 | Present a valid enrolled test credential: reader indicates grant, lock releases, "access granted" event with correct door, time and cardholder appears at the head end. | Testing | medium | C24, C26 | manufacturer |
| 2 | Open the door within the unlock time: DPS reports open, no forced alarm. | Testing | medium | C27 | - |
| 3 | Close the door: lock re-secures and DPS reports closed. | Testing | medium | C24 | - |
| 4 | Grant, open and hold the door past the held-open time: pre-alarm/piezo at the reader if configured, then held-open alarm at the head end; time it against the configured value. | Testing | high | C21, C22, C24 | project |
| 5 | Without a grant, open the door from the secure side (key override or force while unlocked by test): forced-door alarm at the head end. | Testing | high | C27 | - |
| 6 | Use REX to exit: no forced alarm. | Testing | medium | C24 | - |
| 7 | Present an invalid/unenrolled credential: denied indication, lock stays locked, "access denied" event logged. | Testing | low (unverified belief) | - | manufacturer |
| 8 | Activate the fire alarm interface: door releases; reset: door returns to normal. | Testing | high | C5 | jurisdiction |
| 9 | Check results first at the door, then confirm the same events on each client/app/cloud path separately. | Testing | medium | C26 | - |
| 10 | Record configured unlock, held-open and forced-shunt times; confirm they match the approved operational requirement, not values chosen to silence alarms. | Configuration | medium | C22, C23, C26 | project; manufacturer |

### 5. Access control power supply and battery
When: every lock / controller power supply. Who: installer; commissioning technician.

| # | item | phase | conf | claims | VARIES |
|---|---|---|---|---|---|
| 1 | Sum the rated currents of every load on each output (locks, readers, sensors) and confirm total is within the supply rating. | Configuration | medium | C11, C16 | manufacturer |
| 2 | Set output voltage to match the locks before connecting loads; measure output with no load and with all locks energised. | Installation | medium | C11, C16 | manufacturer |
| 3 | Confirm battery voltage matches the output voltage setting. | Installation | medium | C16 | manufacturer |
| 4 | Size batteries from the manufacturer's worksheet/table using standby and alarm current for the required standby time; record AH and time. | Configuration | medium | C16, C17 | project; UL 294 level |
| 5 | Record the required UL 294 standby power level (I none, II 30 min, III 2 h, IV 4 h) from the specification; code does not fix one. | Configuration | medium | C17, C18 | project; jurisdiction |
| 6 | House large batteries (40/65 AH class) in a separate enclosure where the manufacturer requires it. | Installation | medium | C16 | manufacturer |
| 7 | Wire AC-fail and low-battery supervision outputs to controller inputs; remove AC: AC-fail event at the head end and locks keep their state on battery. | Testing | low (outputs exist per manuals; test step is unverified belief) | C16 | manufacturer |
| 8 | Confirm each output's protection (fuse or PTC) per output and label outputs with door served. | Installation | low (unverified belief) | - | manufacturer |
| 9 | Label battery with install date; record replacement interval per manufacturer. | Installation | low (unverified belief) | - | manufacturer |

### 6. Fire alarm release interface
When: any door whose locks must release on fire alarm (sensor release, delayed egress, maglocks, stair doors). Who: designer at review; installer; fire alarm contractor with commissioning technician.

| # | item | phase | conf | claims | VARIES |
|---|---|---|---|---|---|
| 1 | List the doors that must release on fire alarm and the code/AHJ basis for each. | Configuration | high | C5, C8 | jurisdiction |
| 2 | Agree the interface point and responsibility with the fire alarm contractor (relay contact from the fire panel to the lock power supply's fire input or lock power circuit). | Configuration | medium | C7 | project |
| 3 | Confirm the release cuts lock power in hardware, not only through controller software. | Installation | medium | C1, C4 | code |
| 4 | Activate the fire alarm: all listed doors unlock; record each door. | Testing | high | C5, C7 | - |
| 5 | Confirm doors stay unlocked until the fire alarm system is reset (not until the access controller is reset). | Testing | high | C5 | jurisdiction |
| 6 | Where a sprinkler system is interconnected, test release on sprinkler activation the same way. | Testing | high | C5, C7 | jurisdiction |
| 7 | UK: classify each electronically locked escape door to a BS 7273-4 actuation category (A, B or C; highest applies where several fit) and design and test to that category. | Configuration | medium | C19 | country (UK) |
| 8 | UK: use a door release unit visibly distinct from red fire alarm call points. | Installation | medium | C20 | country (UK) |
| 9 | Record annual interface testing duty for the owner. | Testing | high | C7 | jurisdiction |

### 7. Credential format and enrolment
When: every system at configuration and each new credential batch. Who: commissioning technician; system administrator.

| # | item | phase | conf | claims | VARIES |
|---|---|---|---|---|---|
| 1 | Record the credential technology and format (e.g. H10301 26-bit, a secure-credential profile) and the site facility code from the order or existing system. | Configuration | medium | C33, C34 | project; manufacturer |
| 2 | Present a sample card from each batch at an enrolment reader and confirm the decoded facility code and card number match the printed/ordered values. | Testing | medium | C33 | manufacturer |
| 3 | Where 125 kHz prox is in use, record it as a known cloning risk in the handover and recommend migration. | Configuration | high | C28 | project |
| 4 | When secure credentials are used, confirm readers read the secure application data, not only the card serial number. | Configuration | medium | C30 | manufacturer |
| 5 | Disable legacy/125 kHz fallback on multi-technology readers once migration ends; record the switch-off date. | Configuration | medium | C29, C31 | project |
| 6 | Where readers support it, use OSDP Secure Channel rather than Wiegand for the reader link. | Configuration | medium | C32 | manufacturer |
| 7 | Enrol a named test credential, verify grant on authorised doors and deny on others (schedule and access level working). | Testing | low (unverified belief) | - | manufacturer |
| 8 | Test anti-passback if configured: second entry without exit is denied or alarmed as set. | Testing | low (unverified belief) | - | manufacturer; project |
| 9 | Delete or disable all test credentials and test cardholder records before handover; confirm they are denied. | Testing | low (unverified belief) | - | project |

## Leads and gaps

- PDFs unreadable: Altronix ULXB2 family manual, HES 5200 sheet, Missouri S&T commissioning form and FIA BS 7273-4 guidance were fetched but came back as binary; their content here rests on search excerpts. A second pass with a PDF text extractor would firm up C10-C16, C19, C24 (supervision thresholds, fire-input wiring, wire tables, full commissioning steps).
- Not evidenced this run (kept as low-confidence beliefs or omitted): flyback diode on DC lock coils, voltage-drop arithmetic, AC-fail/low-battery thresholds, battery replacement interval, UL 603, LifeSafety Power manuals, anti-passback, schedules, mobile credentials, DESFire EV2/EV3 specifics, test-credential deletion.
- Stairwell re-entry (doors locked from the stair side must unlock on fire alarm / from fire command centre) and NFPA 101 7.2.1.6 were not retrieved; the one iDigHardware article on fire-protection requirements for special locking (Feb 2026) timed out. Worth a dedicated fetch.
- Section numbering contradiction: the brief cites IBC 1010.2.12/1010.2.13 for sensor release / door locking systems; sources show 1010.2.12 is sensor release in 2021 but delayed egress in 2024, and 1010.2.13 is delayed egress (2021) or controlled egress (2024). Checklists should cite the function, with the section looked up per adopted edition.
- UL 294 standby levels come from a 2015 trade summary; the standard was revised in 2019 (standby power changed). Verify the current levels.
- Facility code range: sources disagree whether 0 is valid (0-255 vs 1-255).
- BS EN 1125 / BS EN 179 (panic / emergency exit hardware) were not researched.
- Leads: Austin Fire Department Electrical Locking System Guideline (cross-references IBC editions); Minnesota SFM monthly and annual test record forms; Bosch and Genetec shunt/extend timer docs for a "held/forced timing" checklist section.
