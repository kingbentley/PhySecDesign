# Digest: access control and door hardware gaps, round 2 (part 1)

Scope: follow-up round on RS-485, Wiegand, OSDP and door hardware gaps. All evidence retrieved 2026-12-04. 20 web calls used. PDFs from ti.com, hidglobal (via an Australian distributor mirror) and lifesafetypower.com were extracted locally with pdftotext. analog.com (Maxim AN763) timed out and was not read; Schneider Electric's FAQ was used for shield and ground conductor instead.

## Claims

| id | claim | source title | publisher | URL | pub date | accessed | primary/secondary | confidence |
|---|---|---|---|---|---|---|---|---|
| R2-1 | The RS-485 standard specifies up to 32 unit loads and a 4000 ft maximum cable length (at 100 kbps). | The RS-485 Design Guide (SLLA272D) | Texas Instruments | https://www.ti.com/lit/an/slla272d/slla272d.pdf | 2008, rev. May 2021 | 2026-12-04 | primary | high |
| R2-2 | At low data rates line resistance, not switching, limits length; for 22 AWG 120 ohm UTP the -6 dB point is at about 1200 m. A rule of thumb is length [m] x data rate [bps] < 10^7, which is conservative. | SLLA272D, fig. 9-1 | Texas Instruments | as R2-1 | May 2021 | 2026-12-04 | primary | high |
| R2-3 | The trunk is terminated with 120 ohm resistors, one at each cable end, matched to Z0 = 120 ohm; stubs should be as short as possible. | SLLA272D | Texas Instruments | as R2-1 | May 2021 | 2026-12-04 | primary | high |
| R2-4 | Standard-conforming receivers detect a differential input down to 200 mV. Built-in transceiver failsafe gives a worst-case noise margin of only 10 mV, so external failsafe biasing (resistive divider giving VAB = 200 mV + noise) is needed in noisy environments. | SLLA272D, sec. 7 | Texas Instruments | as R2-1 | May 2021 | 2026-12-04 | primary | high |
| R2-5 | A unit load is about 12 kohm; drivers must drive 32 UL; reduced-load transceivers (e.g. 1/8 UL) allow up to 256 nodes; external failsafe biasing can consume up to 20 UL of bus loading, reducing the node count. | SLLA272D | Texas Instruments | as R2-1 | May 2021 | 2026-12-04 | primary | high |
| R2-6 | Connecting remote grounds directly with a ground wire is not recommended (ground loop currents); the standard recommends separating device ground from local system ground with resistors; galvanic isolation is the robust approach for large ground potential differences. | SLLA272D, sec. 11 | Texas Instruments | as R2-1 | May 2021 | 2026-12-04 | primary | high |
| R2-7 | Typical RS-485 cable: 120 ohm, 22-24 AWG twisted pair (example Belden 3109A). | SLLA272D, fig. 5-1 | Texas Instruments | as R2-1 | May 2021 | 2026-12-04 | primary | high |
| R2-8 | The shield should generally be connected to chassis (installation) ground at one end of the cable; an RC network may be used at the other end. | RS485 shielding and grounding FAQ FA221785 | Schneider Electric | https://www.se.com/us/en/faqs/FA221785/ | 2007, mod. 2023-12-19 | 2026-12-04 | primary | medium |
| R2-9 | The RS-485 standard does not specify a ground wire, but one is needed as a return path for common-mode currents; where ground is used as return, 100-120 (ohm) resistors may limit ground currents. | Schneider FA221785 | Schneider Electric | as R2-8 | 2023-12-19 | 2026-12-04 | primary | medium |
| R2-10 | Note the apparent tension: TI does not recommend a direct ground wire between remote grounds; Schneider says a ground/return wire is needed. Both agree on limiting ground current (resistors) or isolation. Device manuals decide the common terminal. | R2-6, R2-9 | TI / Schneider | as above | | 2026-12-04 | primary | medium |
| W-1 | HID Signo reader: Wiegand max 500 ft with 18 AWG (152 m), 300 ft with 20 AWG (91 m); RS-485 max bus 4,000 ft with 24 AWG (1,219 m), max 1,640 ft (500 m) between nodes. | HID Signo Reader Install Guide PLT-03704 Rev A.4 | HID Global (distributor mirror lsc.com.au) | https://lsc.com.au/Documents/Hid%20Signo%20Installation%20Guide.pdf | Nov 2022 | 2026-12-04 | primary | high |
| W-2 | Older HID guides (iCLASS SE RPKCL40E, CX-8525) state 500 ft at 22 AWG; other controller vendors state less (Verkada 250 ft at 22 AWG; Schneider Continuum ACX 200 ft at 22 AWG). Reader length is model- and controller-specific. | search result summaries of HID/Verkada/Schneider documents | various | https://usermanual.wiki/HID-Global/RPKCL40E/info ; https://help.verkada.com/access-control/hardware-installation/recommended-wires-for-access-controllers ; https://community.se.com/t5/Knowledge-Base/Maximum-Cable-Length-Between-ACX-and-Card-reader/ta-p/6311 | n.d. | 2026-12-04 | primary (not opened; search snippets only) | low |
| W-3 | HID Signo terminals: +VDC, Ground, Data1/RS485-A, Data0/RS485-B, LED GRN input, Beeper input, Hold/LED BLUE input, LED RED input, Tamper 1, Tamper 2, drain (pigtail). | HID Signo PLT-03704 | HID Global | as W-1 | Nov 2022 | 2026-12-04 | primary | high |
| W-4 | HID Signo: tamper is enabled by default, normally closed, opens when the mounting plate is removed; tamper contacts rated 0-12 VDC 100 mA. | HID Signo PLT-03704 | HID Global | as W-1 | Nov 2022 | 2026-12-04 | primary | high |
| W-5 | HID Signo: Wiegand D0/D1 wires may be reused for OSDP, but standard Wiegand cable may not meet RS-485 twisted-pair recommendations; recommended OSDP cable is 4-conductor twisted pair with overall shield (Belden 3107A or equivalent). | HID Signo PLT-03704 | HID Global | as W-1 | Nov 2022 | 2026-12-04 | primary | high |
| W-6 | HID Signo: for OSDP runs over 200 ft (61 m) or with EMF interference, fit a 120 +/- 2 ohm resistor at the RS-485 termination ends. | HID Signo PLT-03704 | HID Global | as W-1 | Nov 2022 | 2026-12-04 | primary | high |
| W-7 | HID Signo: earlier iCLASS readers had reversed RS-485 A/B wiring; check connections when upgrading. | HID Signo PLT-03704 | HID Global | as W-1 | Nov 2022 | 2026-12-04 | primary | high |
| W-8 | HID Signo keypad in 26-bit emulation: facility code 1-255, no default; entered within five seconds of power-up; two short beeps after a PIN means the facility code is not configured. | HID Signo PLT-03704 | HID Global | as W-1 | Nov 2022 | 2026-12-04 | primary | high |
| W-9 | Wiegand is unencrypted; an ESPKey placed on the wires behind a reader captures badge numbers travelling to the controller. | Breaking into secure facilities with OSDP | Bishop Fox | https://bishopfox.com/blog/breaking-into-secure-facilities-with-osdp | 2023-08-09 | 2026-12-04 | secondary (security research) | high |
| W-10 | Being attached directly to the Wiegand lines lets such a device replay captured credentials and write arbitrary data (BLEKey research); ESPKey offers one-click replay via its Wi-Fi web interface; installing it requires pulling the reader off the wall. | BLEKey (Black Hat USA 2015); NetSPI; LRQA (search summaries) | Black Hat / NetSPI / LRQA | https://www.blackhat.com/docs/us-15/materials/us-15-Evenchick-Breaking-Access-Controls-With-BLEKey-wp.pdf ; https://www.netspi.com/blog/technical/adversary-simulation/a-new-tastic-thief/ | 2015; n.d. | 2026-12-04 | secondary (not opened) | medium |
| O-1 | OSDP was created 2008 by HID, Mercury and Lenel, owned by SIA since 2012; approved by IEC as IEC 60839-11-5:2020 (May 2020); Secure Channel uses AES-128; v2.2.2 released Oct 2024. | Open Supervised Device Protocol | Security Industry Association | https://www.securityindustry.org/industry-standards/open-supervised-device-protocol/ | n.d. | 2026-12-04 | primary | high |
| O-2 | OSDP Verified tests a device's conformance to the SIA OSDP standard and related performance profiles; verified products are listed on SIA's OSDP Verified Product List. The page does not name the version, profiles or whether Secure Channel is mandatory. | SIA OSDP Verified | Security Industry Association | https://www.securityindustry.org/industry-standards/open-supervised-device-protocol/sia-osdp-verified/ | n.d. | 2026-12-04 | primary | high |
| O-3 | OSDP commands/replies: osdp_LED (0x69) reader LEDs; osdp_BUZ (0x6A) buzzer; osdp_LSTAT/LSTATR local status; osdp_ISTAT/ISTATR inputs; osdp_RSTATR reader tamper status; osdp_FILETRANSFER (0x7C) multi-part file transfer with FTSTAT reply; osdp_KEYSET (0x75) sets the Secure Channel key; osdp_COMSET changes address/baud. | LibOSDP: Commands and Replies | LibOSDP project | https://doc.osdp.dev/protocol/commands-and-replies.html | n.d. | 2026-12-04 | secondary | medium |
| O-4 | OSDP encryption is optional; the reader's initial capability reply is unencrypted so an attacker can force a downgrade; a controller left in install mode will hand out the SCBK; weak/default keys are common; key capture is possible when a replacement reader is keyed on the production wire. | Breaking into secure facilities with OSDP | Bishop Fox | as W-9 | 2023-08-09 | 2026-12-04 | secondary (security research) | high |
| O-5 | Recommendations: require Secure Channel and refuse unencrypted readers; disable install mode except while installing a reader; buy SIA OSDP Verified hardware; treat reader tamper and sudden reader outages as possible attacks; for high security, key readers on a short isolated cable before mounting. | Bishop Fox | Bishop Fox | as W-9 | 2023-08-09 | 2026-12-04 | secondary | high |
| O-6 | Genetec Synergis with AXIS A1601 (firmware 1.84.4+): tick "Reader is OSDP", choose connection setting "Encrypted"; reuse an existing key or put the reader into installation mode and paste a chosen key. Axis Secure Entry flags a door whose reader lacks or has Secure Channel turned off as an error; Axis A4120 readers in secure mode refuse unencrypted communication. | Enabling OSDP Secure Channel readers on AXIS A1601 controllers (search summary) | Genetec / Axis | https://techdocs.genetec.com/r/en-US/SynergisTM-Appliance-Configuration-Guide-11.4.1/Enabling-OSDP-Secure-Channel-readers-on-AXIS-A1601-controllers | n.d. | 2026-12-04 | primary (search summary, page not opened) | medium |
| D-1 | NFPA 101 2018 retitled the section "Sensor-Release of Electrical Locking Systems" (was "Access-Controlled Egress Door Assemblies"); IBC 2015 retitled it "Sensor Release of Electrically Locked Egress Doors". Conditions: sensor on egress side unlocks on approach; unlock on loss of power to sensor or lock; manual release device 40-48 in above floor within 5 ft, marked "Push to Exit", directly interrupting lock power and unlocking at least 30 s; unlock on fire alarm or sprinkler activation (where provided) until reset; units listed to UL 294 in some editions. | Decoded: Access-Controlled Egress Doors | iDigHardware (Allegion) | https://idighardware.com/2017/07/decoded-access-controlled-egress-doors-august-2017/ | 2017-07-06 | 2026-12-04 | secondary (manufacturer code consultant) | high |
| D-2 | NFPA 101 numbering differs by edition (7.2.1.6.2 or 7.2.1.6.3 in different posts); permission comes from the occupancy chapters; mercantile chapters require supervised fire detection or sprinklers. | iDigHardware search results | iDigHardware | https://idighardware.com/sla/ | n.d. | 2026-12-04 | secondary | medium |
| D-3 | Maglocks may be used on elevator lobby doors and on stair doors needing re-entry, each with separate code requirements; stair doors typically meet sensor-release or door-hardware-release on the egress side plus re-entry requirements on the stair side. | iDigHardware 2017 | iDigHardware | as D-1 | 2017 | 2026-12-04 | secondary | medium |
| D-4 | IBC 2018: sensor release (1010.1.9.9) and door hardware release (1010.1.9.10) permitted in all occupancies except Group H; manual unlocking device must directly interrupt lock power; door-hardware switch is activated by the opening action. Delayed egress (1010.1.9.8) and controlled egress (1010.1.9.7, I-1/I-2 only) require sprinklers or detection and release on activation. | Doors in the means of egress: Electrical locking systems permitted by the codes | ICC Building Safety Journal | https://www.iccsafe.org/building-safety-journal/bsj-technical/doors-in-the-means-of-egress-electrical-locking-systems-permitted-by-the-codes/ | 2020-11-02 | 2026-12-04 | primary (code body publication) | high |
| D-5 | Securitron: Magnalocks are internally suppressed, so an MOV is not needed; where an MOV is used it has no polarity and goes as close to the lock as possible; red is +, black is -; reversed polarity does not damage but the lock will not operate; a parallel reverse diode across a Magnalock is shown as incorrect in one manual. | Securitron Magnalock manuals (search summaries) | Securitron / ASSA ABLOY | https://manualmachine.com/securitron/mm15g/6894250-installation-instructions | n.d. | 2026-12-04 | primary (not opened) | medium |
| D-6 | LifeSafety Power AN-31: inductive locks generate a reverse-polarity back-EMF spike when power is removed; good practice is a reverse diode on every lock circuit (internal diodes can fail); place it at the lock, or at the supply side after the relay in retrofits; use a general purpose power diode such as 1N4000 series, not small signal; if a large maglock shows release delay (up to about 2 s) remove the diode from that lock. | Application Note AN-31 Lock Output Diode Protection | LifeSafety Power | https://www.lifesafetypower.com/docs/an31_diode_protection.pdf | July 2021 | 2026-12-04 | primary | high |
| D-7 | Alarm.com: adding an external diode or MOV to a lock with internal protection can cause delayed or failed unlocking; for 12/24 VDC strikes a 1N4002 or equivalent is typical. | Does access control locking hardware require a diode or MOV (search summary) | Alarm.com | https://answers.alarm.com/Partner/Installation_and_Troubleshooting/Access_Control/Access_Control_Entry_Exit_Devices/Access_Control_Locking_Hardware/Does_Access_Control_locking_hardware_require_a_diode_or_MOV | n.d. | 2026-12-04 | primary (not opened) | medium |
| P-1 | Altronix access power supplies: AC fail and low battery supervision are form C relay contacts (some add battery-presence supervision); AL600ULXB reports AC/brownout fail within 1 minute, delay up to 6 h by cutting the "AC delay" jumper; relays are normally energized while power is present (fail-safe reporting); reporting wiring 22-18 AWG power limited. | Altronix installation manuals AL201ULB, AL600ULXB, AL400UL, AMC series (search summaries) | Altronix | https://s3.amazonaws.com/s3-absupply-net/pdf/altronix_al600ulxb_inst.pdf ; https://www.altronix.com/library/pdf/installation_instructions/AL201ULB.pdf | n.d. | 2026-12-04 | primary (not opened) | medium |
| P-2 | Altronix fire alarm interface: dry trigger input (AL175ULX); NC, NO or polarity-reversal input from an FACP signalling circuit (ACMCBJ series); fire alarm disconnect selectable per output (ACM series); some boards need a 2.2 k EOL across TRIGGER or stay in alarm. | Altronix manuals (search summaries) | Altronix | https://www.altronix.com/library/pdf/installation_instructions/ACMCBJseries.pdf | n.d. | 2026-12-04 | primary (not opened) | medium |

Primary count: 27 of 35 claims are from primary sources (10 of those 27 from search summaries of primary documents that were not opened, marked medium or low).

## Proposed checklists

No new checklists. Updated items for six existing checklists follow.

### Updated items: RS-485 bus wiring and termination

Applies to: OSDP readers, panel-to-panel and controller-to-subpanel RS-485 buses. Ticked by: installer (install), commissioning technician (test).

1. Confirm cable is 120 ohm twisted pair, 22-24 AWG (or the reader/controller maker's named cable). Installation. high. R2-7, W-5. VARIES: manufacturer.
2. Lay out the bus as a daisy chain with short stubs; record total bus length and longest node-to-node length against the maker's limits (e.g. 4,000 ft bus, 1,640 ft between nodes for one reader family). Installation. high. R2-1, R2-3, W-1. VARIES: manufacturer, data rate.
3. Check bus length against data rate: about 1200 m (4000 ft) is the low-rate ceiling; at higher baud, length x bps < 10^7 is a conservative check. Configuration. high. R2-1, R2-2. VARIES: baud rate.
4. Fit 120 ohm termination at the two physical ends of the trunk only (some makers say only above a set length, e.g. 200 ft). Installation. high. R2-3, W-6. VARIES: manufacturer.
5. Land the shield/drain at one end only (normally the controller), insulated and not touching at the device end. Installation. medium. R2-8. VARIES: manufacturer, site earthing.
6. Run a signal common (reference) conductor to every node where the devices provide a common terminal; do not use the shield or drain as the common. Installation. medium. R2-9, R2-6, R2-10. VARIES: manufacturer (some isolated or two-wire devices have no common).
7. Count unit loads: 32 UL per segment for standard transceivers, more for 1/4 or 1/8 UL parts; subtract load taken by bias resistors. Configuration. high. R2-5. VARIES: transceiver.
8. Check whether the controller already has failsafe bias; enable bias at one point only (normally the controller), add none elsewhere. Configuration. medium. R2-4, R2-5. VARIES: manufacturer.
9. Power off, all devices connected: measure A-B resistance at the controller; about 60 ohm with both ends terminated, about 120 ohm with one, high with none. Testing. high. R2-3. VARIES: bias network (lowers the reading slightly).
10. Power on, bus idle: measure A-B differential; it should be above 200 mV in the failsafe direction where bias is fitted. Testing. high. R2-4. VARIES: manufacturer.
11. Check A/B polarity at each device against the maker's terminal labels (some families reversed A/B between generations). Testing. high. W-7. VARIES: manufacturer.
12. Where nodes are in different buildings or on separate supplies, record the isolation method (isolated transceivers or isolators) rather than a bare ground link. Installation. medium. R2-6. VARIES: project.

### Updated items: Wiegand reader (legacy) installation

Applies to: Wiegand or clock-and-data readers. Ticked by: installer; designer at review for the security items.

1. Check the run length and gauge against the reader's own table (e.g. 500 ft at 18 AWG for one current reader, 500 ft at 22 AWG for older ones) and the controller's limit (some are 200-250 ft at 22 AWG); use the shorter. Installation. medium. W-1, W-2. VARIES: manufacturer.
2. Use multi-conductor cable with overall shield; land the drain at the controller only. Installation. medium. W-1, W-3, R2-8. VARIES: manufacturer.
3. Land D0, D1, ground, power, LED (green/red), beeper and hold per the reader's colour table; record unused cores. Installation. high. W-3. VARIES: manufacturer.
4. Wire reader tamper (normally closed, opens on plate removal) to a supervised controller input. Installation. high. W-4, O-5. VARIES: manufacturer.
5. Set the format in the controller to match the cards (e.g. 26-bit H10301) and enter the facility code; for keypad readers in 26-bit emulation set the reader's facility code per its guide. Configuration. medium. W-8. VARIES: manufacturer, card format.
6. Present a card: controller logs the expected card number and facility code. Testing. medium. W-8.
7. Grant and deny tests: green LED and beep on grant, red on deny, driven by the controller lines. Testing. medium. W-3. VARIES: controller LED mode.
8. Remove the reader from its plate: controller logs a tamper alarm. Testing. high. W-4, O-5.
9. Record that Wiegand is unencrypted and open to sniff/replay devices on the reader wires; flag the door for OSDP Secure Channel upgrade and note whether the reader can be re-used on the same cores (cable may not meet RS-485 twisted-pair needs). Configuration (designer at review). high. W-9, W-10, W-5. VARIES: project.

### Updated items: OSDP reader commissioning

Applies to: OSDP readers on an RS-485 bus. Ticked by: commissioning technician; designer at review for security settings.

1. Check reader and controller appear on SIA's OSDP Verified list (record version/profile where shown). Configuration. medium. O-2, O-5. VARIES: product.
2. Set each reader's unique OSDP address and baud to match the controller (osdp_COMSET or reader config card). Configuration. medium. O-3. VARIES: manufacturer.
3. Complete RS-485 checklist items 9-11 before bringing readers online. Testing. high. R2-3, R2-4.
4. Enable Secure Channel per reader in the controller ("Encrypted" or equivalent) and set it to refuse unencrypted readers. Configuration. high. O-4, O-5, O-6. VARIES: manufacturer.
5. Key readers with a site-unique key (not a default or sample key); for high-security sites key on a short isolated cable before mounting. Configuration. high. O-4, O-5. VARIES: project.
6. Turn install mode off on the controller (and the reader) once each reader has its key; record when it was turned off. Configuration. high. O-4, O-5, O-6.
7. Confirm the controller shows the reader online and secure (no "secure channel off" warning). Testing. medium. O-6. VARIES: manufacturer.
8. Grant and deny: reader LED and buzzer follow controller commands (osdp_LED, osdp_BUZ). Testing. medium. O-3.
9. Remove the reader from its plate: controller logs reader tamper (reported over OSDP status replies). Testing. medium. O-3, W-4.
10. Disconnect the bus at one reader: controller raises an offline/communication alarm within its poll timeout. Testing. medium. O-5. VARIES: manufacturer.
11. If firmware is updated over the bus (osdp_FILETRANSFER), record the before/after version and reconfirm Secure Channel afterwards. Configuration. low. O-3, O-5. VARIES: manufacturer.
12. Agree with the operator that reader tamper and sudden reader outages are alarm events, not nuisance. Configuration (designer at review). medium. O-5.

### Updated items: Maglock and egress compliance

Applies to: electromagnetic locks and other electrical locking on egress doors. Ticked by: installer; designer at review; AHJ acceptance per project.

1. Confirm the locking arrangement is permitted for the occupancy in the adopted edition (NFPA 101 chapter, IBC section numbering changes by edition; not Group H under IBC). Configuration (designer). high. D-2, D-4. VARIES: country, code, edition, occupancy.
2. Sensor release: egress-side sensor unlocks on approach. Testing. high. D-1, D-4. VARIES: code.
3. Fit a manual release 40-48 in above floor within 5 ft of the door, marked "Push to Exit". Installation. high. D-1. VARIES: code, edition.
4. Press the manual release: lock power is cut directly (not through the controller) and the door stays unlocked at least 30 s. Testing. high. D-1, D-4. VARIES: code.
5. Remove power to the lock and to the sensor in turn: door unlocks. Testing. high. D-1.
6. Activate the fire alarm or sprinkler signal (where provided): door unlocks and stays unlocked until the fire system is reset. Testing. high. D-1, D-4, P-2. VARIES: code, project.
7. Door hardware release alternative: switch in the lever or panic bar directly interrupts lock power on the opening action. Testing. high. D-4.
8. Record UL 294 listing of the locking system units where the edition requires it. Configuration. medium. D-1. VARIES: edition, country.
9. Stair doors: confirm re-entry function on the stair side as well as egress-side release; elevator lobby doors: confirm the separate lobby conditions. Testing. low. D-3. VARIES: code, edition.
10. Maglock polarity: red +, black -; reversed it will not hold. Installation. medium. D-5. VARIES: manufacturer.
11. Release delay check: door releases promptly; if a large maglock holds for up to about 2 s, remove the external diode from that lock. Testing. medium. D-6, D-7.

### Updated items: Electrified lock / strike installation

Applies to: electric strikes, electrified mortise, solenoid locks. Ticked by: installer.

1. Check whether the lock has built-in suppression from its datasheet; record yes/no/unknown. Configuration. medium. D-5, D-6, D-7. VARIES: manufacturer.
2. On DC locks without (or with doubtful) built-in suppression, fit a reverse diode (general purpose power diode, e.g. 1N4000 series; band/cathode to +), at the lock or at the supply side after the relay in retrofits. Installation. medium. D-6, D-7. VARIES: manufacturer.
3. Where an MOV is specified (it has no polarity), splice it as close to the lock as possible. Installation. medium. D-5. VARIES: manufacturer.
4. Do not add external suppression where the maker says it causes delayed unlocking; test release after fitting. Testing. medium. D-7, D-6.
5. Measure lock voltage at the lock while energized: within the maker's range. Testing. medium. VARIES: manufacturer (no threshold found this round).
6. Cycle the lock from the controller 10 times: no relay chatter or controller resets. Testing. low. D-6.

### Updated items: Access control power supply and battery

Applies to: lock and controller power supplies. Ticked by: installer; commissioning technician.

1. Wire AC fail and low battery (and battery presence where provided) form C contacts to supervised controller or intrusion inputs with 22-18 AWG power-limited wiring. Installation. medium. P-1. VARIES: manufacturer.
2. Set AC fail reporting delay per project (one model reports within 1 minute, up to 6 h with a jumper cut). Configuration. medium. P-1. VARIES: manufacturer, project.
3. Remove AC: AC fail alarm reaches the controller within the set delay; restore and check restoral. Testing. medium. P-1.
4. Disconnect the battery or run it down: low battery / battery fail alarm reported. Testing. medium. P-1.
5. Wire the fire alarm interface (dry contact, NC/NO or polarity reversal from FACP as the board allows) and select which outputs drop on fire alarm. Installation. medium. P-2. VARIES: manufacturer, code.
6. Fit the board's EOL resistor on the trigger input where required, or it stays in alarm. Installation. medium. P-2. VARIES: manufacturer.
7. Trigger the fire alarm input: selected lock outputs drop and egress doors unlock; reset restores. Testing. medium. P-2, D-1.
8. Confirm diodes are present on lock outputs (built into some lock control boards) or at the locks. Installation. medium. D-6. VARIES: manufacturer.

## Leads and gaps

- Maxim/ADI AN763 timed out; shield and ground conductor rest on Schneider (medium). TI and Schneider differ on a direct ground wire (R2-10); a B&B or Renesas note could settle installer practice.
- No primary source found for the meter test values beyond TI's 200 mV threshold and termination arithmetic (60 ohm is derived, not quoted). A manufacturer commissioning note with A-B resistance figures is still wanted.
- Wiegand 26-bit H10301 format details (8-bit facility, 16-bit card, two parity bits) were not retrieved from HID this round; item 5 of the Wiegand list stays medium.
- HID 500 ft at 22 AWG came from search snippets of older guides only (W-2, low).
- IEC 60839-11-5 official webstore page was not fetched; the SIA page confirms the 2020 publication.
- LibOSDP page did not confirm what osdp_LSTATR carries; tamper is in RSTATR per that page. The OSDP standard text was not read.
- The Genetec/Axis Secure Channel setting (O-6) and Securitron, Alarm.com and Altronix claims are from search summaries of primary documents that were not opened; open AL600ULXB, ACMCBJ and the Genetec page next round to raise confidence.
- Diode orientation: AN-31 calls it a "reverse diode" but the polarity is in a graphic; "band to +" is the normal meaning of reverse-biased across a DC load and is an inference, marked medium.
- Stairwell re-entry details (IBC 1010.2.x, NFPA 101 7.2.1.5: selected floors, unlock on fire alarm, signage) were not found in a primary or Allegion source this round; the item stays low.
- Contradiction: Securitron says an extra MOV is harmless at 12-24 V; Alarm.com says added suppression can cause delayed or failed unlocking; LifeSafety Power says fit diodes everywhere but remove one if delay appears.
