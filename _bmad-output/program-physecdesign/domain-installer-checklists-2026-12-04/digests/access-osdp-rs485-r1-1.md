# Digest: access control readers and controllers, OSDP, RS-485 field wiring (r1-1)

Area: OSDP readers, Wiegand (legacy) readers, access controllers/panels, RS-485 bus wiring, supervised inputs with end-of-line resistors.
Run date: 2026-12-04. About 20 tool calls. Several primary hosts (analog.com, ti.com PDF, a Schneider-hosted copy of the Mercury LP1502 guide) timed out or refused, so some claims rest on search-result extracts rather than the full page. Those claims are marked "(extract)" and given lower confidence.

## Claims

| id | claim | source title | publisher | URL | pub date | accessed | primary/secondary | confidence |
|---|---|---|---|---|---|---|---|---|
| C1 | Use OSDP Verified peripheral devices (readers). A "supports OSDP" claim does not prove interoperability, while devices on SIA's OSDP Verified list have been tested by a third party. | Implementing OSDP Access Control? Follow This Simple Checklist | Security Industry Association (SIA) | https://www.securityindustry.org/2026/02/10/implementing-osdp-access-control-follow-this-simple-checklist/ | 2026-02-10 | 2026-12-04 | primary | high |
| C2 | Use Secure Channel to encrypt reader-to-controller traffic. Unsecured mode should be used only during initialization, before Secure Channel is set up. | same as C1 | SIA | same as C1 | 2026-02-10 | 2026-12-04 | primary | high |
| C3 | Choose devices that support OSDP file transfer, so configuration and firmware can be updated remotely. | same as C1 | SIA | same as C1 | 2026-02-10 | 2026-12-04 | primary | high |
| C4 | Confirm the controller (ACU) is OSDP Verified and that its specific firmware version is the certified one. Confirm it supports the features needed (multi-drop, remote management) and the number of readers. | same as C1 | SIA | same as C1 | 2026-02-10 | 2026-12-04 | primary | high |
| C5 | On new installations, use cable rated for 2-wire RS-485. Test existing cable with an OSDP cable test tool before reusing it. Mounting, power and cabling can often be reused when upgrading from Wiegand, and converters allow a phased migration. | same as C1 | SIA | same as C1 | 2026-02-10 | 2026-12-04 | primary | high |
| C6 | Size power supplies for each location, allowing for long runs, mixed devices and voltage drop. Managed (networked) supplies allow remote power cycling. | same as C1 | SIA | same as C1 | 2026-02-10 | 2026-12-04 | primary | medium |
| C7 | Bench test before installation: credential reads, LED and buzzer control, keypad input, and successful Secure Channel negotiation. | same as C1 | SIA | same as C1 | 2026-02-10 | 2026-12-04 | primary | high |
| C8 | Give each reader a unique address. Record each device's address, configuration, serial number, firmware versions, cabling, Secure Channel keys and location, and each controller interface's keys, addresses and speeds. | same as C1 | SIA | same as C1 | 2026-02-10 | 2026-12-04 | primary | high |
| C9 | After installation, validate communication stability under load, command responsiveness (LEDs, buzzer, door status) and signal integrity. | same as C1 | SIA | same as C1 | 2026-02-10 | 2026-12-04 | primary | high |
| C10 | Install mode is an insecure, provisioning-time mode in which the reader accepts the published default key SCBK-D and the controller sets a new SCBK with a key-set command. After receiving the new key, the reader leaves install mode, so it cannot be keyed again. (extract) | LibOSDP secure channel documentation | goToMain/libosdp (open-source implementation) | https://rust-digger.code-maven.com/src/libosdp-sys-3.0.8/vendor/doc/libosdp/secure-channel.rst | n.d. | 2026-12-04 | secondary | medium |
| C11 | A reader manufacturer's manual says install mode allows authentication with SCBK-D, and the following osdp_KEYSET installs the SCBK and moves the reader to the configured mode. Install mode ends automatically once the key is set. (extract) | Protocols / Osdp / SecureInstallMode Value | Baltech (reader manufacturer) | https://docs.baltech.de/refman/cfg/protocols/osdp/secureinstallmode.html | n.d. | 2026-12-04 | primary | medium |
| C12 | HID Signo readers on Genetec Synergis IX are set up in the HID Reader Manager mobile app: enable OSDP and V2 compliance, set the address, turn on Install Mode and Secure Mode, set the baud rate, apply, then power cycle. An LED that goes off shows install mode. The entry reader is address 00 and the exit reader 01. After pairing, install mode switches off and secure mode stays on. | Configuring HID Signo readers for OSDP install mode (Synergis IX Deployment Guide) | Genetec | https://techdocs.genetec.com/r/en-US/SynergisTM-IX-Deployment-Guide/Configuring-HID-Signo-readers-for-OSDP-install-mode | n.d. | 2026-12-04 | primary | high |
| C13 | OSDP readers on a Mercury controller (Synergis Cloud Link): select OSDP 2 with "Secured" on, set the address and baud rate, then run "Start pairing" for each reader. Valid addresses are 0 to 3. Auto baud fails when several readers share a port. A reader that rejects the exchanged key stays offline. A reader already securely paired must be reset to factory default before it can be paired to another reader port. | Adding OSDP (Secure Channel) readers to a Mercury controller | Genetec | https://synergis-cloudlink-help.genetec.com/en/EN/SSW/T_SSW_AddingOSDPv2ReadersToMercuryController.html | n.d. | 2026-12-04 | primary | high |
| C14 | Put the reader in Install Mode before enabling Secure Channel, or the reader cannot set up the secure link. (extract) | How to enable Secure Channel with OSDP readers | Genea (cloud access control vendor) | https://help.getgenea.com/en/articles/11456264-how-to-enable-secure-channel-with-osdp-readers | n.d. | 2026-12-04 | primary | medium |
| C15 | Once a key is set in a reader, the system cannot clear or rewrite it, which OSDP does not allow. Clearing it requires the reader manufacturer's reset procedure. (extract) | Deister TSU200 reader with SIC (iProtect installation manual) | TKH Security | https://tkhsecurity.atlassian.net/wiki/x/awDXQAI | n.d. | 2026-12-04 | primary | medium |
| C16 | Keep install mode brief, local and observed. Set every reader port to "Secure Channel required" and alarm when a session is not secure. Replacing a controller should not force every reader back into install mode, so back up the keys. (extract) | OSDP secure channel guide | nhimg.org (training site) | https://nhimg.org/osdp-secure-channel-guide | n.d. | 2026-12-04 | secondary | low |
| C17 | The RS-485 standard counts the bus as "0/ON" when VA > VB, but almost all transceiver makers label the pins the other way round, so transceiver "A" corresponds to the standard's "B". Some vendors add +/- labels, with "+" usually the standard's B. Whatever the naming, keep it consistent across the whole system. (extract) | Polarities for Differential Pair Signals | Advantech (B&B) | https://www.advantech.com/en/resources/white-papers/2fde048f-f42c-439b-b0a9-485cd548f172 | n.d. | 2026-12-04 | primary | medium |
| C18 | A TI engineer on TI's forum confirms the A/B naming difference and says connections do not normally need reversing. Some transceivers (THVD1505, SN65HVD888) tolerate reversed bus polarity. (extract) | ds16f95qml polarity issue / SLLA572 | Texas Instruments (E2E forum, app note) | https://e2e.ti.com/support/interface-group/interface/f/interface-forum/1321330/ds16f95qml-polarity-issue-for-a-b-positive-negative | n.d. | 2026-12-04 | secondary | medium |
| C19 | RS-485 recommends cable with a characteristic impedance of 120 ohm. Terminate the trunk with a 120 ohm resistor at each end, with closely matched values, preferably 1%. Keep stubs as short as possible: a stub's electrical length should be under one tenth of the driver's rise time. Example maximum stubs are 7 ft at 1 Mbps, 19 ft at 250 kbps and 38 ft at 200 kbps for the transceivers listed. | RS-485 Design Guide (SLLA272D), section 6 Bus Termination and Stub Length | Texas Instruments | https://www.ti.com/document-viewer/lit/html/SLLA272D/GUID-D689C67D-ED23-477F-BC1E-F680139458AB | 2008-02, rev. D 2021-05 | 2026-12-04 | primary | high |
| C20 | A unit load is about 12 kohm, and standard drivers must drive 32 unit loads. Fractional-load transceivers (for example 1/4 UL) allow more nodes. (extract) | RS-485 Design Guide (SLLA272), and FAQ FA221785 | Texas Instruments; Schneider Electric | https://www.se.com/ca/en/faqs/FA221785/ | n.d. | 2026-12-04 | primary | medium |
| C21 | Daisy chain is the preferred topology. Without termination, the whole bus behaves as one large stub, which limits bandwidth. (extract) | RS-485 Quick-Start Sheet / Design Guide | Texas Instruments | https://e2e.ti.com/cfs-file/__key/telligent-evolution-components-attachments/00-138-00-00-00-20-73-38/RS_2D00_485-Quick_2D00_Start-Sheet.pdf | n.d. | 2026-12-04 | primary | medium |
| C22 | External fail-safe biasing holds an idle or open bus in a known state. On long buses, biasing at both ends keeps VAB constant. (extract) | AN1986 External Fail-Safe Biasing of RS-485 Networks | Renesas (Intersil) | https://renesas.com/en/document/apn/an1986-external-fail-safe-biasing-rs-485-networks | n.d. | 2026-12-04 | primary | medium |
| C23 | Bias resistor values depend on the receiver's maximum threshold. The main drawback of failsafe biasing is common-mode loading, and modern transceivers may include built-in failsafe. (extract) | SSZTCC0; SLYT514 | Texas Instruments | https://ti.com/lit/pdf/slyt514 | n.d. | 2026-12-04 | primary | medium |
| C24 | Terminate RS-485 at the master node and at the slave node farthest from the master. (extract) | AN-960 RS-485/RS-422 Circuit Implementation Guide | Analog Devices | https://analog.com/en/resources/app-notes/an-960.html | n.d. | 2026-12-04 | primary | medium |
| C25 | The Mercury LP1502 has eight inputs (door contacts, exit buttons, alarm contacts), each configurable as supervised or unsupervised. A supervised input also detects open circuit, short, and on some models ground and foreign voltage. The standard is two 1 kohm 1% resistors placed as close to the sensor as possible, and custom EOL values can be set in the host software. Document PLT-05244 rev. A.3, June 2021. (extract) | Mercury LP1502 Installation Guide | HID Global / Mercury Security | https://manualshive.com/en/manual/hid/mercury-lp1502/2129455?page=14 | 2021-06 | 2026-12-04 | primary (third-party copy) | medium |
| C26 | Two-resistor (series/parallel) EOL wiring detects both short and open. Resistor placement differs between controller families (Continuum versus Mercury hardware), so follow the specific controller's wiring diagram. (extract) | Access Expert supervised inputs EOL resistor configuration | Schneider Electric community | https://community.se.com/t5/Building-Automation-Knowledge/Access-Expert-supervised-inputs-EOL-resistor-configuration/ta-p/375445 | n.d. | 2026-12-04 | secondary | medium |
| C27 | Derived, not from a retrieved source: two 120 ohm terminators in parallel give 60 ohm across A/B with power off. The reading is lower if extra terminators or bias networks are fitted, and about 120 ohm if only one end is terminated. This follows from C19, but I found no installer source stating this check during this run. | (arithmetic from C19) | — | — | — | 2026-12-04 | derived | medium |

## Proposed checklists

### 1. OSDP reader commissioning
- **When it applies:** every OSDP reader (or other peripheral device) on an access controller reader port, new or replaced.
- **Who ticks it:** installer (items 1 to 9), commissioning technician (items 10 to 16), designer at review (items 1 and 2).

| # | Item | Phase | Conf. | Claims | VARIES |
|---|---|---|---|---|---|
| 1 | Check the reader model is on SIA's OSDP Verified list and record its listing. | Installation | high | C1 | — |
| 2 | Check the controller model and its installed firmware version are the OSDP Verified ones, and that the controller supports the planned readers per port and multi-drop. | Configuration | high | C4 | manufacturer |
| 3 | Bench test each reader before mounting: a card read reaches the controller, the controller drives the LED and buzzer, keypad input arrives, and Secure Channel negotiates. | Testing | high | C7 | — |
| 4 | Assign each reader on a port a unique OSDP address from the address plan, within the controller's valid range (for example 0 to 3 on Mercury ports; entry 00 and exit 01 on one Genetec/HID setup). | Configuration | high | C8, C12, C13 | manufacturer |
| 5 | Set the baud rate to match the controller port. Where several readers share a port, set the rate explicitly rather than relying on auto-baud. | Configuration | high | C13 | manufacturer |
| 6 | Put the reader in install mode (manufacturer's method, for example the mobile config app then a power cycle) before enabling Secure Channel. Check the reader's install-mode indication, for example the LED going off on HID Signo. | Configuration | high | C12, C14 | manufacturer |
| 7 | Perform the key exchange (pairing) with the reader on its final, physically controlled cable and the area attended. Keep install mode as short as possible. | Configuration | medium | C2, C10, C16 | manufacturer |
| 8 | After pairing, check the reader is online in the access software with Secure Channel active, and that install mode has switched off. | Testing | high | C12, C13 | manufacturer |
| 9 | If a reader stays offline after pairing, suspect a rejected key. Reset the reader to factory default with the manufacturer's procedure and pair again. | Testing | high | C13, C15 | manufacturer |
| 10 | Set the reader port to require Secure Channel (no fallback to clear text), and confirm the system alarms or reports when a session is not secure. | Configuration | low | C2, C16 | manufacturer, project |
| 11 | When moving or replacing a reader already paired, reset it to factory default (which clears the key) before pairing it on the new port or controller. Never expect the system to overwrite the key. | Configuration | high | C13, C15 | manufacturer |
| 12 | Record each reader's address, serial number, firmware version, configuration, cabling, Secure Channel key reference and location, and each controller port's address, speed and keys, in the project record kept under access control. | Configuration | high | C8 | project |
| 13 | Confirm the reader and controller support OSDP file transfer. Where firmware updates are planned, test one update over OSDP. | Configuration | medium | C3 | manufacturer |
| 14 | Present a valid and an invalid credential at the mounted reader. Expect the door event and the LED/buzzer response to match the configured grant and deny feedback. | Testing | high | C7, C9 | project |
| 15 | With all readers on the bus active, check communications stay stable (no offline or retry events over the observation period) and door status reports correctly. | Testing | high | C9 | project |
| 16 | Open the reader's tamper (remove it from its mount) and check that the controller reports a tamper event. | Testing | low | (none retrieved) | manufacturer |

### 2. Wiegand reader (legacy) installation
- **When it applies:** existing or retained Wiegand readers, or Wiegand-to-OSDP converters during a phased migration.
- **Who ticks it:** installer, commissioning technician.
- **Note:** evidence was thin this run. Items 3 to 7 are unverified beliefs to confirm in round two from the reader and controller manuals.

| # | Item | Phase | Conf. | Claims | VARIES |
|---|---|---|---|---|---|
| 1 | Record the decision and reason for keeping Wiegand rather than OSDP Secure Channel (Wiegand is clear text). Note any planned migration path using converters. | Installation | medium | C2, C5 | project |
| 2 | Where cabling will later carry OSDP, test it with an OSDP cable tester now and record the result. | Testing | medium | C5 | — |
| 3 | Wire D0, D1, ground, reader power and the LED (and beeper, if used) control line to the controller's matching reader-port terminals per the wiring diagram. | Installation | low | (none retrieved) | manufacturer |
| 4 | Check the cable run against the manufacturer's maximum Wiegand length and conductor gauge. | Installation | low | (none retrieved) | manufacturer |
| 5 | Configure the card format (bit length, facility code and parity layout) in the controller to match the credentials on site. | Configuration | low | (none retrieved) | project, manufacturer |
| 6 | Present test cards and check the decoded card number and facility code match the credential record. | Testing | low | (none retrieved) | project |
| 7 | Grant and deny a card. Check the reader LED (and beeper) follow the controller's commands. | Testing | low | (none retrieved) | manufacturer |
| 8 | Check reader power at the reader terminals under load is within the manufacturer's range. | Testing | medium | C6 | manufacturer |

### 3. Access controller / panel commissioning
- **When it applies:** every intelligent controller, panel or interface board.
- **Who ticks it:** installer (physical items), commissioning technician (configuration and testing).
- **Note:** only partly evidenced this run. The Mercury guide could not be fetched, so the low-confidence items need round-two sources.

| # | Item | Phase | Conf. | Claims | VARIES |
|---|---|---|---|---|---|
| 1 | Check the controller firmware version against the version planned for the project, and against the OSDP Verified listing where OSDP is used. Update it if needed. | Configuration | medium | C4 | manufacturer |
| 2 | Set the controller's IP address, mask, gateway and host connection per the project network plan, and confirm the host shows the controller online. | Configuration | low | (none retrieved) | project |
| 3 | Change the factory-default login on the controller's web or config interface, and record the credential under access control. | Configuration | low | (none retrieved) | manufacturer |
| 4 | Download the database or configuration from the host. Check doors, readers, inputs and outputs appear with the planned names and addresses. | Configuration | low | (none retrieved) | manufacturer |
| 5 | Configure each input as supervised or unsupervised to match the field wiring, with the matching EOL values. See checklist 5. | Configuration | medium | C25 | manufacturer |
| 6 | Set the controller's time source and confirm its clock matches the host. | Configuration | low | (none retrieved) | project |
| 7 | Confirm the downstream RS-485 bus is wired and terminated. See checklist 4. | Installation | medium | C19, C24 | manufacturer |
| 8 | Size the panel power supply and standby battery for the connected readers and locks. Confirm managed-power remote reset works where fitted. | Installation | medium | C6 | project, code |
| 9 | Open the enclosure tamper and check that the host reports the event. Remove AC power and check power-fail and on-battery reporting. | Testing | low | (none retrieved) | manufacturer |
| 10 | Record the controller serial number, firmware, IP address, and port addresses and speeds in the project record. | Configuration | high | C8 | project |

### 4. RS-485 bus wiring and termination
- **When it applies:** any RS-485 run, such as OSDP reader buses and controller-to-sub-panel downstream buses.
- **Who ticks it:** installer; designer at review (items 1 to 4).

| # | Item | Phase | Conf. | Claims | VARIES |
|---|---|---|---|---|---|
| 1 | Use twisted-pair cable rated for RS-485, nominally 120 ohm characteristic impedance (or as the manufacturer specifies). | Installation | high | C5, C19 | manufacturer |
| 2 | Wire the bus as a daisy chain from device to device. No star or tee branches. | Installation | medium | C21 | — |
| 3 | Keep each drop (stub) from the trunk to a device as short as possible, within the length the transceiver's rise time allows (TI examples: 7 to 38 ft depending on rate). | Installation | high | C19 | manufacturer |
| 4 | Count devices per bus in unit loads. Stay within 32 UL unless the devices are specified as fractional loads. | Installation | medium | C20 | manufacturer |
| 5 | Fit a 120 ohm termination (or enable the device's termination jumper) at the two physical ends of the trunk only. Disable termination at every middle device. | Installation | high | C19, C24 | manufacturer |
| 6 | With all devices connected and power off, measure resistance across A/B at any point. Expect about 60 ohm with both ends terminated; about 120 ohm means one end is missing; well below 60 ohm means extra terminators. | Testing | medium | C27 | manufacturer (bias networks shift reading) |
| 7 | Apply fail-safe biasing at one point only, or as the controller manufacturer specifies (often built into the controller port or transceiver). Do not add bias resistors at every device. | Installation | medium | C22, C23 | manufacturer |
| 8 | Keep the A/B (or +/-) naming consistent at every device. If the bus is dead, check for swapped polarity, since vendors label the pair differently. | Installation | medium | C17, C18 | manufacturer |
| 9 | Run the common/reference conductor between devices where the manufacturer requires it. | Installation | low | (none retrieved) | manufacturer |
| 10 | Terminate the cable shield or drain at one end only, normally the controller, unless the manufacturer specifies otherwise. | Installation | low | (none retrieved) | manufacturer |
| 11 | Check the total trunk length against the limit for the chosen baud rate and the manufacturer's maximum. | Installation | low | (none retrieved) | manufacturer |
| 12 | Before reusing existing cable, test it with an RS-485/OSDP cable tester and record the result. | Testing | high | C5 | — |
| 13 | With the whole bus running, check there are no communication drops or retries over the observation period. | Testing | high | C9 | project |

### 5. Supervised inputs (EOL)
- **When it applies:** door position switches, request-to-exit devices, and other monitored contacts on access controller inputs.
- **Who ticks it:** installer (wiring), commissioning technician (state tests).

| # | Item | Phase | Conf. | Claims | VARIES |
|---|---|---|---|---|---|
| 1 | Confirm from the design which inputs are to be supervised, and the EOL scheme and values the controller expects (for example two 1 kohm 1% resistors on Mercury). | Configuration | medium | C25 | manufacturer, project |
| 2 | Fit the EOL resistors at the device end (inside or next to the contact), not at the controller. | Installation | medium | C25 | manufacturer |
| 3 | Wire the resistors in the series/parallel positions shown on that controller's own diagram. Placement differs between controller families. | Installation | medium | C26 | manufacturer |
| 4 | In the controller or host, set each input to supervised with the matching EOL values (custom values where non-standard resistors are used). | Configuration | medium | C25 | manufacturer |
| 5 | With the door closed (or REX idle), check the host shows the input as normal or secure. | Testing | medium | C25 | — |
| 6 | Open the door (or activate REX) and check the host shows active or alarm, not trouble. | Testing | medium | C25 | — |
| 7 | Cut or disconnect the input loop and check the host reports an open-circuit trouble, distinct from an alarm. | Testing | medium | C25, C26 | — |
| 8 | Short the loop at the device and check the host reports a short-circuit trouble. | Testing | medium | C25, C26 | — |
| 9 | Where the controller supports it, check ground-fault and foreign-voltage reporting per the manufacturer. | Testing | low | C25 | manufacturer |
| 10 | Record each input's EOL values and the result of the state tests in the commissioning record. | Testing | medium | C25 | project |

## Leads and gaps

- **Not verified this run (stated only as unverified beliefs in the checklists):** RS-485 maximum length (about 1200 m / 4000 ft at low data rates); shield grounding at one end; the common/reference conductor requirement; Wiegand cable length (commonly said to be 500 ft), bit formats, and the LED/beeper line; controller defaults (default login, IP), time sync, battery and tamper reporting; reader tamper reporting over OSDP. Round-two sources: TI SLLA272 sections 3, 7, 8, 9 and 11, which cover topology, failsafe, unit loads, length and grounding (ti.com PDFs timed out); Maxim/ADI "Guidelines for Proper Wiring of an RS-485 Network" (analog.com timed out); the Mercury LP1502 / LP4502 installation guide PLT-05244 (Schneider copy returned 403, iportal.se.com); and HID's Signo OSDP how-to.
- **OSDP specifics not retrieved:** the SIA OSDP spec and IEC 60839-11-5 official pages; SIA OSDP Verified program pages; LED/buzzer command (osdp_LED / osdp_BUZ) behavior; firmware transfer (osdp_FILETRANSFER) procedure; the Genetec OSDP vulnerabilities blog (page body did not render). Axis A1001/A1601, Software House, Gallagher and LenelS2 OSDP configuration pages were not read.
- **Key handling disagreement:** SIA (C2) says unsecured mode only during initialization. One secondary source (C16) recommends backing up keys so a controller replacement does not force readers back into install mode. Whether a given controller exports or keeps keys for replacement is manufacturer-specific and unverified.
- **Exact 60 ohm check (C27)** is derived arithmetic, not from an installer source. Built-in bias networks in controllers can lower the reading, so any pass band should come from the manufacturer.
- **Secure Channel required and alarm on insecure session (C16)** is a good hardening item, but no manufacturer page was retrieved confirming the setting exists on specific panels.
- **Search-result extracts:** claims marked "(extract)" were read only in search-result summaries. Fetch the full pages before raising their confidence.
