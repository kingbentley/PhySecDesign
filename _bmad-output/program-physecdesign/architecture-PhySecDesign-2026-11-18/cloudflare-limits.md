# Cloudflare limits used by the architecture

**Note for architecture 3.0.** D1, Workflows, Queues and scheduled triggers are no longer used: all records are in Durable Objects and jobs are driven by Durable Object alarms, so that the same build runs under Cloudflare's open-source runtime. Their rows below are kept for reference only. Experiment R6 has since confirmed the R2 multipart part size (at least 5 MiB, equal parts) and that Cloudflare's browser service renders PDFs; see [experiments/README.md](../../../experiments/README.md).

Read from Cloudflare's documentation on 2026-11-18; the pages showed last-updated dates between 14 October and 13 November 2026. The figures were transcribed from the pages, not copied verbatim, and Cloudflare changes them over time. Check the source page before relying on any figure for a commitment.

| Product | Figure | Why it matters here |
| --- | --- | --- |
| Workers | Request body limit 100 MB on Free and Pro domains, 200 MB on Business | A 100 MiB plan PDF is slightly larger, so uploads go in parts (AD-4). |
| Workers | Processor time per request: 10 ms on Free; 30 s by default and up to 5 min on Paid | The Paid plan is required. |
| Workers | 128 MB memory per instance | Files are streamed, never held whole; analysis and rendering stay in the browser. |
| Workers | Size of a Worker: 64 MiB uncompressed; 1 second to start. Read on 2026-12-27, after the rest of this table. | The server build holds the list of common passwords: about 1.14 MB in all (0.33 MB gzipped), and the list is made ready at its first use, not while the Worker starts (story 12.2). |
| Workers | Static asset files up to 25 MiB each | The built application and pdf.js resources fit. |
| Workers | Scheduled jobs: up to 15 min duration | The daily trigger only starts jobs; the work runs in Workflows. |
| Workers Paid | 5 US dollars a month minimum; includes 10 million requests and 30 million processor-milliseconds | Polling by two users stays well inside this. |
| Durable Objects | 10 GB of SQLite storage per object on Paid (1 GB on Free, per the page's FAQ) | Records and history per project, estimated near 300 MiB. |
| Durable Objects | Row, string or blob up to 8 MB | Snapshots are stored in R2, not in a row. |
| Durable Objects | Point-in-time recovery for 30 days | Extra protection beside the backup job. |
| Durable Objects | After a deployment, an object in use keeps running its previous code for up to 300 seconds by default ("deferred" code updates, since 30 October 2026); a deployment can ask for `immediate` instead. Read on 2026-11-19 and observed in experiment R11. | Updates deploy in `immediate` mode, and every call carries its version so that an object on other code refuses and restarts (AD-20). |
| Durable Objects Paid | 1 million requests a month included, then 0.15 US dollars per million | Sets the cost of polling. |
| D1 | 10 GB per database on Paid; Time Travel restore for 30 days | Used only for the small registry and backup catalogue. |
| R2 | Objects up to 5 TiB; single upload up to 5 GiB; multipart up to 10,000 parts | Holds every file, including a 10 GiB portable backup. |
| R2 | 10 GB-month free, then 0.015 US dollars per GB-month; no charge for downloads | An 8 GiB project plus backups costs cents a month. |
| Workflows | Up to 10,000 steps by default; 30 s processor time per step, configurable to 5 min; no limit on elapsed time per step | Backup, restore and portable-backup jobs. |
| Queues | 128 KB messages; 15 min consumer duration | Not used in this design; noted in case jobs need it. |

Not confirmed from the pages read:

- The minimum part size for R2 multipart uploads.
- Whether Cloudflare's browser service ("Browser Run") can print a page to PDF. It allows 200 concurrent browsers on Paid.
- Whether Workflows is described as generally available.

Sources:

- https://developers.cloudflare.com/workers/platform/limits/
- https://developers.cloudflare.com/workers/platform/pricing/
- https://developers.cloudflare.com/durable-objects/platform/limits/
- https://developers.cloudflare.com/durable-objects/api/sqlite-storage-api/
- https://developers.cloudflare.com/d1/platform/limits/
- https://developers.cloudflare.com/d1/reference/time-travel/
- https://developers.cloudflare.com/r2/platform/limits/
- https://developers.cloudflare.com/r2/pricing/
- https://developers.cloudflare.com/workflows/reference/limits/
- https://developers.cloudflare.com/queues/platform/limits/
- https://developers.cloudflare.com/browser-rendering/platform/limits/

## The checks for changes: prices, figures and a month (version 6 story 2.4, 2026-12-31)

Prices read on 2026-12-31 from Cloudflare's public documentation, through Context7 (no Cloudflare account was used): https://developers.cloudflare.com/durable-objects/platform/pricing/ and https://developers.cloudflare.com/durable-objects/concepts/durable-object-lifecycle/. Workers Paid requests are in the table above (read on 2026-11-18).

| Durable Objects, Workers Paid | Included each month | Then |
| --- | --- | --- |
| Requests | 1 million | 0.15 US dollars per million |
| Duration | 400,000 GB-s | 12.50 US dollars per million GB-s |
| SQLite rows read | 25 billion | 0.001 US dollars per million |
| SQLite rows written | 50 million | 1.00 US dollar per million |

Billable use is rounded up to the next whole million. Duration is billed while an object runs, or is idle and cannot hibernate; one that is idle and may hibernate is not billed, even before the runtime has hibernated it. 128 MB (0.128 GB) is counted for each object. What keeps an object from hibernating: a pending `setTimeout` or `setInterval`, unfinished input or output or `waitUntil`, an open outbound connection, the standard WebSocket API, a request still being processed.

**By reading the code** (`server/`): an object that answers a check has none of these between checks. A check writes nothing, sets no timer and opens no connection, and the app uses no WebSocket and no `waitUntil`. The only timers are the pause before a call to an object is sent again (`objects/call.ts`, in the caller, while its request is processed) and, in the installation's object, the time limit and the connection of an email while it is sent. Alarms are not in the list.

**Measured on the locally run server** (2026-12-31):

- A check calls 2 objects, the installation's gate and then the project's room (`server-tests/project-news.test.ts`).
- Rows by the store's own count: the installation reads 9, the room 5 with nothing new and 4 with one operation; none is written. A further operation in one answer adds about a row.
- From story 2.27 (2026-12-31) each item that a part names is asked for by its version: with nothing new the room reads 5 rows as before, with one operation on one item 5. A part of the smallest changes there can be (67 operations, 6,700 items, about 1 MB of the log) reads 6,770 rows and writes none. An item named more than once in a part is read once. A page asks for such a part only when it has that much to catch up on; the month's figures below do not change.
- A page left open and untouched made 19 checks in 60 seconds, about 1,140 an hour. That is about 1,200 an hour (one every 3 seconds), the cadence and not a maximum: a page that comes back into view, gets the focus or its network back checks at once, and an answer with more parts is followed by the next part at once.

**A month, an estimate.** Assumed: each person has one project page shown 6 hours a day on 21 days (126 hours), about 1,200 checks an hour, 14 rows read by each, every person in a project of their own for the duration of the worst case. The included amounts are the account's, so whatever else runs on the account shares them. Saves and other use of the app are not counted.

| | 2 people | 5 people |
| --- | --- | --- |
| Checks (Worker requests; 10 million included) | 302,400 | 756,000 |
| Durable Object requests (1 million included) | 604,800: nothing | 1,512,000: 0.15 US dollars |
| Rows read (25 billion included) | 4.2 million: nothing | 10.6 million: nothing |
| Duration, expected: objects hibernate between checks. Assumed 10 ms of running for each request, not measured | about 800 GB-s: nothing | about 1,900 GB-s: nothing |
| **Expected, beyond the plan** | **nothing** | **0.15 US dollars** |
| Duration, worst: every object awake all the while a page is shown, all people at the same hours (3 and 6 objects, 58,061 GB-s each) | 174,182 GB-s: nothing | 348,365 GB-s: nothing |
| **Worst at the same hours, beyond the plan** | **nothing** | **0.15 US dollars** |

The checks sent at once are not in the figures. The expected figure for five people stands while their Durable Object requests stay under 2 million in the month, 32 per cent more than the table's: about 2,300 further checks for each person on each working day. A change to another window and back adds one check at most, so this is not expected in any likely use; beyond it the month costs 0.15 US dollars more.

The worst case depends on the hours. The installation's object is one for everybody, so people at different hours keep it awake longer than any one of them. For five people, if it were awake more than about 11.3 hours a day on those 21 days, the duration would pass 400,000 GB-s (522,547 GB-s with it awake day and night), and by the rounding to a whole million the month would cost 12.50 US dollars more, 12.65 in all. For two people it stays included. This worst case needs objects that cannot hibernate, which the code gives no reason for; it has not been seen on Cloudflare, only a run there would show it.

## One floor in a reading (version 6 story 2.6, 2027-01-01)

A reading of a project answers the content of one floor, and a floor's items take at most 10,000,000 bytes of values as they are stored. Nothing here was run on Cloudflare; no Cloudflare account was used.

**Measured on the locally run server** (`site-studio/server-tests/floor-reading-measure.mjs`: the built Worker under `workerd` with its store on disk, on one computer with nothing between the page and the server). Each of two floors was filled through the change route until it refused more: 9,965 items (5,000 devices, 100 walls of 100 corners, 4,865 cable routes of 25 waypoints), 9,999,777 bytes.

| What | An Editor | A Viewer, whose answer is made over once more |
| --- | --- | --- |
| The reply | 11,321,524 bytes | 10,302,646 bytes |
| Until the reply began | 301 to 376 ms | 435 to 542 ms |
| Until it was whole | 330 to 404 ms | 450 to 556 ms |
| Rise of the process's peak memory, each of three readings | 21 to 45 MiB | 0 to 82 MiB |

- Four readings at once (two floors, each by both) rose the process's peak by 58 to 220 MiB, and all were answered within 2.2 s.
- With V8's old space held to 128 MiB for each isolate, and once to 32 MiB (`v8Flags` in a copy of the server's configuration), every step succeeded. With 8 MiB the process ended, so the setting was in force.
- A save on the full floor, refused or saved: 6 to 22 ms. The whole project of two full floors, floor by floor: under 1 s. A project of 250 empty floors: about 1 s, and 13.4 MB in all, as every reading answers the lists (about 54 kB here).
- Rows by the store's own count (`server-tests/project-floor-reading.test.ts`), a floor of 5,000 devices: a reading 15,011 rows (the devices counted, and the floor read); a save that makes the floor's items longer 5,012; a save that makes nothing longer 11. The devices of every floor are counted at each reading.

**What this says of the 128 MB** of an object or a Worker. Every step succeeded with V8's old space held to 128 MiB for each isolate, and once to 32 MiB. One reading raised the process's peak memory by up to 82 MiB: the object, the Worker and what had not yet been collected, together. What one isolate takes was not measured, and the platform's own accounting was not observed. With no limit set on the heap, four large readings at once on one project raised the process's peak by up to 220 MiB, and one reading alone by up to 82 MiB. Whether Cloudflare would restart an object at that moment is not known, and is to be seen in the run on Cloudflare (story 2.11). The limit of 10 MB stays.
