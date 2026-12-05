# Digest: cabling and security network gaps, round 2, part 1

Scope: follow-up on copper installation, bonding and grounding, cable fire ratings and firestopping, fibre inspection and loss testing, security network configuration, bandwidth and uplink checks, and TIA-606 labelling. Research run 2026-12-04, 19 tool calls, web evidence only.

Read this first: most standards (TIA-568, -569, -606, -607, NEC, IEC 61300-3-35) are paywalled. Every figure below comes from a public manufacturer page, an owner's specification or trade press that summarises the standard, never from the standard text. Several figures the brief proposed could not be confirmed this run: the 0.5 in / 13 mm untwist, TIA-569 separation distances, UPS runtime, LLDP for PoE, and DHCP reservations. They are listed under Leads and gaps and are not used as pass thresholds.

## Claims

| id | claim | source title | publisher | URL | pub date | accessed | primary/secondary | confidence |
|---|---|---|---|---|---|---|---|---|
| C1 | Minimum bend radius for UTP horizontal cable is 4 times the cable diameter. | Copper cable installation guidelines | Black Box | https://blackbox.com/en-au/insights/black-box-explains/copper-cable/copper-cable-installation-guidelines | n.d. | 2026-12-04 | secondary (vendor explainer) | medium |
| C2 | 4x OD is the static bend radius for U/UTP where the manufacturer gives no figure. Store slack in a figure-8 while keeping the minimum bend radius. | Obey the Bend: Bending Radius of Cable | trueCABLE (author listed as Fluke CCTT certified) | https://truecable.com/blogs/cable-academy/minimum-bend-radius | n.d. | 2026-12-04 | secondary | medium |
| C3 | Pulling tension should not exceed 110 N (25 lbf) for 4-pair cables. | Unshielded Twisted Pair Cabling Installation Practices | ETC support | https://support.etcconnect.com/ETC/FAQ/Unshielded_Twisted_Pair_Cabling_Installation_Practices | n.d. | 2026-12-04 | secondary (manufacturer of other equipment, citing TIA) | medium |
| C4 | Under pulling tension, a larger bend radius (8x cable diameter) is cited, attributed to ISO 11801 draft text. | pulling tension bend radius (study guide); FOA bend radius | open-exam-prep / The Fiber Optic Association | https://open-exam-prep.com/study-guides/bicsi-inst1-copper/ch05-cable-pulling/pulling-tension-bend-radius | 2026 (study guide) | 2026-12-04 | secondary | low |
| C5 | For RJ-45 terminations, untwist no more than 1 in (2.54 cm) of the cable. | Installing Cable | Extreme Networks documentation | https://documentation.extremenetworks.com/summit-old/GUID-528A58EA-7393-4DDB-9E54-68E8EF8B5E32.shtml | n.d. | 2026-12-04 | primary (network equipment manufacturer, generic advice) | medium |
| C6 | An owner's installation spec: Cat 6A horizontal bend radius 4x diameter; tensile load at most 25 lb; ties must not strain or compress the jacket; hook-and-loop ties no more than 4 ft apart where hooks are not possible; support every 4 ft and at least 1 ft above drop ceilings; 3 ft recoverable slack loop at vertical-to-horizontal transitions; 4 in service slack in each outlet box; remove installation tape, no duct tape; bundles of up to 24 preferred; leave pull string. | Installation Guidelines for Telecommunications Cable | Montana State University UIT | https://montana.edu/uit/wiringguidelines/install-guide-tele-cable.html | n.d. | 2026-12-04 | secondary (owner specification) | high (for what the owner requires) |
| C7 | A Cat 6 permanent link is about 90 m of solid horizontal cable; patch cords make up the rest of the 100 m channel. Current spec family is ANSI/TIA-568-2.D. | Category 6 cable; Belden Cat 6 techdata | Wikipedia; Belden | https://www.wikipedia.org/wiki/Cat_6A ; https://catalog.belden.com/techdata/EN/CAT6--UTPCMRPRE-TERM6_techdata.pdf | n.d. | 2026-12-04 | secondary / primary | medium |
| C8 | Loss budget example: 0.75 dB per mated connector, 0.3 dB per splice, multimode fibre 3.5 dB/km at 850 nm and 1.5 dB/km at 1300 nm; a 50 m link with 2 connectors and 1 splice gives 1.875 dB at 1300 nm. Do not accept a loss reading without a calculated budget. Test both wavelengths in one direction and record the allowable budget for TIA-568 / ISO 11801 / EN 50173 certification. | Fiber Optic Power Loss Budget - FTI Packages | Fluke Networks | https://www.flukenetworks.com/knowledge-base/fti-packages/fiber-optic-power-loss-budget-fti-packages | 2014-04-03 | 2026-12-04 | primary | high |
| C9 | The TIA 0.75 dB per mated pair is a worst-case allowance; real estimates should use the connector manufacturer's specification (typically much lower). | Cable Testing 101: But the standard says 0.75 dB! | Fluke Networks | https://de.flukenetworks.com/blog/cabling-chronicles/cable-testing-101-standard-says-075-db | n.d. | 2026-12-04 | primary | medium (search summary, page not read) |
| C10 | ANSI/TIA-568.3-D adds lower loss values when reference-grade connectors are mated with standard-grade ones (relevant to test reference cords). | New Loss Budget Values for Reference Grade Connectors in ANSI/TIA-568.3-D | Fluke Networks | https://flukenetworks.com/content/new-loss-budget-values-reference-grade-connectors-ansitia-5683-d | n.d. | 2026-12-04 | primary | medium (search summary, page not read) |
| C11 | Inspect every end face before connecting, including test reference cords, patch cords, connectors and the tester's own ports; if dirty clean, then re-inspect, because cleaning can itself contaminate. | Standard Compliant Certification Best Practices (white paper) | Fluke Networks | https://flukenetworks.com/createpdf/en/edocs/white-paper-standard-compliant-certification-best-practices | n.d. | 2026-12-04 | primary | medium (search summary) |
| C12 | IEC 61300-3-35 grades end faces by defects and scratches in zones (core, cladding, adhesive, contact); criteria vary by connector type and fibre size. The 2022 edition allows large field-of-view microscopes for whole MPO ferrules. Inspection tools give automatic PASS/FAIL against the standard. | Easier Fiber End Face Inspections: Key Changes to IEC 61300-3-35 | Fluke Networks | https://www.flukenetworks.com/blog/cabling-chronicles/easier-fiber-end-face-inspection | n.d. (after 2022) | 2026-12-04 | primary | medium |
| C13 | "Inspect Before You Connect" four steps: inspect, clean if dirty, re-inspect, connect only when both ends are clean. | What is Fiber Inspection? | VIAVI Solutions | https://www.viavisolutions.com/en-uk/what-fiber-inspection | n.d. | 2026-12-04 | primary (test-equipment manufacturer) | medium |
| C14 | TIA-607 roles as summarised in owner specs: TMGB bonds to the building grounding electrode system; a TGB is the common bonding point in each telecom or equipment room and is not bonded directly to the electrode; the TBB connects TGBs to the TMGB; a rack bonding conductor bonds each rack or cabinet to the TGB/TMGB; a rack grounding busbar is recommended where several equipment bonding conductors land on one rack; racks and tray bonded with #6 AWG stranded (one owner) / #6 insulated green stranded (Panduit template). | Section 27 05 26 grounding and bonding (several) | Pinellas County; Northwestern Univ.; Panduit spec template | https://pinellas.gov/wp-content/uploads/2025/10/2022-Pinellas-County-Division-27_SECTION-27-05-26.pdf ; https://distributorportal.panduit.com/content/dam/panduit/en/website/support/tools-calculators/documents/270526-grounding-and-bonding-for-communications-systems.docx | 2022 / n.d. | 2026-12-04 | secondary (owner specs) / primary (Panduit template) | medium |
| C15 | Owner specs cite different editions (J-STD-607-A, TIA-607-B, -C, -D); conductor sizes are project values. | same as C14 | various | as C14 | various | 2026-12-04 | secondary | medium |
| C16 | NEC communications cables (Article 800): CMP, CMR, CMG, CM, CMX; Class 2/3 cables (Article 725): CL2P/CL2R/CL2/CL2X, CL3P/CL3R/CL3/CL3X, PLTC. Substitution runs from higher to lower fire rating (e.g. CMP may replace CMR; CMR may replace CL3R/CL2R; CM may replace CL3/CL2); table numbers change between editions (Table 725.154(A) in 2020). | 2020 National Electrical Code and data/comm cables; Cable jacket ratings, uses and substitutions | Cabling Installation & Maintenance; Cables To Go | https://www.cablinginstall.com/design-install/article/14071222/2020-national-electrical-code-and-datacomm-cables ; https://cablestogo.com/learning/library/standards-specs-certs/cable-jackets | 2020 / n.d. | 2026-12-04 | secondary | medium |
| C17 | EU CPR Euroclasses for data cables: B2ca (highest for sheathed cables), Cca, Dca, Eca (lowest); B2ca/Cca/Dca are tested to EN 50399 and EN 60332-1-2, Eca to EN 60332-1-2 only; additional classes for smoke (s), droplets (d), acidity (a), e.g. Cca-s1b,d0,a1; the required class depends on country and building type. | Construction Products Regulation (CPR); CPR - the cable as a supporting pillar in fire protection | Wieland Electric; Lapp Group | https://www.wieland-electric.com/en/home/construction-products-regulation/ ; https://products.lappgroup.com/online-catalogue/characteristics-and-technologies/certifications-and-standards/cpr.html | n.d. | 2026-12-04 | primary (manufacturers) | high |
| C18 | IGMP snooping needs an IGMP querier; without one membership is incomplete and snooping is unreliable. A switch querier serves a Layer 2 domain with no multicast router. With several queriers the lowest IP wins. Query interval must suit the snooping table aging time or receivers lose the stream. | Multicast Forwarding: IGMP Snooping Querier; Layer 2 Multicast and Troubleshooting | Cisco (small business switch help); Cisco Meraki | https://www.cisco.com/assets/sol/sb/Switches_Emulators_v2_3_5_xx/help/250/tesla_250_olh/ts_multicast_forwarding_14_06.html ; https://documentation.meraki.com/MS/Troubleshooting_and_Support/Troubleshooting/Layer_2_Multicast_and_Troubleshooting | n.d. | 2026-12-04 | primary | high |
| C19 | Switch hardening for surveillance networks: administratively disable unused ports; enable per-port limit control (number of MAC/VLAN users) with a violation action; IEEE 802.1X with EAP-TLS via RADIUS; VLAN segmentation; NTP from two servers (needed for logs and certificate validation); change the label password at first access and use a limited account day-to-day; install latest firmware before deployment; encrypted remote syslog; SNMPv3, not v1. MAB, LLDP and IGMP are not covered. | AXIS Network Switches Hardening Guide | Axis Communications | https://help.axis.com/axis-network-switches-hardening-guide | 2026-10 (v1.0 2022-09) | 2026-12-04 | primary | high |
| C20 | Device hardening: disable unused protocols and services; 802.1X client settings are on the device (System > Security on newer firmware). | AXIS OS Hardening Guide | Axis Communications | https://help.axis.com/axis-os-hardening-guide | n.d. (current) | 2026-12-04 | primary | medium (search summary) |
| C21 | Resolution (with frame rate and compression) drives camera bandwidth; the design guide has sections on bandwidth requirements and LAN switch provisioning. | IP Video Surveillance Design Guide | Cisco | https://www3-realm.cisco.com/en/US/docs/solutions/Enterprise/Video/IPVS/IPVS_DG/IPVSchap4.html | n.d. (legacy) | 2026-12-04 | primary | low (page timed out; search snippet only) |
| C22 | Identify bandwidth usage at various locations on the network as part of design. | Determining camera bandwidth / 7 Questions to Ask in Bandwidth Calculation | SecurityInfoWatch | https://www.securityinfowatch.com/video-surveillance/article/10892478/determining-camera-bandwidth?page=2 | n.d. | 2026-12-04 | secondary | low |
| C23 | Place a surge protector where the Ethernet cable enters the building and another next to a remote outdoor camera; the shield only helps if the PoE source (PSE) is properly grounded. | Power surges (white paper) | Axis Communications | https://whitepapers.axis.com/en/power-surges | n.d. | 2026-12-04 | primary | medium (search summary) |
| C24 | Use a single common grounding point for the system; do not use building lightning rods or down conductors as equipment ground. (Same source also asks for an "independent" grounding system, which conflicts with bonding practice, see gaps.) | Waterproof and Lightning Protection Installation Guide | TP-Link / Omada | https://www.tp-link.com/en/support/faq/4523/ | n.d. | 2026-12-04 | primary (manufacturer, consumer/SMB) | low |
| C25 | TIA-569-C addresses separation between telecom and power cables; the distance varies and is not given in the FAQ. | How much separation is required between communications cables and power cords? | Schneider Electric | https://www.se.com/uk/en/faqs/FA235449/ | n.d. | 2026-12-04 | primary | low |
| C26 | TIA-606 Class 2 covers a single building with multiple telecom spaces; Class 2 administers horizontal links, grounding/bonding, firestopping and backbone elements; the exact identifier format is not mandated but must be consistent and unique per element; 606-B introduced new link identifier formats; 606-C removed the preference for ISO/IEC TR 14763-2-1 compatible formats. | A standard labeled with logical solutions; ANSI/TIA-606-B approved; TIA-606-C (Brady) | Cabling Installation & Maintenance; Brady | https://www.cablinginstall.com/home/article/16466183/a-standard-labeled-with-logical-solutions ; https://www.bradyid.com/resources/tia-606-c | 2012 / n.d. | 2026-12-04 | secondary | medium |
| C27 | Under 606-A the horizontal link identifier took the form fs-an (telecom space, patch panel letter(s), port number). | Boiling down the 606-A labeling standard | Cabling Installation & Maintenance | https://www.cablinginstall.com/connectivity/article/16465694/boiling-down-the-606a-labeling-standard | n.d. | 2026-12-04 | secondary | low (superseded edition) |
| C28 | The 0.3 dB splice limit is dated relative to modern fusion splicing (typically a few hundredths of a dB); splice-on connectors may need a higher allowance (FOA suggests 0.5 dB). | Link Loss Uncensored; loss estimation | ISE Magazine; The Fiber Optic Association | https://www.isemag.com/fttx-optical-networks/article/14268572/link-loss-uncensored ; https://www.thefoa.org/tech/loss-est.htm | 2018 / n.d. | 2026-12-04 | secondary | low |

## Proposed checklists

### 1. Copper cable installation and certification

When: every horizontal or backbone twisted-pair run feeding cameras, controllers, readers on IP, intercoms, switches. Who: installer; commissioning technician for the test items.

| # | Item | Phase | Confidence | Claims | VARIES |
|---|---|---|---|---|---|
| 1 | Check the cable jacket marking matches the fire rating required for the space (e.g. CMP in plenum, CMR in riser; CPR Euroclass in the EU) before pulling. | Installation | medium | C16, C17 | country, code edition, AHJ |
| 2 | During the pull, keep pulling tension at or below 25 lbf (110 N) for 4-pair cable, or the manufacturer's figure if lower. | Installation | medium | C3, C6 | manufacturer |
| 3 | Inspect every bend in the installed route: inside radius at least 4x cable OD for UTP (larger for shielded or per manufacturer); a larger radius applies while pulling. | Installation | medium | C1, C2, C4, C6 | manufacturer, cable type |
| 4 | Check ties and hook-and-loop wraps: cable jackets not dented or compressed, wraps can slide; no duct tape; installation tape removed. | Installation | high | C6 | project spec |
| 5 | Check support: cables on hooks or tray at the project spacing (one owner: every 4 ft, at least 1 ft above drop ceiling); not lying on ceiling tiles. | Installation | medium | C6 | project spec |
| 6 | Check separation from power cables, lighting ballasts and motors meets the project/TIA-569 figure. No figure verified this run: record what the spec says. | Installation | low | C25 | project, cable shielding, pathway |
| 7 | Check service slack: recoverable loop at transitions and at the outlet, stored in a figure-8 or loop without breaking minimum bend radius (one owner: 3 ft at vertical-to-horizontal transition, 4 in at outlet box). | Installation | medium | C2, C6 | project spec |
| 8 | Check bundles: size within project limit (one owner prefers up to 24) and cables in a bundle pulled to uniform length before termination. | Installation | medium | C6 | project spec, PoE heat derating |
| 9 | At each jack and panel, check pair twist is kept up to the termination and untwist is within the connector manufacturer's limit (no verified figure; one network vendor gives 1 in maximum, many installers work to about 0.5 in for Cat 6). | Installation | low | C5, C7 | manufacturer, category |
| 10 | Measure or estimate run length: permanent link no longer than 90 m, channel (with cords) no longer than 100 m. | Testing | medium | C7 | none (TIA/ISO) |
| 11 | Certify each permanent link with a field tester set to the correct standard and category (TIA-568-2.D or ISO/IEC 11801 class) and the right cable type; save each result with its label ID. | Testing | medium | C7, C26 | project spec |
| 12 | Leave pull string in conduits and trays where future access is hard. | Installation | medium | C6 | project spec |
| 13 | Check rack and cable tray in the telecom room are bonded to the TGB/TMGB before equipment goes live (see bonding items in "Cable labelling and records" and security network checklist). | Installation | medium | C14 | TIA-607 edition, project |

### 2. Fibre link installation and test

When: any fibre backbone or camera/remote-cabinet fibre link. Who: installer, commissioning technician.

| # | Item | Phase | Confidence | Claims | VARIES |
|---|---|---|---|---|---|
| 1 | Check fibre cable fire rating matches the space (NEC optical ratings OFNP/OFNR, or CPR Euroclass). | Installation | low | C16, C17 | country, code |
| 2 | Before any mating, inspect both end faces with a microscope or probe; clean only if dirty; re-inspect after every clean. | Testing | high | C11, C13 | none |
| 3 | Grade end faces against IEC 61300-3-35 with an automatic PASS/FAIL tool where available; record the result per connector. | Testing | medium | C12 | connector type, fibre type |
| 4 | Inspect and clean test reference cords and the tester's own ports, not only the link under test. | Testing | medium | C11 | none |
| 5 | Calculate a loss budget per link before testing: connectors x allowance + splices x allowance + length x fibre attenuation at each wavelength. | Testing | high | C8 | standard edition, project |
| 6 | For a standards-based budget use 0.75 dB per mated pair and 0.3 dB per splice; where the project uses manufacturer values, record which. | Testing | high | C8, C9, C28 | project, manufacturer |
| 7 | Use the fibre attenuation for the wavelength under test (e.g. multimode 3.5 dB/km at 850 nm, 1.5 dB/km at 1300 nm). | Testing | high | C8 | fibre type (single-mode differs) |
| 8 | Tier 1 test with an OLTS: test both wavelengths for the fibre type, at least in one direction, and compare against the calculated budget, not a guessed number. | Testing | high | C8 | project (some specify both directions) |
| 9 | Set the reference using the method the standard requires and reference-grade cords; record the method used. (One-jumper method not confirmed this run.) | Testing | low | C10 | standard edition, connector type |
| 10 | Save each test record against the link's label ID and keep with the as-built records. | Testing | medium | C8, C26 | project |
| 11 | Where splice-on connectors are used, check the budget includes the higher allowance the project or manufacturer gives. | Testing | low | C28 | manufacturer |
| 12 | Fit dust caps on every unmated connector and adapter after testing. | Installation | low | (no claim this run, common practice) | none |

### 3. Cable labelling and records

When: every cabling job; also bonding conductors and firestops in Class 2+ systems. Who: installer; designer at review sets the scheme.

| # | Item | Phase | Confidence | Claims | VARIES |
|---|---|---|---|---|---|
| 1 | Before labelling, get the project's identifier scheme and confirm which TIA-606 class applies (Class 2: one building, several telecom spaces). | Installation | medium | C26 | project |
| 2 | Check the scheme gives each element a unique, consistent identifier; the format itself comes from the project. | Installation | medium | C26 | project, 606 edition |
| 3 | Label each horizontal link at both ends (outlet and patch panel) with the same identifier. | Installation | medium | C26, C27 | project |
| 4 | Label patch panels and ports so the panel identifier plus port number matches the link identifier (606-A pattern: telecom space, panel, port). | Installation | low | C27 | 606 edition, project |
| 5 | Label backbone cables at both ends with identifiers naming both telecom spaces. | Installation | low | C26 | project |
| 6 | For Class 2 and above, label the TGB/TMGB and bonding conductors. | Installation | medium | C14, C26 | 606 class |
| 7 | For Class 2 and above, label each firestop location. | Installation | medium | C26 | 606 class, AHJ |
| 8 | Check the TMGB is bonded to the building grounding electrode system and each TGB connects to it through the TBB. | Installation | medium | C14 | TIA-607 edition |
| 9 | Check each rack or cabinet has its own bonding conductor to the TGB/TMGB (conductor size per project, e.g. #6 AWG). | Installation | medium | C14, C15 | project |
| 10 | Where several devices bond on one rack, check a rack grounding busbar is fitted. | Installation | low | C14 | project |
| 11 | Store a record per link: identifier, both ends, cable type and fire rating, length, test result file. | Testing | medium | C8, C26 | project |
| 12 | Hand the label scheme and records to the owner with the as-builts. | Testing | low | C26 | project |

### 4. Security network configuration

When: managed switches carrying cameras, access controllers, intercoms. Who: commissioning technician; designer at review.

| # | Item | Phase | Confidence | Claims | VARIES |
|---|---|---|---|---|---|
| 1 | Install the latest switch firmware before deployment and subscribe to the vendor's security notices. | Configuration | high | C19 | manufacturer |
| 2 | Change the default or label password at first access; create a limited account for daily use. | Configuration | high | C19 | manufacturer |
| 3 | Put security devices on their own VLAN(s), separate from corporate traffic. | Configuration | high | C19 | project |
| 4 | Administratively disable every unused switch port; check with the port status page that only patched ports are up. | Configuration | high | C19 | none |
| 5 | Enable per-port MAC limiting with a violation action on edge ports. | Configuration | high | C19 | manufacturer |
| 6 | Where the project requires it, enable 802.1X (EAP-TLS via RADIUS) on edge ports and configure each device's 802.1X client; MAB fallback for devices without 802.1X is not covered by the sources read. | Configuration | medium | C19, C20 | project, device support |
| 7 | Set NTP on switches (two servers where possible) and check device time; certificate-based 802.1X fails with wrong time. | Configuration | high | C19 | project |
| 8 | Enable IGMP snooping on VLANs carrying multicast video. | Configuration | high | C18 | manufacturer |
| 9 | Check exactly one IGMP querier is active per multicast VLAN (a switch querier if no multicast router); note which device won the election. | Configuration | high | C18 | topology |
| 10 | Check the querier's query interval is shorter than the snooping table aging time; watch a multicast stream for drops over several query cycles. | Testing | medium | C18 | manufacturer |
| 11 | Disable unused protocols and services on switches and devices. | Configuration | medium | C19, C20 | manufacturer |
| 12 | Send switch logs to a central syslog server; use SNMPv3, not v1. | Configuration | high | C19 | project |
| 13 | For outdoor runs, fit surge protectors at the building entry and next to remote outdoor cameras, and check the PoE switch is properly grounded. | Installation | medium | C23, C24 | code (NEC primary protector), manufacturer |
| 14 | Record addressing per device (static or DHCP reservation, per project policy). No source this run on which is preferred. | Configuration | low | (none) | project |

### 5. Bandwidth and uplink verification

When: video networks before handover, and after adding cameras. Who: designer at review; commissioning technician.

Evidence here is thin: no vendor method for oversubscription was read this run. Items below are low confidence unless marked.

| # | Item | Phase | Confidence | Claims | VARIES |
|---|---|---|---|---|---|
| 1 | List each camera's configured resolution, frame rate and compression, and get its bitrate from the camera or the vendor's calculator. | Configuration | medium | C21 | manufacturer, scene |
| 2 | Sum the bitrates of every camera on each access switch, including extra streams (recording, live view, second stream). | Testing | low | C21, C22 | project |
| 3 | Compare each access switch's total against its uplink capacity and the project's headroom rule. | Testing | low | C22 | project |
| 4 | Repeat the sum at the aggregation/core and at the recorder's NIC. | Testing | low | C22 | topology |
| 5 | Check multicast streams are contained by IGMP snooping (traffic only on ports with receivers), so they do not count against every port. | Testing | high | C18 | manufacturer |
| 6 | Check a querier is present, otherwise multicast may flood or drop. | Testing | high | C18 | topology |
| 7 | Watch uplink utilisation on the switch with all cameras streaming and recording; record peak values. | Testing | low | C22 | project |
| 8 | Re-run the checks after any change to camera resolution, frame rate or count. | Testing | low | C21 | project |
| 9 | Check PoE switch total power budget covers all connected devices (not researched this run). | Testing | low | (none) | manufacturer |
| 10 | Check UPS runtime for network equipment meets the project requirement (not researched this run). | Testing | low | (none) | project, code |

## Leads and gaps

- **Untwist at termination:** the 0.5 in / 13 mm figure for Cat 6 was not confirmed. The only figure found was Extreme Networks' 1 in (C5), which is looser. Lead: Panduit, CommScope or Leviton jack termination instructions, or a Fluke article on near-end crosstalk.
- **TIA-569 separation distances:** not found. Schneider says TIA-569-C covers it but gives no numbers (C25). Lead: the Anixter standards reference guide (pages 67–68 per Schneider) or BICSI TDMM summaries.
- **OLTS reference method:** the Fluke fibre testing guide PDF could not be read (binary). The one-jumper method and Tier 1 vs Tier 2 rules stay unverified. Lead: Fluke "one jumper reference" knowledge-base article.
- **Cisco IPVS design guide** timed out; no oversubscription method was confirmed. Leads: Cisco IPVS chapter 4 PDF, Axis Site Designer documentation, Milestone system architecture document.
- **Not researched (out of budget):** LLDP power negotiation for PoE (802.3at/bt), DHCP reservation vs static addressing practice, UPS runtime for network equipment, firestopping inspection practice (listed systems, UL system numbers), NEC Article 800 primary protector requirements for outdoor runs between buildings.
- **Contradiction:** TP-Link (C24) asks for an "independent" grounding system for surveillance equipment, while TIA-607 practice (C14) bonds the telecom grounding system to the building's grounding electrode system. Treat the TP-Link wording as unreliable; NEC bonding rules govern in the US.
- **Splice allowance:** 0.3 dB is the standards worst case; modern fusion splices are much lower (C28). Checklists should say which allowance the project uses.
- **NEC table numbering** changes between editions (C16); 2023 NEC reorganised Article 725 content (not verified this run). Checklists should say "per the adopted NEC edition" rather than cite table numbers.
