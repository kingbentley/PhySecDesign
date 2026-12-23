# Digest: video surveillance installation and commissioning (round 1, assistant 1)

Area: cameras, recorders/VMS, PTZ, analytics. Evidence retrieved 2026-12-04. Several primary UK sources (the NSI NCP 104 PDFs, the NSI BS 8418 marking table, the gov.uk BS EN 62676-4 summary) did not load: they timed out or were blocked. Claims drawn from them rest only on search-result snippets and are marked medium or low.

## Claims

| id | claim | source title | publisher | URL | pub date | accessed | primary/secondary | confidence |
|---|---|---|---|---|---|---|---|---|
| C1 | IEC 62676-4:2014 (DORI) pixel densities as Axis reports them: detection 25 px/m, observation 63 px/m, recognition 125 px/m, identification 250 px/m. At least 40 px across a face is usually recommended for identification. | Pixel density based on IEC 62676-4:2014 | Axis Communications | https://whitepapers.axis.com/en/pixel-density-based-on-iec-62676-4-2014 | n.d. | 2026-12-04 | primary (manufacturer on a standard) | medium (search snippet only, page not fetched) |
| C2 | IEC 62676-4:2025 replaces DORI with seven levels: Overview 20 px/m, Outline 40, Discern 80 (low pixel density object, LPDO); Perceive 125, Characterize 250, Validate 500, Scrutinize 1500 (high pixel density object, HPDO). Pixels per face are 3/6/12/20/40/80/240. | Pixel density based on IEC 62676-4:2025 | Axis Communications | https://whitepapers.axis.com/en/pixel-density-based-on-iec-62676-4-2025 | 2026-09 | 2026-12-04 | primary | high |
| C3 | Axis gives no numeric mapping between the 2014 and 2025 levels. Secondary press says that identifying a person or reading a plate moves from 250 px/m ("Identification") to 500 px/m ("Validate"). | Hikvision aligns with OODPCVS | SecurityInformed | https://www.securityinformed.com/news/hikvision-aligns-oodpcvs-modern-security-co-3425-ga.1768487958.html | n.d. | 2026-12-04 | secondary | medium |
| C4 | During camera setup, an on-screen pixel counter overlay that shows the pixel width and height of a box drawn in live view can be used to check that the operational requirement is met. | Pixel density based on IEC 62676-4:2025 | Axis Communications | (as C2) | 2026-09 | 2026-12-04 | primary | high |
| C5 | The 2025 edition adds material on scene lighting with IR and white light. Light direction affects whether a pixel density is achieved. | Pixel density based on IEC 62676-4:2025 | Axis Communications | (as C2) | 2026-09 | 2026-12-04 | primary | medium (details not given) |
| C6 | Hardening starts from factory default, then the device is upgraded to the latest firmware on an LTS or active track. Firmware is signed (from 9.20.1) and most devices use secure boot. | AXIS OS Hardening Guide | Axis Communications | https://help.axis.com/axis-os-hardening-guide | 2026-11 | 2026-12-04 | primary | high |
| C7 | Each device gets a unique strong password (under 8 characters is weak; up to 64 supported). A separate low-privilege account is used for daily or VMS use, with the admin account kept for administration. The device will not run until an admin password is set. | AXIS OS Hardening Guide | Axis | (as C6) | 2026-11 | 2026-12-04 | primary | high |
| C8 | Time is synchronised to multiple NTP servers (or NTS from 11.1). Static IP addressing is used where practical. | AXIS OS Hardening Guide | Axis | (as C6) | 2026-11 | 2026-12-04 | primary | high |
| C9 | HTTPS only (which enables HSTS), with TLS 1.0/1.1 disabled. CA-signed certificates are used for HTTPS and 802.1X (EAP-TLS) at the extended level. Devices ship with an IEEE 802.1AR device ID certificate from firmware 10.10. | AXIS OS Hardening Guide | Axis | (as C6) | 2026-11 | 2026-12-04 | primary | high |
| C10 | Discovery protocols (Bonjour, UPnP, ZeroConf, WS-Discovery, LLDP/CDP) are disabled after the device has been added to the VMS. Disabling LLDP/CDP can affect PoE negotiation. SSH, an unused SD card slot, unused audio and unused network ports are disabled, and the web interface where only the VMS should be used. FTP and Telnet are legacy items on older firmware. | AXIS OS Hardening Guide | Axis | (as C6) | 2026-11 | 2026-12-04 | primary | high |
| C11 | Use the host firewall (11.9+) or the IP address filter (older firmware) to allow only authorised clients. Brute-force protection stays on (default from 11.5). | AXIS OS Hardening Guide | Axis | (as C6) | 2026-11 | 2026-12-04 | primary | high |
| C12 | The access log is enabled and logs are sent to a remote syslog server, encrypted at the extended level. Only SNMPv3 is used. SRTP/RTSPS is used for streams where the VMS supports it. Edge storage (SD card) is encrypted. Unsigned and root-privilege apps are blocked. | AXIS OS Hardening Guide | Axis | (as C6) | 2026-11 | 2026-12-04 | primary | high |
| C13 | Devices are not exposed to the internet and are isolated on a segregated network (VLAN, ACL, VPN). Vulnerability scans are run after firmware updates. Tamper or intrusion switches are used where physical access is a risk. | AXIS OS Hardening Guide | Axis | (as C6) | 2026-11 | 2026-12-04 | primary | high |
| C14 | Device configuration can be exported and imported (12.4+) to apply a hardening file. Decommissioning needs a factory reset, and the device must finish rebooting because erasure happens during boot. | AXIS OS Hardening Guide | Axis | (as C6) | 2026-11 | 2026-12-04 | primary | high |
| C15 | VMS initial configuration order: check storage and archiving settings for each recording server, detect hardware, configure cameras, attach cameras to storage, enable devices, create rules (recording, PTZ patrols, notifications), add roles, assign users to roles, activate licences. | Initial configuration tasks list (XProtect 2022 R2) | Milestone Systems | https://doc.milestonesys.com/2022R2/en-US/standard_features/sf_mc/sf_mcnodes/sf_0optionsmenus/mc_initialconfigurationtasks.htm | 2022 | 2026-12-04 | primary | high |
| C16 | Milestone says a completed configuration checklist does not guarantee the system meets the organisation's needs, and recommends continuous monitoring and adjustment. | Initial configuration tasks list | Milestone (via search snippet) | (as C15) | 2022 | 2026-12-04 | primary | medium |
| C17 | Check that each camera records to its designated storage path and that retention matches requirements. Storage sizing depends on codec, resolution, frame rate and bitrate. XProtect treats a drive as full at 5 GB free, archives early, and deletes the oldest video when no archive is available. | 12 best practices for Milestone XProtect | Milestone Systems | https://www.milestonesys.com/articles/best-practices-milestone-xprotect/ | 2024-12-17 | 2026-12-04 | primary | high |
| C18 | Check DNS resolution of the core components, time synchronisation across all devices (evidential value), and firewall exceptions for streaming, alarms and authentication. Test live view, playback and alarms after firewall changes. | 12 best practices for Milestone XProtect | Milestone | (as C17) | 2024-12-17 | 2026-12-04 | primary | high |
| C19 | Review motion sensitivity per camera, with extra attention to outdoor and high-traffic scenes because of false recordings. Audit administrators (including the Windows Administrators group) and review roles. | 12 best practices for Milestone XProtect | Milestone | (as C17) | 2024-12-17 | 2026-12-04 | primary | high |
| C20 | Back up the VMS configuration after initial deployment, before updates and after major changes, and store backups away from the system. Apply current hotfixes. Train operators in live view, playback, export, search, alarms and health. Check that the alarm list opens the associated video. | 12 best practices for Milestone XProtect | Milestone | (as C17) | 2024-12-17 | 2026-12-04 | primary | high |
| C21 | Milestone's deployment guide covers preparing storage, checking access to remote storage (the service account needs full file access on NAS/SAN), NTFS only (not ReFS), no indexing or compression on video drives, and checking performance during a RAID 5/6 rebuild. | XProtect VMS Deployment Best Practice Guide (MCIT) | Milestone | https://download.milestonesys.com/MTSKB/KB000012496/XProtect-VMS-Deployment-Best-Practice-Guide-MCIT.pdf | n.d. | 2026-12-04 | primary | medium (search snippet only) |
| C22 | The UK Home Office/CAST CCTV test kit includes a 12-face identification test, a 9-segment registration plate legibility test, a colour rendition chart, and A3 versions of the legacy Rotakin pattern. It addresses compression, viewing resolution and variable bitrate, and results are meant to be understandable by non-technical people. | CAST resources for the crime prevention industry | UK Home Office / gov.uk | https://www.gov.uk/guidance/cast-resources-for-the-crime-prevention-industry | 2013, updated 2016-08-26 | 2026-12-04 | primary | high |
| C23 | Rotakin is a 1.6 m human-silhouette test target from the UK Police Scientific Development Branch, introduced in 1994. | The Rotakin conundrum / CCTV guide | IFSEC Global | https://www.ifsecglobal.com/video-surveillance/the-rotakin-conundrum/ | n.d. | 2026-12-04 | secondary | medium |
| C24 | Legacy PSDB screen-height criteria: identification with the target at 120% of screen height, recognition at 50%. CPNI perimeter guidance: the target must be at least 10% of screen height for a human operator to detect it. | Search snippets of a 2005 police document and CPNI "CCTV for CNI Perimeter" | various / CPNI | https://www.cpni.gov.uk/system/files/documents/bc/82/CCTV%20for%20CNI%20Perimeter.pdf | 2005 to 2010s | 2026-12-04 | mixed | low (not fetched, possibly superseded) |
| C25 | An APTA CCTV recommended practice includes a sample Rotakin test report form for system testing. | APTA IT-CCTV-RP-001-11 | APTA | https://www.apta.com/wp-content/uploads/Standards_Documents/APTA-IT-CCTV-RP-001-11.pdf | 2011 | 2026-12-04 | primary | low (not fetched) |
| C26 | NSI NCP 104 Issue 3 follows the stages of BS EN 62676-4 from survey through commissioning and handover to maintenance, but leaves out some requirements (system grading, some image quality testing). Compliance with NCP 104 therefore cannot be claimed as compliance with BS EN 62676-4:2015. | NCP 104 Issue 3 summit handout | NSI | https://www.nsi.org.uk/wp-content/uploads/2019/04/NCP-104-issue-3-Summit-Handout-Version-2019-PDF-29032019.pdf | 2019 | 2026-12-04 | primary | medium (search snippet, page timed out) |
| C27 | NSI audit marking tables deduct where the NSI certificate is not issued within one month of completion (NCP 104 Issue 2 table). The BS 8418:2021 marking table has "Commissioning" and "Handover & system documentation" sections and cites BS EN 62676-4:2015 clauses. | NSF 350.2 and NSF 331.4 marking tables | NSI | https://documents.nsi.org.uk/wp-content/uploads/2021/08/NSF-331.4-Marking-table-for-BS-8418-2021-CCTV-systems-Aug-2021.pdf | 2021 | 2026-12-04 | primary | medium (snippet, page timed out) |
| C28 | A PTZ preset is a stored pan/tilt/zoom position. A guard tour cycles through presets in a fixed or random order with set dwell times. Every camera has a home position. | AXIS P5676-LE / P3224-V user manuals | Axis (hosted on manualslib) | https://www.manualslib.com/manual/3236125/Axis-P5676-Le.html?page=31 | n.d. | 2026-12-04 | primary (third-party host) | medium |
| C29 | A PTZ returns to home after a configurable idle time, and a value of zero disables the return. | How to set PTZ control; PTZ Configuration | Uniview; Milesight | https://www.uniview.com/res/201905/30/20190530_1728640_How-to-set-PTZ-control_850816_168459_0.pdf | 2019 | 2026-12-04 | primary | medium |
| C30 | PTZ privacy masks vary. Some stay fixed to the scene through pan, tilt and zoom; on older designs the mask appears only when the camera points at the masked area. | PTZ Configuration (NVR manual); PTZ OSD manual | Milesight; Clinton Electronics | https://www.milesight.com/support/download/document-center/nvr-series/web/en/user-manual/ptz-configuration.html | n.d. / 2017 | 2026-12-04 | primary | medium |
| C31 | Perimeter analytics placement: minimum mounting height depends on detection distance (2.5 m for 20 m up to 6 m for 500 m). The image centre must be below the horizon and roll near zero. A standing person must be at least 5% of image height at the farthest detection distance (3.5% thermal) and no more than 60% at the nearest. At least 50 lux is recommended for artificial lighting. | AXIS Perimeter Defender | Axis | https://help.axis.com/en/axis-perimeter-defender | 2026-03 | 2026-12-04 | primary | high |
| C32 | Calibration: enter the walker's height, record one person walking a zigzag across the scene with a 1 to 2 s pause at each turn, check the precision indicator, then accept. Verify with the ground grid, the avatar size at different positions, and detection results. Test with a real intrusion walk and the "Test alarm" output. | AXIS Perimeter Defender | Axis | (as C31) | 2026-03 | 2026-12-04 | primary | high |
| C33 | Detection needs the person or vehicle fully visible in the zone for at least 3 s. The detection point is the feet for a person and the centre for a vehicle. False alarms are reduced with sensitivity, minimum presence time, zone placement on the ground below the horizon, insect/rain filters, target size filters, and by avoiding unneeded approach types. | AXIS Perimeter Defender (manual and help page) | Axis | (as C31) | 2026-03 | 2026-12-04 | primary | high |

## Proposed checklists

### 1. Fixed camera installation and aiming
When it applies: each fixed camera (bullet, dome, box, thermal) at installation. Who ticks it: installer.

1. Check the camera is at the position, height and orientation on the design drawing, and record the as-fitted height. Installation. High. Claims: C31 (general practice). VARIES: project.
2. Fit cable glands, seals and a drip loop so water runs off before the entry point, and leave no unsealed entries. Installation. Low (not evidenced this run; general practice). VARIES: manufacturer.
3. Check the mount is rigid: the image does not shake in live view in wind or when the structure is tapped. Installation. Low (not evidenced).
4. Aim the camera so the target area in the design fills the frame, roll is level, and the horizon is above the image centre where analytics will be used. Installation. High. C31.
5. Set focus at the distance of the target zone, check it again with IR on at night, and confirm no visible defocus shift between day and night. Installation / Testing. Low (day/night focus shift is not evidenced). VARIES: lens type.
6. Using the pixel counter overlay or design tool, confirm the pixel density at the target line meets the level in the operational requirement (for example 250 px/m "Characterize", or 500 px/m "Validate" under IEC 62676-4:2025). Testing. High. C2, C3, C4. VARIES: project (required level) and edition of the standard used (2014 DORI or 2025).
7. Record which edition and level the design states (DORI 2014 or the 2025 levels), since the identification thresholds differ (250 versus 500 px/m). Installation. Medium. C1, C2, C3. VARIES: project, country.
8. At night, check for IR reflection or bloom from the housing, eaves, walls or foliage close to the lens, and for IR hot-spotting. Testing. Low (not evidenced this run; C5 says the 2025 edition covers IR lighting). VARIES: site.
9. Check for strong backlight (sun, headlights, doorways) in the scene and enable or tune WDR so faces in the target zone stay visible. Configuration / Testing. Low (not evidenced).
10. Apply the privacy masks from the design (neighbouring windows, keypads) and confirm in live and recorded video that they cover the area. Configuration. Medium. C30 (PTZ), general practice. VARIES: country (data protection), project.
11. Label the camera and both cable ends with the design identifier. Installation. Low (not evidenced).
12. Take and save a reference snapshot of the final view, day and night, for the handover pack. Testing. Medium. C26, C27 (handover documentation exists; contents not verified).

### 2. Camera configuration and hardening
When it applies: each IP camera or encoder before handover. Who ticks it: commissioning technician.

1. Factory-reset the device before configuration (or confirm it is in default state). Configuration. High. C6.
2. Upgrade to current signed firmware on the manufacturer's long-term or active track, and record the version. Configuration. High. C6. VARIES: manufacturer.
3. Set a unique strong administrator password per device and record it in the customer's credential store (not on the device label). Configuration. High. C7.
4. Create a separate low-privilege account for the VMS and viewers, and confirm the VMS connects with it, not with admin. Configuration. High. C7.
5. Set a static IP or DHCP reservation per design and confirm DNS/hostname if used. Configuration. High. C8, C18.
6. Configure at least two NTP (or NTS) servers and the time zone, and confirm the camera clock matches the VMS within a few seconds. Configuration / Testing. High. C8, C18. VARIES: project (tolerance).
7. Enable HTTPS only, disable TLS 1.0/1.1, and install a CA-signed certificate where the project has a PKI. Configuration. High. C9. VARIES: project.
8. Where the network uses 802.1X, enrol the device certificate and confirm the port authorises (EAP-TLS). Configuration. High. C9. VARIES: project.
9. After the camera is added to the VMS, disable discovery protocols (UPnP, Bonjour, WS-Discovery), keeping LLDP/CDP where PoE negotiation needs it. Configuration. High. C10.
10. Disable SSH, FTP, Telnet, unused SD card, unused audio and unused ports. Disable the web interface if only the VMS is used. Configuration. High. C10. VARIES: firmware version, manufacturer.
11. Restrict access with the host firewall or IP filter to the VMS servers and management stations, then confirm that a non-authorised host cannot reach the web interface. Configuration / Testing. High. C11.
12. Confirm brute-force protection is on. Configuration. High. C11.
13. Enable the access log and remote syslog. Use SNMPv3 only if SNMP is used. Configuration. High. C12.
14. Enable encrypted streaming (SRTP/RTSPS) where the VMS supports it, and encrypt edge storage. Configuration. High. C12. VARIES: VMS.
15. Configure stream profiles (resolution, frame rate, codec, bitrate) and motion/event settings per design, and confirm the VMS uses the intended profile. Configuration. Medium. C17, C19. VARIES: project.
16. Confirm the device is not reachable from the internet and sits on the camera VLAN. Testing. High. C13.
17. Export the final device configuration and keep it with the handover records. Configuration. Medium. C14.

### 3. Image verification against the operational requirement (day/night)
When it applies: each camera with a stated operational requirement, at commissioning; repeat at night. Who ticks it: commissioning technician; designer at review.

1. Confirm each camera's operational requirement (purpose, target area, required level) is written in the design. Testing. Medium. C2, C26.
2. In daylight, place a test target (person, CAST face chart, plate chart, or Rotakin) at the far edge of the target zone and record it. Testing. High. C22, C23.
3. Play back the recording (not live view) at the resolution operators use, and score the target against the required level. Testing. High. C22 (compression and bitrate effects). VARIES: project.
4. Repeat at night under the site's actual lighting (IR or white light) and record the result separately. Testing. Medium. C5. VARIES: site.
5. Where the design uses screen-height criteria (legacy PSDB/CPNI), record the target's screen height percentage. Testing. Low. C24. VARIES: country, project.
6. Check colour rendition with a colour chart where the operational requirement needs colour. Testing. High. C22.
7. Check registration plate legibility where required, by day and night, at expected vehicle speed. Testing. Medium. C22. VARIES: project.
8. Record results per camera on a test report form with date, time, light conditions and pass/fail. Testing. Medium. C25, C27.
9. Note any camera that fails, with corrective action (re-aim, lens, lighting), and retest. Testing. Medium. C26.

### 4. Recorder / VMS commissioning
When it applies: each VMS or NVR installation. Who ticks it: commissioning technician.

1. Install a permanent licence and activate it. Configuration. High. C15.
2. Confirm DNS resolves all core server names correctly from clients. Testing. High. C18.
3. Configure recording server storage and archive paths and check access to remote storage (service account rights on NAS/SAN). Configuration. High. C15, C21.
4. Add each camera, confirm it records to its designated storage, and confirm camera names match the design. Configuration. High. C15, C17.
5. Set recording rules per design (continuous, motion or event, schedules, pre/post-event buffer). Configuration. Medium. C15. VARIES: project.
6. Tune motion sensitivity per camera and review outdoor cameras for false recordings. Configuration. High. C19.
7. Confirm the time source for servers and that camera, server and client times agree. Testing. High. C18.
8. Open the required firewall ports and test live view, playback and alarms from each client. Testing. High. C18.
9. Create roles per design, assign users, and audit admin membership (including OS admin groups). Configuration. High. C15, C19.
10. Configure alarms and notifications. Trigger a test alarm and confirm the alarm opens the right video. Testing. High. C20.
11. Export a clip and confirm it plays on a separate machine with the correct time stamp. Testing. Low (export test is not evidenced this run beyond C20 operator training). VARIES: VMS.
12. Configure health monitoring (disk, camera offline, recording stopped), simulate a camera disconnect, and confirm an alert arrives. Testing. Low (not evidenced).
13. Where failover recording servers are in the design, stop the primary and confirm recording continues. Testing. Low (mentioned only by reference, C20 gaps).
14. Apply current VMS hotfixes after checking compatibility. Configuration. High. C20.
15. Back up the VMS configuration and store the copy away from the system. Configuration. High. C20.
16. Train operators (live view, playback, export, search, alarms, health) and record attendance. Testing. High. C20.

### 5. Recording retention and storage check
When it applies: after the system has run long enough to fill to the retention period. Who ticks it: commissioning technician or maintenance.

1. Record the required retention days per camera from the design. Configuration. Medium. C17. VARIES: country (data protection law), project.
2. Check the storage sizing against the actual average bitrate per camera (codec, resolution, frame rate, motion). Testing. High. C17.
3. Confirm video drives use the file system the VMS supports, with indexing and compression off. Configuration. Medium. C21. VARIES: VMS.
4. Check RAID status is healthy and note rebuild performance where RAID 5/6 is used. Testing. Medium. C21. VARIES: manufacturer.
5. After the retention period has passed, confirm the oldest recording available equals or exceeds the required days for each camera. Testing. Medium. C17.
6. Confirm the deletion behaviour when storage fills (archive or delete oldest) is as intended, and that the near-full threshold is allowed for. Testing. High. C17.
7. Check recordings are not kept longer than the maximum the customer's policy allows. Testing. Low (not evidenced). VARIES: country.

### 6. PTZ camera commissioning
When it applies: each PTZ camera. Who ticks it: commissioning technician.

1. Create presets per design and confirm each one recalls the correct view and focus. Configuration. Medium. C28.
2. Set the home position and the idle-return time per design, and confirm the camera returns home after operator release. Configuration / Testing. Medium. C28, C29. VARIES: project.
3. Configure guard tours (order, dwell time) and run one full cycle. Configuration / Testing. Medium. C28, C15 (VMS rules for patrols).
4. Set pan/tilt limits where views must be excluded and confirm the camera cannot pass them. Configuration. Low (not evidenced).
5. Apply privacy masks and confirm they stay over the protected area through pan, tilt and zoom. Testing. Medium. C30. VARIES: manufacturer.
6. Control the PTZ from the VMS client and confirm priority and lockout between operators and tours. Testing. Low (VMS PTZ control referenced only, C15).
7. Where auto-tracking is used, calibrate with the fixed camera as the manufacturer requires and walk-test that tracking starts and ends at home. Testing. Medium. C31 (PTZ autotracking needs both cameras calibrated, per search). VARIES: manufacturer.
8. Check focus and image at full zoom on key presets, by day and night. Testing. Low (not evidenced).

### 7. Video analytics commissioning
When it applies: each camera running intrusion, line-crossing or perimeter analytics. Who ticks it: commissioning technician.

1. Check mounting height, tilt and roll meet the manufacturer's rules for the detection distance. Installation. High. C31. VARIES: manufacturer.
2. Confirm a person at the far detection distance fills at least the manufacturer's minimum image height, and at the near distance no more than the maximum. Testing. High. C31. VARIES: manufacturer.
3. Check lighting meets the manufacturer's minimum (or thermal contrast is adequate). Testing. High. C31.
4. Calibrate per manufacturer (for example a zigzag walk of a person of known height) and accept only when the precision indicator is good. Configuration. High. C32. VARIES: manufacturer.
5. Verify calibration: ground grid aligned, avatar size plausible across the scene. Testing. High. C32.
6. Draw detection zones on the ground below the horizon, and draw exclusion areas away from trees, roads and reflective surfaces. Configuration. High. C33.
7. Set the minimum presence time, sensitivity and filters (insects, rain, headlights, target size) per scene. Configuration. High. C33.
8. Walk-test each rule: a person walks into or across each zone at normal pace, from each approach direction in the design, by day and by night. Confirm an alarm each time and that the alarm appears in the VMS with video. Testing. High. C32, C33.
9. Use the manufacturer's test alarm function to confirm the output reaches the VMS or monitoring centre. Testing. High. C32.
10. Run a false-alarm review period, record nuisance alarms and their causes, tune, and retest. Testing. Low (the review period is not evidenced; the tuning options are, C33). VARIES: project, BS 8418 where monitored.
11. Where the system is remotely monitored and detector-activated (UK BS 8418), confirm the commissioning and handover items in the NSI marking table. Testing. Medium. C27. VARIES: country.

## Leads and gaps

- **Did not load:** NSI NCP 104 Issue 3 (both PDFs), the NSI BS 8418:2021 marking table (NSF 331.4), and the gov.uk BS EN 62676-4 summary PDF. They timed out or were blocked. These hold the UK commissioning, handover and certificate contents. Re-fetch them, or find the SSAIB code. What a commissioning certificate must contain is **not verified**.
- **Edition conflict:** IEC 62676-4:2025 replaces the DORI levels. Axis lists Discern (80 px/m) as LPDO and gives no 2014-to-2025 mapping. Secondary press maps identification to Validate (500 px/m). Checklists should take the level and edition from the design rather than hard-code numbers.
- **Rotakin and screen-height criteria** (120%/50%/10%) come from snippets of 2005 to 2010s documents and may be superseded by the 2016 CAST targets. The NPSA (former CPNI) "CCTV Operational Requirements" manual (Home Office 28/09) was not retrieved.
- **Not evidenced this run:** weatherproofing, cable glands and drip loops; IR reflection; WDR; PTZ limits; export testing; health alerting; failover testing; maximum retention. Leads: Bosch and Hanwha installation manuals, Genetec Security Center hardening guide, the Avigilon system design guide, and CISA guidance on IP cameras.
- **VMS sources** are Milestone only. Add Genetec (Security Center hardening, Archiver retention) to avoid vendor bias.
- **Analytics** sources are Axis Perimeter Defender only. No source found for a standard false-alarm review period.
