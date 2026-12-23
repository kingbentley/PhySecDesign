# Digest: cross-cutting and other systems (round 1, assistant 1)

Area: intercoms and video door stations; power, grounding and surge protection; enclosures and environmental rating; labelling and as-built records; device cybersecurity hardening; handover; periodic maintenance and re-test.

Run note: 16 tool calls (13 searches, 3 fetches; one fetch of the NSI NCP 104.3 PDF came back unreadable). Most evidence below comes from search-result snippets of the named documents, not full reads. Only the Axis OS hardening guide and the Axis power-surges white paper were read in full. Confidence ratings reflect this.

## Claims

| id | claim | source title | publisher | URL | pub date | accessed | primary/secondary | confidence |
|---|---|---|---|---|---|---|---|---|
| C1 | 2N IP intercoms take an IP from DHCP; without DHCP a static IP can be set using the intercom's buttons, and the configuration manual gives a fallback default address (192.168.1.100) for first login, to be changed as needed. | 2N IP Configuration Manual EN 2.35 / 2.49 | 2N | https://wiki.2n.com/download/attachments/104869246/2N_IP_Configuration_Manual_EN_2.49.pdf | n.d. | 2026-12-04 | primary | medium |
| C2 | 2N SIP setup needs proxy and registrar addresses and ports (proxy port typically 5060) and registration enabled; with no SIP proxy, calls go peer-to-peer using IP addresses. | 2N IP Configuration Manual EN 2.35 | 2N | https://wiki.2n.com/download/attachments/65376743/2N_IP_Configuration_Manual_EN_2.35.pdf | n.d. | 2026-12-04 | primary | medium |
| C3 | 2N door release by DTMF is configured on a switch (Switch 1): enable the switch, set one or more DTMF activation codes; any SIP endpoint (e.g. an IP phone on the answering extension) can then receive the call and release the door. | Configure Call and Door Release for PBX Extensions on the Intercom | Yeastar (integration guide for 2N) | https://help.yeastar.com/en/p-series-appliance-edition/integrations/2n-intercom/configure-call-and-door-release-for-pbx-extensions-on-the-intercom.html | n.d. | 2026-12-04 | secondary (third-party vendor doc) | medium |
| C4 | Integrator guidance: read the specific model's installation manual before configuring; a factory reset erases all configuration. | 2N IP Intercoms - Basic Configuration Guide | ProVu (distributor blog) | https://blog.provu.co.uk/?p=9939 | n.d. | 2026-12-04 | secondary | medium |
| C5 | Aiphone wall boxes WB-HA/WB-CA: mount at 48 in AFF to put the camera at 60 in, or 44 in AFF to put the call button at 48 in. | WB-HA / WB-HE Instructions | Aiphone | https://www.aiphone.com/wp-content/uploads/WB-HA-WB-HE-Instr.pdf | n.d. | 2026-12-04 | primary | medium |
| C6 | Aiphone IX-DVM door station: recommended mounting height 1,500 mm (to centre of box per IX-EA manual), maximum 1,850 mm. | IX-DVM Installation Manual; IX-EA Installation Manual | Aiphone | https://www.aiphone.com/wp-content/uploads/IX-DVM-Installation-Manual.pdf | n.d. | 2026-12-04 | primary | medium |
| C7 | Aiphone describes call, communication and door-release LED indicators so deaf or hard-of-hearing visitors can see system status; WB-HA beacon stays lit and strobes during a call. Third-party reseller Q&A conflicts with Aiphone's heights and should be disregarded. | Aiphone product page / WB-HA data sheet | Aiphone | https://www.aiphone.com/wp-content/uploads/WB-HA-Data-Sheet.pdf | n.d. | 2026-12-04 | primary | medium |
| C8 | Axis devices will not operate until the administrator password is set; password complexity is mandatory from AXIS OS 13; use a unique password per device and a separate limited user account for daily use. | AXIS OS Hardening Guide | Axis Communications | https://help.axis.com/axis-os-hardening-guide | n.d. (living doc, release notes to 2026) | 2026-12-04 | primary | high |
| C9 | Axis: start commissioning from factory default; upgrade to the latest AXIS OS (LTS or active track); set static IP, NTP/NTS with multiple time servers. | AXIS OS Hardening Guide | Axis | https://help.axis.com/axis-os-hardening-guide | n.d. | 2026-12-04 | primary | high |
| C10 | Axis: run HTTPS only, replace self-signed certificate with CA-signed certificates, disable TLS 1.0/1.1, use SRTP/RTSPS where the VMS supports it; 802.1X EAP-TLS with CA-signed client certs. | AXIS OS Hardening Guide | Axis | https://help.axis.com/axis-os-hardening-guide | n.d. | 2026-12-04 | primary | high |
| C11 | Axis: disable unused services (SSH, discovery protocols such as Bonjour/UPnP/WS-Discovery after VMS adoption, unused audio, SD slot, unused ports), turn off anonymous viewing/PTZ, keep devices off the internet on a segregated network; disabling LLDP/CDP can affect PoE negotiation. | AXIS OS Hardening Guide | Axis | https://help.axis.com/axis-os-hardening-guide | n.d. | 2026-12-04 | primary | high |
| C12 | Axis: enable access log and send (encrypted) logs to a remote syslog server; use SNMPv3 rather than v1/v2c; confirm brute-force delay protection (on by default from 11.5). | AXIS OS Hardening Guide | Axis | https://help.axis.com/axis-os-hardening-guide | n.d. | 2026-12-04 | primary | high |
| C13 | Axis: decommission by factory reset and let the device finish rebooting (erase happens during boot); SD card and NAS recordings must be deleted separately. Review SBOMs, subscribe to the security notification service, scan for vulnerabilities after updating. Hardening is tiered (default, basic = minimum, extended, legacy). | AXIS OS Hardening Guide | Axis | https://help.axis.com/axis-os-hardening-guide | n.d. | 2026-12-04 | primary | high |
| C14 | Use shielded cable (STP) for surge protection; the shield only diverts surge energy if it has an unbroken path to ground through the PoE switch/midspan, so every cable, patch panel and coupler in the path must be shielded; ground the PSE (midspan to a grounded socket; ground desktop switches separately). | Power surges (white paper) | Axis | https://whitepapers.axis.com/cs-cz/power-surges | n.d. | 2026-12-04 | primary | high |
| C15 | Outdoor camera: place a surge protector where the Ethernet cable enters the building; for a camera far from the building, add a second protector next to the camera. | Power surges (white paper) | Axis | https://whitepapers.axis.com/cs-cz/power-surges | n.d. | 2026-12-04 | primary | high |
| C16 | DITEK DTK-iBNCHD coax protectors: install one at the camera and one at the head end; designed for externally mounted cameras without a dedicated ground, diverting surge via the coax shield; intended where AC power is already protected. | DTK-iBNCHD Installation / Product Manual | DITEK (via distributor-hosted copy) | https://cdn.adiglobaldistribution.us/adina/Upload_DK-IBNCHD_ProductManual.pdf | n.d. | 2026-12-04 | primary | medium |
| C17 | TIA-607 (revisions B to D cited in practice) defines a TMGB bonded to building service ground, room TGBs, a bonding backbone (TBB) and BCT; specs require racks, cabinets and trays bonded to a single-point ground with low-impedance bonds; typical spec TBB minimum No. 6 AWG (verify per edition). Some owner specs put security/ESS grounding in a separate section (28 05 26). | Division 27 05 26 Grounding and Bonding specs; TIA-607-B summary | University of Houston; NYU Langone; Wikipedia | https://www.uh.edu/facilities-planning-construction/vendor-resources/owners-design-criteria/master-specs/pdf/27-0526-grounding-and-bonding-for-communications-systems-08.2023.pdf | 2023 | 2026-12-04 | secondary (owner specs summarising the standard) | medium |
| C18 | IP codes are defined by IEC 60529; IP66 = dust-tight and protected against powerful water jets; IK codes are defined by IEC/EN 62262 (formerly EN 50102); IK10 = withstands 20 J impact. | IK & IP Ingress Protection Rating | JVSG (vendor blog) | https://www.jvsg.com/ip-rating-ik-rating/ | n.d. | 2026-12-04 | secondary | medium |
| C19 | A missing, damaged or displaced seal means an enclosure should not be treated as meeting its stated ingress class; temperature swings cause condensation on lens/internal surfaces; heaters keep viewing glass from fogging or freezing. | Alvium camera housings; Security Today "Outside the Walls" | Acal BFi; Security Today | https://www.acalbfi.com/technologies/imaging/camera-housings/visible-camera-housings/alvium-camera-housings/ | 2021 (ST) / n.d. | 2026-12-04 | secondary | medium |
| C20 | UK consumer connectable product security regime (PSTI Act 2022 and Regulations, in force 29 April 2024): bans universal default and easily guessable passwords; passwords must be unique per product or user-set; manufacturers must publish a vulnerability reporting route and a minimum security update period. Applies to consumer products. | Regulations: consumer connectable product security | UK Government (DSIT) | https://www.gov.uk/guidance/regulations-consumer-connectable-product-security | 2024 | 2026-12-04 | primary | high |
| C21 | NDAA FY2019 section 889, implemented in FAR subpart 4.21 (52.204-24/-25/-26, effective 13 Aug 2019 for part A), prohibits federal procurement of covered telecom/video equipment from Huawei, ZTE, Hytera, Hikvision, Dahua and affiliates; video equipment is covered for public safety, government facility security, critical infrastructure surveillance and national security uses; also reaches contractors' use and federal grant/loan funds. | Issue: Section 889 Compliance; SIA analysis | Security Industry Association | https://www.securityindustry.org/advocacy/policy-priorities/section-889-compliance/ | 2020-2023 | 2026-12-04 | primary (industry body) | high |
| C22 | NIST IR 8259A (May 2020) defines a core baseline of device cybersecurity capabilities for IoT devices (device identification, configuration, data protection, logical access, software update, cybersecurity state awareness, per NIST summary; element counts not verified). | IoT Device Cybersecurity Capability Core Baseline | NIST | https://csrc.nist.gov/pubs/ir/8259/a/final | 2020 | 2026-12-04 | primary | medium (capability names from memory, not confirmed this run) |
| C23 | Bosch control panel manual and DSC support advise replacing standby batteries every 3 to 5 years; Honeywell MPA2 access control manual says 2 to 2.5 years or more often with heavy backup use; heat and deep discharges shorten life. | Bosch B9512G manual (p.15); Honeywell MPA2 manual (p.13); DSC battery replacement | Bosch; Honeywell; Alert360 (dealer) | https://www.manualslib.com/manual/1777753/Bosch-B9512g.html?page=15 | n.d. | 2026-12-04 | primary (manufacturer manuals via mirror) | medium |
| C24 | UK intruder alarm maintenance: a provider's service terms (based on PD 6662) list two site visits per year, or one site visit plus one remote check, for Grade 2 and Grade 3 systems; NSI technical bulletin gives minimum preventative maintenance frequencies in a table (not seen); BS 9263:2016 is the commissioning, maintenance and remote support code of practice; the application guide is (DD) CLC/TS 50131-7. | Intruder alarm service terms; BSI product pages for BS 9263 and CLC/TS 50131-7 | TIS (provider); BSI | https://knowledge.bsigroup.com/products/intruder-and-hold-up-alarm-systems-commissioning-maintenance-and-remote-support-code-of-practice-1 | 2016 | 2026-12-04 | secondary (frequency) / primary (standard identity) | medium |
| C25 | BS EN 62676-4 covers selection, planning, installation, commissioning, maintenance, testing and final documentation of video surveillance systems, built around an operational requirement (OR); NSI NCP 104 sequences survey, risk assessment, user requirement, design, install, test, commission, handover; NSI marking tables have a "Handover & system documentation" section citing BS 8418 cl. 8.3 and BS EN 62676-4. A 2025 IEC edition exists. | BSI product page; NSI NCP 104 issue 3 handout | BSI; NSI | https://knowledge.bsigroup.com/products/video-surveillance-systems-for-use-in-security-applications-application-guidelines | 2015 / 2019 | 2026-12-04 | primary (identity/scope) | medium |

## Proposed checklists

### 1. IP intercom / door station commissioning
When: each IP intercom, video door station or answering unit. Who: installer (installation items), commissioning technician (configuration and testing).

1. Mount the door station at the height given in the manufacturer's manual and the project's accessibility requirement; record height to call button and camera centre (e.g. Aiphone IX-DVM recommends 1,500 mm, max 1,850 mm; Aiphone WB wall box at 44 in AFF puts the call button at 48 in). Phase: Installation. Confidence: medium. Claims: C5, C6. VARIES: manufacturer, country accessibility code (ADA in the US).
2. Fit any hood/vandal wall box and confirm the visual call/communication/door-release indicators are visible from the approach. Phase: Installation. Confidence: medium. Claims: C7. VARIES: manufacturer, accessibility code.
3. Read the model's installation manual before configuring; record the model and firmware version. Phase: Configuration. Confidence: medium. Claims: C4.
4. Confirm the station gets the planned IP (DHCP reservation or static set per manual) and change it from any factory fallback address. Phase: Configuration. Confidence: medium. Claims: C1.
5. Set a unique administrator password and remove/change any default credentials before connecting to the production network. Phase: Configuration. Confidence: medium. Claims: C8, C20 (general principle; intercom-specific default handling per manufacturer). VARIES: manufacturer.
6. Enter SIP proxy/registrar and account details and confirm the device shows "registered" on the station and on the PBX/SIP server (or document peer-to-peer mode if no proxy). Phase: Configuration. Confidence: medium. Claims: C2.
7. Press the call button and confirm the call rings at every answering unit, phone or app in the call group, in the planned order/timeouts. Phase: Testing. Confidence: medium. Claims: C3. VARIES: project.
8. During a call, confirm two-way audio is intelligible at normal speaking distance with no echo or feedback, and adjust speaker/microphone levels per manufacturer. Phase: Testing. Confidence: low (no source retrieved this run). VARIES: manufacturer, site noise.
9. Confirm video from the door station appears on each video-capable answering unit/app. Phase: Testing. Confidence: low (supported only indirectly by C3's "video SIP call").
10. Configure door release (relay/switch with DTMF code or button) and confirm from each answering unit that the door releases and relocks; where release goes through access control, confirm the event appears in the access control log. Phase: Testing. Confidence: medium. Claims: C3. VARIES: project (direct relay vs access control).
11. Confirm the door-release indicator shows on the station when the door is released. Phase: Testing. Confidence: medium. Claims: C7.
12. Open the station housing or remove it from the wall and confirm the tamper alarm/event is reported where specified. Phase: Testing. Confidence: low (not evidenced this run). VARIES: manufacturer, project.
13. Back up the device configuration and store it with the as-built records; note that a factory reset erases it. Phase: Configuration. Confidence: medium. Claims: C4.

### 2. Grounding and surge protection
When: any system with outdoor cable runs, inter-building runs, or a new equipment rack/head end. Who: installer; designer at review for item 1.

1. Confirm the design shows a single bonding point for the low-voltage system (e.g. a telecom grounding busbar bonded to the building service ground) and which spec section governs security grounding. Phase: Installation (design review). Confidence: medium. Claims: C17. VARIES: country, code (NEC/TIA-607 in US), owner spec.
2. Bond racks, cabinets and cable trays to that grounding busbar with low-impedance bonds; record conductor size against the spec (commonly No. 6 AWG minimum backbone in US specs). Phase: Installation. Confidence: medium. Claims: C17. VARIES: code edition, owner spec.
3. Confirm each PoE switch or midspan feeding outdoor devices is grounded (midspan on a grounded socket; desktop switch without ground pin bonded separately). Phase: Installation. Confidence: high. Claims: C14.
4. For outdoor PoE runs, confirm shielded cable is used and every coupler, patch panel and patch cord in the path is shielded, so the shield is continuous to the grounded PSE. Phase: Installation. Confidence: high. Claims: C14.
5. Install a surge protector where each outdoor cable enters the building, bonded to ground. Phase: Installation. Confidence: high. Claims: C15.
6. Where the outdoor device is far from the building, install a second surge protector next to the device. Phase: Installation. Confidence: high. Claims: C15, C16.
7. For coax camera runs, fit coax surge protectors at both the camera and the head end per manufacturer. Phase: Installation. Confidence: medium. Claims: C16. VARIES: manufacturer.
8. Confirm AC supplies to head-end equipment are surge protected where the low-voltage protector's instructions assume it. Phase: Installation. Confidence: medium. Claims: C16.
9. Route low-voltage cables apart from power cables where possible. Phase: Installation. Confidence: high. Claims: C14.
10. Measure supply voltage at the farthest device terminals with the device under full load (heaters, IR, lock energised) and confirm it is within the device's rated input range. Phase: Testing. Confidence: low (no source retrieved this run; value per manufacturer). VARIES: manufacturer.
11. Disconnect mains to the UPS/backup supply and confirm the system runs for the project's required standby time; record the time. Phase: Testing. Confidence: low (no source retrieved this run). VARIES: project, code.

### 3. Outdoor enclosure and environmental
When: any device or enclosure mounted outdoors or in a wet, dusty, hot or vandal-prone location. Who: installer; designer at review for items 1-2.

1. Confirm the device/enclosure IP rating meets the location requirement (IP66 = dust-tight and powerful water jets is the usual outdoor camera baseline). Phase: Installation (review). Confidence: medium. Claims: C18. VARIES: project, country (NEMA types in US).
2. Confirm the IK rating meets the vandal requirement for reachable locations (IK10 = 20 J impact). Phase: Installation (review). Confidence: medium. Claims: C18. VARIES: project.
3. Inspect every gasket and seal after closing the enclosure: none missing, pinched or displaced (otherwise the rated IP class does not apply). Phase: Installation. Confidence: medium. Claims: C19.
4. Seal every cable entry with a correctly sized gland or grommet; plug unused entries. Phase: Installation. Confidence: low (gland guidance not retrieved this run). VARIES: manufacturer.
5. Where the manufacturer specifies, fit the breather/drain or desiccant and confirm the heater (if any) works so the window does not fog or freeze. Phase: Installation / Testing. Confidence: low. Claims: C19. VARIES: manufacturer, climate.
6. Lock the enclosure and record key/lock details; confirm enclosure tamper switch reports when opened, where fitted. Phase: Testing. Confidence: low (not evidenced this run). VARIES: project.
7. Apply surge protection per checklist 2 for every outdoor cable. Phase: Installation. Confidence: high. Claims: C15.

### 4. Labelling and as-built records
When: every project at completion; task not tied to a device. Who: installer, commissioning technician.

Evidence for this checklist is thin this run (see gaps); items are hypotheses grounded only where cited.
1. Record each device's model, serial number, IP/MAC address and firmware version in the asset list. Phase: Configuration. Confidence: medium. Claims: C13 (inventory/SBOM practice), C22.
2. Back up every configurable device's configuration (export file) and store it in the documentation pack. Phase: Configuration. Confidence: medium. Claims: C4, C13 (export-import config).
3. Label each device with an identifier that matches the drawings. Phase: Installation. Confidence: low (no source this run). VARIES: project.
4. Label each cable at both ends with the same identifier as the cable schedule. Phase: Installation. Confidence: low. VARIES: project, TIA-606 (not retrieved).
5. Produce panel/terminal schedules for each controller and power supply. Phase: Installation. Confidence: low.
6. Mark up drawings to as-built (as-fitted) state and hand them over. Phase: Testing / handover. Confidence: medium. Claims: C25.
7. Record the IP address schedule and VLANs. Phase: Configuration. Confidence: medium. Claims: C9, C11.
8. Register warranties with manufacturers and record warranty end dates. Phase: Testing / handover. Confidence: low.

### 5. Device cybersecurity baseline (all IP devices)
When: every IP device (cameras, intercoms, controllers, encoders, switches). Who: commissioning technician.

1. Start from factory default before configuring. Phase: Configuration. Confidence: high. Claims: C9.
2. Set a unique, complex administrator password per device; no shared or default passwords. Phase: Configuration. Confidence: high. Claims: C8, C20.
3. Create a separate limited account for daily use / VMS connection; keep the admin account for administration. Phase: Configuration. Confidence: high. Claims: C8.
4. Update to the manufacturer's current supported firmware and record the version. Phase: Configuration. Confidence: high. Claims: C9, C13.
5. Set NTP (preferably multiple time servers) and confirm device time is correct. Phase: Configuration. Confidence: high. Claims: C9.
6. Enforce HTTPS only and disable legacy TLS. Phase: Configuration. Confidence: high. Claims: C10. VARIES: manufacturer.
7. Replace self-signed certificates with project CA-signed certificates and record expiry dates. Phase: Configuration. Confidence: high. Claims: C10. VARIES: project.
8. Enable 802.1X where the network supports it. Phase: Configuration. Confidence: high. Claims: C10. VARIES: project.
9. Disable unused services and ports (SSH, discovery protocols after adoption, unused audio, SD slot, unused interfaces, anonymous viewing); check PoE still negotiates after disabling LLDP/CDP. Phase: Configuration. Confidence: high. Claims: C11.
10. Confirm devices are on the segregated security VLAN and not reachable from the internet. Phase: Testing. Confidence: high. Claims: C11.
11. Send device logs to the project syslog server and confirm events arrive; use SNMPv3 if monitoring. Phase: Testing. Confidence: high. Claims: C12.
12. Confirm brute-force/login lockout protection is enabled. Phase: Configuration. Confidence: high. Claims: C12.
13. Record each device in the asset inventory with firmware version and the manufacturer's security update period/notification channel. Phase: Configuration. Confidence: medium. Claims: C13, C20, C22.
14. Where the buyer is US federal or federally funded, confirm no covered equipment (Huawei, ZTE, Hytera, Hikvision, Dahua or their OEM relabels) is installed. Phase: Installation (review). Confidence: high. Claims: C21. VARIES: country, buyer type.
15. Run a vulnerability scan after updating and record results. Phase: Testing. Confidence: medium. Claims: C13. VARIES: project.

### 6. System handover
When: once per project or phase at practical completion; task not tied to a device. Who: commissioning technician; owner's representative signs.

Evidence: the standards (BS EN 62676-4, BS 8418, BS 9263, NSI NCP 104) name handover and documentation as stages, but clause content was not retrieved this run. Items below are largely unverified hypotheses.
1. Confirm all commissioning test records are complete and included in the pack. Phase: Testing. Confidence: medium. Claims: C24, C25.
2. Hand over as-built drawings, device/IP schedules, configuration backups and manuals. Phase: Testing. Confidence: medium. Claims: C25.
3. Transfer administrator credentials to the owner in a secure way and record who holds them. Phase: Testing. Confidence: low. VARIES: project.
4. Remove or disable installer accounts, or document any the owner agrees to keep. Phase: Testing. Confidence: low.
5. Train named owner operators on daily operation and record attendees and topics. Phase: Testing. Confidence: low. VARIES: project.
6. Hand over warranty details and the maintenance plan/intervals. Phase: Testing. Confidence: low.
7. Obtain the owner's signed acceptance (and issue any scheme certificate, e.g. UK NSI/SSAIB). Phase: Testing. Confidence: low. VARIES: country, certification scheme.

### 7. Periodic maintenance visit
When: scheduled visits after handover. Who: service technician.

1. Confirm visit frequency against the maintenance contract and applicable code (UK intruder systems commonly two visits a year, or one visit plus one remote check, per PD 6662 practice). Phase: Testing. Confidence: medium. Claims: C24. VARIES: country, grade, standard, contract.
2. Check standby battery age and condition; replace on the manufacturer's interval (often 3 to 5 years; some products 2 to 2.5 years), sooner in hot sites. Phase: Testing. Confidence: medium. Claims: C23. VARIES: manufacturer.
3. Run a mains-fail test and confirm the system runs on standby for the required time. Phase: Testing. Confidence: low. VARIES: code, project.
4. Review firmware against manufacturer security notices and update per the agreed plan; record new versions. Phase: Configuration. Confidence: medium. Claims: C9, C13.
5. Check certificate expiry dates and renew those due. Phase: Configuration. Confidence: medium. Claims: C10.
6. Clean camera windows/domes and confirm housings are sealed with no condensation. Phase: Testing. Confidence: low. Claims: C19.
7. Re-check outdoor enclosures, glands and surge protectors for damage. Phase: Testing. Confidence: low. Claims: C15, C19.
8. Review access control and admin user lists with the owner and remove leavers. Phase: Configuration. Confidence: low.
9. Re-test fire alarm release of locked doors. Phase: Testing. Confidence: low (not evidenced this run). VARIES: code, jurisdiction.
10. Test intercom calls and door release end to end. Phase: Testing. Confidence: low. Claims: C3.

## Leads and gaps

- **Handover content not retrieved.** BS EN 62676-4, BS 8418 cl. 8.3, BS 9263 and NSI NCP 104.3 all cover handover/documentation, but no clause content was read. The NCP 104.3 PDF (https://www.nsi.org.uk/wp-content/uploads/2018/11/NCP-104.3-Code-of-Practice-Design-Installation-and-Maintenance-CCTV-Nov-2017.pdf) is public and should be read with a PDF-capable fetch; it is likely the best free primary source for handover and maintenance in UK CCTV practice. NFPA 731 and EN 50131-7 handover requirements not checked.
- **Maintenance frequency:** NSI technical bulletin "Table 6" (minimum preventative maintenance frequency) and the NSI PD 6662 NCP 120 marking table (https://documents.nsi.org.uk/wp-content/uploads/2024/09/Marking-Table-for-PD-6662-NCP-120-Preventative-Maintenance.pdf) not read. The brief's "BS EN 50131-7" is published in the UK as DD CLC/TS 50131-7 (a technical specification), not an EN.
- **Intercom audio, echo, tamper, video-to-answering-station tests:** no source retrieved; the 2N configuration manual PDFs (C1/C2 URLs) and Zenitel/Axis intercom guides should cover audio level and tamper settings.
- **Voltage drop under load and UPS runtime:** no Altronix/LifeSafety Power app note retrieved; items 2.10, 2.11, 7.3 are unverified.
- **Labelling:** TIA-606 (cable labelling) not searched; labelling items are hypotheses.
- **CISA / NCSC / SIA cybersecurity guidance and NIST IR 8259A capability list** not read in full; C22's capability names are from prior knowledge and need confirming.
- **NEMA types, cable glands, breathers:** no primary source; whether a breather affects IP rating is unresolved.
- **Equipotential bonding and NEC articles** (e.g. 250, 800/820 for entrance protection) not retrieved; the Axis surge paper does not mention equipotential bonding.
- **Contradiction:** battery replacement interval differs by manufacturer (3-5 years Bosch/DSC vs 2-2.5 years Honeywell MPA2), so the item must say "per manufacturer".
- **ADA:** Aiphone heights come from its own manuals; actual ADA reach ranges were not checked against the US Access Board text; a reseller page gave conflicting figures.
