# Digest: network and structured cabling for security systems (round 1, assistant 1)

Scope: PoE switches and power budget, security network configuration and hardening, bandwidth, copper structured cabling (TIA-568 / TIA-606 / TSB-184-A), fibre inspection and loss testing.

Method note: 17 tool calls; sources actually read in full or in part: Netgear PoE KB, Axis OS hardening guide, CISA ST18-001, Fluke Networks blog (channel vs component). Several other claims come from search-result snippets of primary or secondary pages that could not be fetched (PDFs returned as binary, Cisco and Fluke pages timed out or refused). Those are marked with lower confidence. Standards texts (IEEE 802.3, TIA-568, TIA-606, TSB-184-A, IEC 61300-3-35) were not read; only public summaries.

## Claims

| id | claim | source title | publisher | URL | pub date | accessed | primary/secondary | confidence |
|---|---|---|---|---|---|---|---|---|
| C1 | PoE classes and power: class 1 PD 0.44-3.84 W / PSE 4.0 W; class 2 PD 3.84-6.49 W / PSE 7.0 W; class 0 and 3 PD up to 12.95 W / PSE 15.4 W; class 4 PD up to 25.5 W / PSE 30 W; class 5 PD up to 40 W / PSE 45 W; classes 6-8 PD up to 51 W / PSE 60 W on standard switches (Ultra90 models allocate 45/60/75/90 W for classes 5-8). | Power over Ethernet (PoE) standards and compatibility | Netgear | https://kb.netgear.com/12902/Power-over-Ethernet-PoE-standards-and-compatibility | n.d. | 2026-12-04 | primary (manufacturer) | high |
| C2 | Switch PoE budget is checked by summing the PSE allocation for each PD's class (not the PD's actual draw) across active ports; the total must not exceed the switch datasheet budget. | same as C1 | Netgear | same as C1 | n.d. | 2026-12-04 | primary | high |
| C3 | On budget overflow, this vendor's switches power ports in numerical order and disable the highest-numbered active PoE port first; port priority behaviour is vendor-specific. | same as C1 | Netgear | same as C1 | n.d. | 2026-12-04 | primary | high (for this vendor) |
| C4 | Class power ranges assume a maximum cable length of 100 m (328 ft); if a device is underpowered, try a shorter cable. | same as C1 | Netgear | same as C1 | n.d. | 2026-12-04 | primary | high |
| C5 | 802.3af/at devices are Type 1 (classes 0-3) or Type 2 (class 4); 802.3bt devices are Type 3 (classes 5-6) or Type 4 (classes 7-8). | Learn About PoE (snippet) / Power over Ethernet | Microchip / Wikipedia | https://developerhelp.microchip.com/xwiki/bin/view/applications/ethernet/poe/standards/ | n.d. | 2026-12-04 | primary (snippet only) | medium |
| C6 | 802.3bt AutoClass (optional) lets the PSE measure a PD's real maximum draw including cable loss, allowing a tighter budget. | Design in high-power PoE using 802.3bt (snippet) | DigiKey / Microchip | https://www.digikey.com/en/articles/design-in-high-power-poe-ieee-8023bt-solutions | n.d. | 2026-12-04 | secondary (snippet only) | low |
| C7 | Some switches offer a pre-802.3bt LLDP port mode allocating 60 W to 4-pair class 4 devices; LLDP-based power negotiation and legacy modes are vendor-specific. | same as C1 | Netgear | same as C1 | n.d. | 2026-12-04 | primary | medium |
| C8 | Disabling LLDP/CDP on a camera can affect PoE negotiation. | AXIS OS hardening guide | Axis Communications | https://help.axis.com/en-us/axis-os-hardening-guide | n.d. (living doc) | 2026-12-04 | primary | high |
| C9 | Set a unique, long administrator password per device before use; use a separate limited account for day-to-day (VMS/operator) access. | AXIS OS hardening guide | Axis | same as C8 | n.d. | 2026-12-04 | primary | high |
| C10 | Run the latest firmware on a supported track (LTS or active) and check release notes for security fixes. | AXIS OS hardening guide | Axis | same as C8 | n.d. | 2026-12-04 | primary | high |
| C11 | Synchronise device time with NTP or preferably NTS, configuring multiple time servers. | AXIS OS hardening guide | Axis | same as C8 | n.d. | 2026-12-04 | primary | high |
| C12 | Extended hardening: enable 802.1X (EAP-TLS) with CA-signed client certificates; replace the self-signed HTTPS certificate with a CA-signed one. | AXIS OS hardening guide | Axis | same as C8 | n.d. | 2026-12-04 | primary | high |
| C13 | Use HTTPS-only mode and allow only TLS 1.2 and 1.3. | AXIS OS hardening guide | Axis | same as C8 | n.d. | 2026-12-04 | primary | high |
| C14 | Disable unused services: SSH (except troubleshooting), FTP, Telnet, UPnP/Bonjour/WS-Discovery after VMS enrolment; use SNMPv3 only; disable unused physical ports/interfaces. | AXIS OS hardening guide | Axis | same as C8 | n.d. | 2026-12-04 | primary | high |
| C15 | Use the device host firewall/IP filter; before setting default policy to drop, add the VMS and admin clients to the allow list. | AXIS OS hardening guide | Axis | same as C8 | n.d. | 2026-12-04 | primary | high |
| C16 | Place cameras and related infrastructure on a dedicated network segregated from business networks using VLANs, ACLs and L2/L3 firewalling. | AXIS OS hardening guide | Axis | same as C8 | n.d. | 2026-12-04 | primary | high |
| C17 | Do not port-forward devices or expose them publicly; use a VPN for WAN/remote access. | AXIS OS hardening guide | Axis | same as C8 | n.d. | 2026-12-04 | primary | high |
| C18 | Enable access logging and send logs to a central remote syslog server (encrypted where supported). | AXIS OS hardening guide | Axis | same as C8 | n.d. | 2026-12-04 | primary | high |
| C19 | Segment networks by role/function and use VLAN ACLs to block traffic between VLANs; limit lateral (peer-to-peer) communication. | Securing Network Infrastructure Devices (ST18-001) | CISA | https://cisa.gov/tips/st18-001 | page states 2006-09-06 (archived) | 2026-12-04 | primary (government) | high |
| C20 | Disable unencrypted management protocols (Telnet, FTP) and unneeded services (discovery, HTTP, SNMP if unused); use SNMPv3; encrypt management channels. | same as C19 | CISA | same as C19 | as C19 | 2026-12-04 | primary | high |
| C21 | Change vendor default passwords and enforce strong passwords. | same as C19 | CISA | same as C19 | as C19 | 2026-12-04 | primary | high |
| C22 | Separate management traffic from user traffic (out-of-band management or encrypted tunnels) from a dedicated, patched host. | same as C19 | CISA | same as C19 | as C19 | 2026-12-04 | primary | high |
| C23 | Obtain firmware from validated sources and verify hashes before installing; inspect for tampering. | same as C19 | CISA | same as C19 | as C19 | 2026-12-04 | primary | high |
| C24 | Back up device configurations and store offline; review logs; use AAA with least-privilege roles and MFA where possible. | same as C19 | CISA | same as C19 | as C19 | 2026-12-04 | primary | high |
| C25 | QoS is the key tool for congestion; IP video surveillance traffic should not be dropped by the enterprise QoS policy; VLANs/segmentation are a core design topic. | IP Video Surveillance Design Guide (snippet; page timed out) | Cisco | https://www3-realm.cisco.com/en/US/docs/solutions/Enterprise/Video/IPVS/IPVS_DG/IPVSchap4.html | c. 2009 | 2026-12-04 | primary (snippet only, dated) | medium |
| C26 | Put IP cameras on separate VLANs; a shared VLAN exposes the network to spoofing. | IP Camera Deployment Guide with Switch - VLAN (snippet) | Zyxel | https://www.zyxel.com/library/assets/tech-library/deployment-guide/IPCameraDeploymentGuidewithZyXELSwitch-VLAN.pdf | n.d. | 2026-12-04 | primary (snippet only) | medium |
| C27 | Permanent link length limit is 90 m for Cat 5e/6/6A (ISO Class D/E/EA/FA) and 24 m for Cat 8. | Permanent link adapter guide (snippet) | Fluke Networks | https://s3.amazonaws.com/download.flukenetworks.com/Download/Asset/7002344-b-en.pdf | n.d. | 2026-12-04 | primary (snippet only) | medium |
| C28 | Testing the permanent link is recommended; channel tests have more headroom and can hide patch cord faults; swapping cords after a channel test invalidates it; use component-compliant patch cords. | What's the Difference Between Channel and Component Standards? | Fluke Networks | https://www.flukenetworks.com/blog/cabling-chronicles/whats-difference-between-channel-and-component-standards | 2020-11-04 | 2026-12-04 | primary (manufacturer) | high |
| C29 | Cat 6A 10GBASE-T channel limit is 100 m; copper channel performance parameters include insertion loss, return loss, NEXT/FEXT, alien crosstalk, propagation delay and DC resistance. | same as C28 | Fluke Networks | same as C28 | 2020-11-04 | 2026-12-04 | primary | high |
| C30 | Using a "golden patch cord" to approximate permanent-link testing is not recommended for warranty testing. | Single Connector Permanent Link - DTX (snippet) | Fluke Networks | https://ko.flukenetworks.com/knowledge-base/dtx-cableanalyzer/single-connector-permanent-link-dtx-cableanalyzer | n.d. | 2026-12-04 | primary (snippet only) | medium |
| C31 | Fibre: end-face contamination is the leading cause of link failure; inspect both sides of every mated pair, including test reference cords and bulkhead connectors. | 6 essential tips testing guide / Right way to certify fibre (snippets) | Fluke | https://images.a.fluke.com/Web/FlukeCorporation/{43a687de-46d9-4cb0-9f6b-21055226e0c1}_net-260271-emea-en-6-essential-tips-testing-guide.pdf | n.d. | 2026-12-04 | primary (snippet only) | medium |
| C32 | Inspect the tester's own output/input ports too; a clean cord does not help if the tester port is dirty. | Making sure CertiFiber Pro output ports are clean (snippet) | Fluke Networks | https://de.flukenetworks.com/knowledge-base/certifiber-pror/making-sure-certifiber-pror-output-ports-are-clean | n.d. | 2026-12-04 | primary (snippet only) | medium |
| C33 | Re-inspect after every cleaning attempt and repeat until the end face is clean. | (snippet, Fluke/Viavi guides) | Fluke / Viavi | https://images.a.fluke.com/Web/FlukeCorporation/{6b1a1e0d-fe1a-451a-ba84-a0184129ad15}_net-260559-en-emea-right-way-to-certify-fibre-testing-guide-w.pdf | n.d. | 2026-12-04 | primary (snippet only) | medium |
| C34 | Tier 1 (OLTS, ISO "basic") uses the 1-jumper reference as the preferred method, referencing out an encircled-flux-compliant launch cord for multimode; 2- or 3-jumper references are needed where connector types are not supported by the tester. | (snippets, Fluke/Viavi/Corning) | Fluke / Viavi | https://www.Viavisolutions.com/en-us/literature/four-factors-accurate-fiber-certification-white-papers-books-en.pdf | 2022-10-27 (metadata) | 2026-12-04 | primary (snippet only) | medium |
| C35 | Tier 2 (OTDR) testing is done only after Tier 1 passes, and only if the project requires it. | (snippet) | Fluke | https://www.flukenetworks.com/createpdf/en/edocs/olts-otdr-complete-testing-strategy | n.d. | 2026-12-04 | primary (snippet only) | medium |
| C36 | TIA-606: every cable (and pathway) is labelled at both ends, and each label identifies the termination points; labels must be legible and permanent. | ANSI/TIA-606-B cable labeling standards; TIA-606-C | DuraLabel; Brady | https://resources.duralabel.com/articles/ansi-tia-606-b-cable-labeling-standards | n.d. | 2026-12-04 | secondary (vendor summary) | medium |
| C37 | Both ends of each cable carry the identical identifier. | State IT standard S3550 (cites TIA/EIA-606-A) | State of Idaho ITS | https://its.idaho.gov/psg/s3550.pdf | n.d. | 2026-12-04 | primary (owner spec, snippet) | medium |
| C38 | Owner specs require labels meeting UL 969 legibility, defacement, exposure and adhesion requirements. | 27 05 53 Identification for Communications Systems | University of Houston | https://www.uh.edu/facilities-planning-construction/vendor-resources/owners-design-criteria/master-specs/27-0553-identification-for-communications-systems-04-2026.pdf | 2026-04 | 2026-12-04 | primary (owner spec, snippet) | medium |
| C39 | Permanent records must cross-reference all identifier information; TIA-606 has editions B, C and D, so check which edition the project cites. | TIA-606-C standard requirements for cable-plant administration (snippet); AKCP 606-D | Cabling Installation & Maintenance; AKCP | https://www.cablinginstall.com/cable/article/14035166/tia-606-c-standard-requirements-for-cable-plant-administration | n.d. | 2026-12-04 | secondary | medium |
| C40 | TSB-184-A limits temperature rise at the centre of a PoE cable bundle to 15 degrees C; rise depends on bundle size, current, number of energised pairs and conductor gauge/construction. | PoE copper cables tech brief (snippet) | Panduit | https://distributorportal.panduit.com/content/dam/panduit/en/landing-pages/NI-ENT-PoECopperCablesCOTB05.pdf | n.d. | 2026-12-04 | primary (snippet only) | medium |
| C41 | Example from TSB-184-A tables: Cat 5e, all pairs at 600 mA, 20 C ambient, 15 C rise reached at about 61 cables in air or 37 in conduit; maximum ambient along the route must be factored in. | A practical approach to implementing power delivery over structured cabling | Cabling Installation & Maintenance | https://www.cablinginstall.com/connectivity/article/16467760/a-practical-approach-to-implementing-power-delivery-over-structured-cabling | n.d. | 2026-12-04 | secondary | medium |
| C42 | Cable temperature rating must exceed ambient plus bundle temperature rise. | PoE copper cables tech brief (snippet) | Panduit | same as C40 | n.d. | 2026-12-04 | primary (snippet only) | medium |
| C43 | TSB-184-A and ISO/IEC TS 29125 recommend Cat 6A for 4-pair PoE because it allows larger bundles for a given current and ambient. | Power over Ethernet FAQ (snippet) | CommScope | https://Commscope.com/globalassets/digizuite/3162-power-over-ethernet-faq-co-112026-en.pdf | 2026-11 (file name) | 2026-12-04 | primary (snippet only) | medium |

## Proposed checklists

### 1. PoE switch commissioning and power budget
When: any PoE switch powering cameras, readers, intercoms, door controllers or PoE lock power supplies. Who: designer at review (items 1-4), installer and commissioning technician (rest).

1. Record each powered device's PoE class from its datasheet or label, and the switch's total PoE budget from its datasheet. (Configuration; high; C1, C2; VARIES by manufacturer)
2. Sum the PSE-side allocation for each device's class (e.g. class 3 = 15.4 W, class 4 = 30 W, not the device's typical draw) for all PoE ports: total does not exceed the switch budget, with headroom per project. (Configuration; high; C1, C2; VARIES: project headroom; some switches allocate by LLDP or measured draw)
3. Confirm each switch port type (af/at/bt, Type 3/4) supports the class of the device connected to it, including 802.3bt class 5-8 devices. (Configuration; medium; C1, C5)
4. Check every PoE run's channel length on drawings or tester results: at or under 100 m; plan an extender or local switch beyond that. (Installation; high; C4, C29; VARIES: extender per manufacturer)
5. Check the switch's port power priority behaviour and set life-safety and door devices to the highest priority (or lowest-numbered ports where priority follows port order). (Configuration; medium; C3; VARIES by manufacturer)
6. Where devices need legacy or LLDP-negotiated high power (pre-bt 4-pair), set the port mode the device manufacturer specifies. (Configuration; medium; C7; VARIES by manufacturer)
7. Leave LLDP/CDP enabled on cameras whose PoE negotiation depends on it, or verify power is unaffected after disabling it during hardening. (Configuration; high; C8)
8. With every device powered and in its maximum-power state (heaters, IR, PTZ moving), read per-port power and total consumed power from the switch: no port denied or cycling, total under budget. (Testing; medium; C2, C6; VARIES by manufacturer)
9. For an underpowered or rebooting device, test with a shorter known-good cable before replacing the device. (Testing; high; C4)
10. For large PoE bundles (especially 4-pair, class 5-8), check bundle size, pathway (air vs conduit) and maximum ambient against TSB-184-A guidance and the cable manufacturer's tables. (Installation; medium; C40, C41, C43; VARIES: cable category, current, ambient)
11. Confirm cable temperature rating exceeds expected ambient plus bundle temperature rise. (Installation; medium; C42)

### 2. Security network configuration (VLAN, addressing, time)
When: any IP security system (video, access control, intercom, intrusion). Who: designer at review; commissioning technician.

1. Place security devices and servers on a dedicated network or VLAN(s) separate from business networks. (Configuration; high; C16, C19, C26)
2. Configure ACLs/firewall rules between the security VLAN and others so only required flows (VMS, admin clients, required services) pass; record each rule. (Configuration; high; C16, C19; VARIES by project)
3. Configure each device's host firewall/IP filter with VMS and admin clients allowed before setting default policy to drop; confirm the VMS still reaches every device afterwards. (Configuration; high; C15; VARIES by manufacturer)
4. Configure at least two NTP (or NTS) time sources on every device and server and confirm device clocks agree with the VMS/server clock. (Configuration; high; C11)
5. Where the site has a NAC, enable 802.1X (EAP-TLS) with CA-signed device certificates and confirm each port authenticates. (Configuration; high; C12; VARIES by project/manufacturer)
6. Configure QoS so video and security traffic is not dropped under congestion, per the network owner's policy. (Configuration; medium; C25; VARIES by project)
7. Record the IP address, VLAN, switch and port of every device in the project records. (Configuration; low; C39 by analogy; VARIES by project)

### 3. Network hardening and remote access
When: every switch, router, firewall and IP security device at handover. Who: commissioning technician; designer at review.

1. Change every default password on switches and devices to a unique, strong one; store in the owner's credential vault. (Configuration; high; C9, C21)
2. Create a separate limited account for VMS/operator access; reserve admin accounts for administration. (Configuration; high; C9, C24)
3. Update switch and device firmware to the manufacturer's current supported release, downloaded from the official source with hash verified. (Configuration; high; C10, C23; VARIES by manufacturer)
4. Disable Telnet, FTP, HTTP management and unused discovery services (UPnP, Bonjour, WS-Discovery); confirm with a port scan that only intended ports answer. (Configuration; high; C14, C20)
5. Set SNMP to v3 only, or disable SNMP if not used. (Configuration; high; C14, C20)
6. Enforce HTTPS-only management with TLS 1.2/1.3; replace self-signed certificates with CA-signed ones where the project requires. (Configuration; high; C13, C12; VARIES by project)
7. Disable unused switch ports and unused device interfaces. (Configuration; medium; C14; switch-side port shutdown not evidenced this run, see gaps)
8. Put switch management on a separate management VLAN or out-of-band network reachable only from admin hosts. (Configuration; high; C22)
9. Confirm no device is port-forwarded or publicly exposed (check router/firewall NAT table); provide remote access via VPN only. (Testing; high; C17)
10. Send device and switch logs to a central syslog server and confirm entries arrive. (Testing; high; C18, C24)
11. Back up every switch and device configuration after commissioning and store a copy offline. (Configuration; high; C24)
12. Use central AAA with least-privilege roles and MFA for network device administration where the site has it. (Configuration; medium; C24; VARIES by project)

### 4. Copper cable installation and certification
When: every horizontal copper link for security devices. Who: installer; commissioning technician.

1. Check each permanent link is at or under 90 m (Cat 5e/6/6A) and each channel at or under 100 m. (Installation; high; C27, C29)
2. Certify every permanent link with a field certification tester using permanent-link adapters, to the category the project specifies: overall PASS for wiremap, length, insertion loss, NEXT, return loss and the tester's other limits. (Testing; medium; C27, C28, C29; VARIES: project category and standard edition)
3. Do not use a "golden patch cord" in place of permanent-link adapters for warranty tests. (Testing; medium; C30)
4. Use component-compliant patch cords; do not swap cords after a channel test. (Installation; high; C28)
5. Save the tester's results file for every link with the link's TIA-606 identifier and hand over. (Testing; medium; C28, C39; VARIES by manufacturer warranty)
6. Check PoE bundle sizes and ambient against TSB-184-A / cable manufacturer guidance (see checklist 1). (Installation; medium; C40-C43)

### 5. Fibre link installation and test
When: fibre backbones, long camera runs, outdoor links. Who: installer; commissioning technician.

1. Inspect both end faces of every mated pair with a fibre scope before connecting, including test reference cords and bulkhead connectors. (Installation; medium; C31; VARIES: pass criteria per IEC 61300-3-35, not verified)
2. Inspect the tester's own ports before referencing. (Testing; medium; C32)
3. After each cleaning, re-inspect; repeat until clean before mating. (Installation; medium; C33)
4. Set the OLTS reference with the 1-jumper method (EF-compliant launch cord for multimode) unless connector types force 2- or 3-jumper; record the method used. (Testing; medium; C34)
5. Measure loss on every link (Tier 1) and compare with the project's calculated loss budget: PASS where measured loss is at or below budget. (Testing; medium; C34; VARIES: budget per project/standard)
6. Run OTDR (Tier 2) only after Tier 1 passes and only where the project requires it. (Testing; medium; C35; VARIES by project)

### 6. Cable labelling and records (TIA-606)
When: every cable, termination and pathway. Who: installer; designer at review of the identifier scheme.

1. Confirm which TIA-606 edition and identifier scheme the project specifies before labelling. (Installation; medium; C39; VARIES by project/country)
2. Label every cable at both ends with the identical identifier that identifies the termination points. (Installation; medium; C36, C37)
3. Use permanent, legible labels (e.g. UL 969-rated where the owner specifies). (Installation; medium; C36, C38; VARIES by owner spec)
4. Label pathways and termination hardware per the scheme. (Installation; low; C36)
5. Produce records that cross-reference every identifier (cable, ports, outlet, test result). (Installation; medium; C39)

## Leads and gaps

- Not found or not read this run: bend radius and pull tension values (TIA-568 / manufacturer), separation from power cables (TIA-569, EN 50174-2), TIA-607 bonding, firestopping of penetrations, NEC 725/800 plenum/riser ratings and EU CPR Euroclass, TIA-1152 tester accuracy levels. No checklist items written for these; they need a second round (Belden, Panduit, Fluke application notes; NFPA 70 summaries; CPR summaries).
- Bandwidth and uplink verification: no source retrieved with a calculation method or switch-counter verification. The proposed "Bandwidth and uplink verification" checklist was dropped for lack of evidence. Leads: Cisco IPVS design guide (chapters timed out), Dell surveillance networking quick reference, camera manufacturer bitrate calculators.
- IGMP snooping/querier for multicast video, DHCP reservations vs static addressing, DNS, switch-side port security (MAC limiting, unused port shutdown), MAB: not evidenced from a primary source this run. Leads: Cisco IPVS guide chapter 4, Netgear Auto-Video KB, Genetec/Milestone network guides.
- Contradiction: a search snippet attributed PSE-side values 40/51/62/71.3 W for classes 5-8 to an Ethernet Alliance paper, while Netgear's table gives those as PD-side figures with 45/60/75/90 W at the PSE. The Ethernet Alliance PDF could not be read (binary). Treat 40/51/62/71.3 W as PD-side pending verification against the Ethernet Alliance paper.
- CISA ST18-001 page states 2006 release though its ID suggests 2018; content is still consistent with Axis guidance. Newer CISA/ASD edge-device guidance (Feb 2025) and the Dec 2024 communications-infrastructure hardening guide are leads.
- Fibre: inspection pass/fail criteria (IEC 61300-3-35) and loss budget allowances (connector, splice, per-km) not retrieved. Fluke OLTS/OTDR strategy page returned 403.
- Copper certification parameter list is partly from snippets; the full TIA-568 parameter list (incl. propagation delay, delay skew, DC resistance unbalance) should be confirmed from a Fluke or TIA summary.
