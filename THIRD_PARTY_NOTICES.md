# Third-party notices

The root MIT license applies to original PhySecDesign code and documentation. It does not relicense third-party software, map data or imagery, trademarks, or linked reference material. Product references do not imply affiliation or endorsement.

## Software dependencies

Versions are recorded in `site-studio/package-lock.json`. The licenses below are the ones each package's own files declare. Their license and copyright notices remain applicable.

### In the built application

| Package | Declared license | Upstream |
| --- | --- | --- |
| `react`, `react-dom` | MIT | https://github.com/facebook/react |
| `scheduler` (used by `react-dom`) | MIT | https://github.com/facebook/react |
| `@phosphor-icons/react` | MIT | https://github.com/phosphor-icons/react |
| `leaflet` | BSD-2-Clause | https://github.com/Leaflet/Leaflet |
| `pdfjs-dist` | Apache-2.0 | https://github.com/mozilla/pdf.js |
| `qrcode-generator` | MIT | https://github.com/kazuhikoarase/qrcode-generator |
| `zod` | MIT | https://github.com/colinhacks/zod |

The PDF.js preparation script (`site-studio/scripts/copy-pdf-assets.mjs`) copies its LICENSE and its resource folders into the built application, each folder with the license files of what it holds: the character maps (`cmaps/LICENSE`, Adobe), the standard fonts (`LICENSE_FOXIT` and `LICENSE_LIBERATION`), the color profile (`iccs/LICENSE`, CC0 1.0) and the image decoders and script engine (`wasm/LICENSE_*`: JBIG2 from PDFium, OpenJPEG, qcms and QuickJS, each with Mozilla's for its build).

### Used only to develop, build, test and deploy

None of these packages' code is in the built application, apart from the small loading helpers that the build tool writes into it. `workerd` is also the program that runs a self-hosted server.

| Package | Declared license | Upstream |
| --- | --- | --- |
| `@axe-core/playwright` | MPL-2.0 | https://github.com/dequelabs/axe-core-npm |
| `@cloudflare/vite-plugin` | MIT | https://github.com/cloudflare/workers-sdk |
| `@cloudflare/vitest-plugin` | MIT | https://github.com/cloudflare/workers-sdk |
| `@cloudflare/workers-types` | MIT OR Apache-2.0 | https://github.com/cloudflare/workerd |
| `@playwright/test` | Apache-2.0 | https://github.com/microsoft/playwright |
| `@vitejs/plugin-react` | MIT | https://github.com/vitejs/vite-plugin-react |
| `jsqr` | Apache-2.0 | https://github.com/cozmo/jsQR |
| `playwright-core` | Apache-2.0 | https://github.com/microsoft/playwright |
| `typescript` | Apache-2.0 | https://github.com/microsoft/TypeScript |
| `vite` | MIT | https://github.com/vitejs/vite |
| `vitest` | MIT | https://github.com/vitest-dev/vitest |
| `workerd` | Apache-2.0 | https://github.com/cloudflare/workerd |
| `wrangler` | MIT OR Apache-2.0 | https://github.com/cloudflare/workers-sdk |

The lockfile also records transitive packages, almost all of these tools' own; it gives each one's declared license. These tables are an inventory, not a substitute for the upstream license texts and required notices. Before distributing a compiled build or bundled dependencies, retain the applicable copyright, license, attribution, and NOTICE files, including notices for bundled fonts and other assets.

BMAD framework code and generated skills are not included in this repository. Separately installed BMAD components retain their upstream terms.

## List of common passwords

`site-studio/server/auth/common-passwords.txt` is in the server build, never in a file sent to the browser. The server refuses its entries as new passwords. `site-studio/scripts/make-common-passwords.mjs` made it from `Passwords/Common-Credentials/xato-net-10-million-passwords-1000000.txt` of [SecLists](https://github.com/danielmiessler/SecLists), release 2026.2, commit `145f1f45ba7bc5fd6b3966d3a79bf95654deb20e`: its entries of 12 to 128 characters, in small letters, without repeats, up to line 755,994. What follows that line, the source's last, least frequent group, cut off in the middle, is not used. Left out are entries with "@", web addresses, payment card numbers, and two runs of letters joined by one "." or "_" (the shape of a person's name or user name). These rules find shapes only, so an entry can still be personal. The passwords of that file were collected by Mark Burnett. Some are offensive.

SecLists is under the MIT License:

> Copyright (c) 2018 Daniel Miessler
>
> Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:
>
> The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.
>
> THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.

## Maps and reference material

- OpenStreetMap data is credited to OpenStreetMap contributors and is subject to its [copyright and license terms](https://www.openstreetmap.org/copyright). Tile services have separate [usage requirements](https://operations.osmfoundation.org/policies/tiles/).
- Satellite imagery is obtained from USGS services. Consult the [USGS reuse guidance](https://www.usgs.gov/faqs/what-are-terms-uselicensing-map-services-and-data-national-map) and the specific dataset metadata for attribution and any restrictions.
- Optional Google Maps use is governed by [Google Maps Platform terms](https://cloud.google.com/maps-platform/terms). The project license does not grant rights to Google imagery or remove API configuration requirements.
- QA captures may include third-party maps. Map content retains its original terms and attribution, independent of the project's MIT license. Do not remove provider attribution when reusing those captures.
- External product references are linked in [`design-references/README.md`](design-references/README.md). Their screenshots and marketing imagery are not included in the public repository.
- The demonstration site drawings are fictional. No licensed PSP reference collection or standards text is included or licensed by this project.
