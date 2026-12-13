# Permaro · Local beta handoff

Updated 12 December 2026. The working folder is `~/Desktop/Permaro`. This build supports PDF and static Website projects. Nothing was deployed. “Public” below means accessible without a session on this Mac through a loopback URL. Do not expose or tunnel this server. Use non-sensitive samples.

## Run on this Mac

```sh
cd ~/Desktop/Permaro
./run.sh
```

If the server is running already, open [Projects](http://127.0.0.1:18765/) or the [homepage](http://127.0.0.1:18765/overview/). Signed-out visitors see the homepage at the root. Sign in with an existing account. Stop a foreground server with Control-C. Start it again with the same command. The launcher initializes the local environment and applies pending Django migrations. Use the exact host 127.0.0.1. Other local apps on that host share the cookie scope.

The installed environment uses Python 3.14, Django, Waitress and SQLite. To reinstall dependencies with an existing virtual environment, run `. ./env.sh` then `uv pip install -r requirements.txt`. For an invited account use `./run.sh member username`. Reset a password with `./run.sh changepassword username`. Both prompt locally. There is no public registration.

## Final judging freeze · 12 December 2026, 18:58 Chiang Mai

The last requested presentation updates are running locally. Leave this build untouched through judging. No deployment.

- The two homepage demos and the signed-in Quick Edit sample stay in the browser. **Review PDF** and the sample link open scrollable page images. Quick Edit opens a sample flyer. The samples no longer embed PDF binaries or save files. Real PDF review still requires the authorized download. The noninteractive tour illustrates this real action.
- Both demos and all four How it works steps, including the preview boxes, enlarge by 1.4% on mouse hover. Reduced motion disables this effect. About now shows the two editions of the community flyer, explains approval and publication separately and shows both supported formats.
- Changed templates/overview.html, templates/simulation.html, templates/walkthrough.html, templates/about.html, static/gate.js, static/walkthrough.js, static/release.css, releases/site.py, site-test.mjs and this handoff. No project, permission, public link or release logic changes.
- Django check and the full site-test.mjs run passed. See .local/final-hover.log for both hover checks, reduced motion, keyboard, demo resets and preview assertions. Zero browser download events during sample flows. Rechecked the running local About page and opening and closing the sample PDF at 390 and 1440 pixels in Chromium. No physical phone test. The real release suites below ran before these presentation-only updates.
- [About desktop](.local/about-all-1440.png) · [About mobile](.local/about-all-390.png) · [Sample reader](.local/reader-390.png)

## Judging copy pass · 18:53 Chiang Mai

This copy pass changed only the copy in templates/overview.html and templates/project.html plus this handoff. No deployment. The local server was restarted and the served homepage checked on 127.0.0.1:18765.

- The existing dual-format hero now says “The event moves to Sunday. The QR code is already printed. Update the PDF or website behind the same link, and publish only the version your team approved.” Both demos remain independent.
- The shared PDF and website draft panel shows “Approval required.” or “Approved, still private.” above the publish controls. It uses the actual draft and live numbers, for example “Publish v1 will make the link available.” or “Publish v2 will replace live v1 at the same link.” Reviewers without publish permission see the publisher handoff. The existing blocked-publish notice names the version that stayed live or says no version went live. No release, permission, link or storage logic changed.
- Final checks passed in local Chromium against test data. The site suite passed 7 groups including both demos and seven viewport widths. PDF passed 10 groups and website passed 9. The latter two suites included temporary in-memory assertions for first release, blocked v2, approved private v2 and successful v2 at 1440 and 390 pixels. The website kept Saturday live through blocking and approval, then showed Sunday in the viewer and a fresh anonymous tab at the unchanged URL. The PDF link retained the original bytes on blocked publication and served the approved replacement after publishing. Django system check passed. Mobile checks used browser emulation. The full separate preview suite was not rerun in this copy pass.
- Logs are .local/copy-site.log, .local/copy-pdf.log and .local/copy-web.log. [PDF approval](.local/copy-pdf-approved-1440.png) · [Website approval](.local/copy-web-approved-390.png) · [Blocked PDF](.local/copy-pdf-blocked-390.png) · [Published website](.local/copy-web-published-390.png)

## Judging walkthrough · 12 December 2026

[Homepage](http://127.0.0.1:18765/overview/) — **Only what you approve goes live.** Paper and browser share one gate. [Try Permaro](http://127.0.0.1:18765/overview/#demo) opens two independent browser samples without project writes or public links.

1. Stage the replacement PDF and open **Compare with live**. Page 3 exists only in the Sunday guide.
2. In the website sample, change the index.html heading to Sunday and save a private draft. The guided example limits the change to the day. The signed-in editor accepts source edits to index.html.
3. In each sample, try publishing before approval. Saturday stays live. Use **Review PDF** and close the in-page reader, or choose **Mark as reviewed** for the website. Approve v2 and check Sunday is still private. Publish v2 and check Sunday at the same sample link. Reset either sample to restart just that one.
4. The [four-step tour](http://127.0.0.1:18765/overview/#how) illustrates staging, review, approval and publication. The controls there are illustrations.

[Desktop](.local/homepage-desktop.png) · [Phone](.local/homepage-mobile.png) · [Both approved](.local/both-approved-1440.png) · [Tour](.local/homepage-desktop-preview.png) · [Projects](.local/directory-desktop.png)

## Projects, accounts and approvals

From Projects choose **New project**, select **PDF** or **Static website**, name it and click **Create project**. Type is fixed. Migration 0003 assigns PDF to existing projects. Each project has one permanent link and one current private draft. A new upload supersedes the draft and needs fresh review and approval. Copy link works before the first publication, but the link returns 404 until a version goes live.

Open the left menu with the menu button or move the pointer near the left edge. **Settings** contains the account picture and project approval rule. On the project directory, choose a project in Settings to open its rule. Photos are center-cropped from a JPG, PNG or WebP up to 5 MiB and stored as a 192 × 192 PNG in SQLite. **Sign out** is at the bottom of the menu.

| Role | Actions |
| --- | --- |
| Owner | Upload, edit live website source, review, approve, publish, manage team and approval rule |
| Editor | Upload, edit live website source, review, approve and publish |
| Reviewer | Inspect the draft, review and approve |
| Publisher | Publish an approved version and see the live version. No private preview or editing |

Owners can add registered users in **Settings → Team access**. Self-approval is allowed by default after review. **Require a different reviewer** prevents the uploader, including an owner, from approving that upload. Changing the rule logs the action, invalidates pending approval and requires review under the new rule. Approval alone never publishes. Anyone with the link can forward it. Approval verifies a version and makes no guarantee of correctness or safety.

### Project details and deletion

On Projects, hover over a row to preview the live website or PDF page 1 inline. Move away to collapse it. Tap the chevron or focus it and press Enter to toggle the preview manually. Click the project name to open the workspace. If nothing has been published, only members with review access see a draft preview. Open project enters the workspace. Escape closes the preview.

Only the owner can expand **Delete project**, type the exact name and choose **Delete permanently**. This removes the project, memberships, versions, reviews and history from the active database and retires the link. There is no in-app undo. Existing backups and copies already downloaded remain. If a project event occurred since the directory loaded, reload Projects and check again.

The follow-up run of `node website-test.mjs` passed all nine groups (.local/inline-test.log), including the [website preview](.local/details-web.png), [mobile PDF preview](.local/details-pdf-mobile.png), hover expansion and collapse, restricted draft access, keyboard navigation and deletion checks on a disposable website. GET, non-owner, wrong-name and stale requests failed as expected. Cancel kept the link accessible. Confirmed deletion returned 404 on the old project and public URLs. PDF deletion uses the same handler and was not separately exercised.

## PDF workflow

1. Select a readable, unencrypted PDF of at least one page, up to 10 MiB. Use a simple filename up to 120 characters including the extension. Try `samples/field-guide-v1.pdf` and **Upload PDF**.
2. Inspect the private preview. **Download for review** records review for the signed-in user and version. Open the downloaded PDF locally. The approving reviewer must complete this step. Click **Approve v1**. An owner, editor or publisher then clicks **Publish v1**. The link downloads the exact published bytes.
3. For real edits, change the PDF in an external editor and upload the revised file using **Stage an update** or **Replace private draft**. Try `samples/field-guide-v2.pdf`. **Compare with live** links the page controls. On phones switch sides while retaining the page. A missing page is labeled. Repeat download, approval and publication.
4. Find **Quick Edit Sample** in the sidebar or below the project list. Both the [guided walkthrough](http://127.0.0.1:18765/quick-edit/) and the [template editor](http://127.0.0.1:18765/design/quick-edit/#editor) use sample data only. The experimental PDF editing worker is unfinished and has no connected uploaded-PDF editor or save route. No production Studio workflow is included.

PDF previews are static page images from a sandboxed macOS PDFium worker. Expansion, zoom and comparison do not record review. The server checks membership, version and hash before and after rendering. Workers target 1500 pixels on the long edge, with 4 CPU seconds, 7 seconds elapsed, a sampled 384 MiB memory limit and two concurrent slots. Rendering can fail on unusual PDFs or other operating systems. Authorized downloads remain available.

## Static Website workflow

1. Choose a **folder** in Chrome, for example [website-v1](samples/website-v1/). Select the directory containing lowercase `index.html` directly at the root. Click **Upload website**. No ZIP upload, build step or server runtime is supported.
2. Use UTF-8 `.html` and `.css` with local `.png`, `.jpg`, `.jpeg`, `.gif` and `.webp` files. Limit uploads to 100 files, 10 MiB total, 1 MiB per HTML or CSS file, and 16 path components within 240 characters. Use simple relative names without hidden files or traversal. The renderer also limits repeated embedded styles and images to a 32 MiB budget. Missing entry pages and unsupported file types block the upload.
3. In **Private draft**, use the page selector to check the HTML pages. Inspect file paths under **Release details**. Click **Mark as reviewed** and **Approve vN**. The review receipt records the user's confirmation. It cannot prove they inspected every page. A publisher clicks **Publish vN**. Use **Open website** or **Copy link** for the stable, anonymous view.
4. **Live now → Edit website** opens the live `index.html` source with a rendered preview. Edit it and use **Preview changes** if needed. **Save as private draft** carries over every other file from live. An existing draft requires explicit replacement confirmation. A stale version or changed approval blocks saving. Keep a local copy of work before navigating away or submitting if teammates are editing. For other pages, CSS or assets, upload the entire updated folder. Repeat review, approval and publication.

### Rendering limits

The renderer builds a restricted static representation from the approved files. It embeds local stylesheets and images and resolves basic relative CSS image URLs. Choose pages with the selectors in the project. Published pages can link to other included HTML pages. Unsupported markup or attributes may disappear and complex CSS, imports, custom fonts and missing assets may look different. JavaScript files, SVG files, backend code and arbitrary file types are unsupported. Inline scripts, event handlers, external requests, active forms, embedded frames and build commands do not run. There is no remote fetch or general-purpose hosting.

The dashboard uses sandboxed frames. Server responses also carry a sandbox content security policy. Draft frames require current membership with review permission, exact version and SHA-256. Assets are embedded inside the protected representation. There is no public draft asset route. The public link serves the current live representation only.

## Repeatable HTML headline acceptance test

Use a new Website project with the default approval rule and `samples/website-v1`. Keep the copied URL unchanged. At each checkpoint read the rendered heading in the actual frames and open that same URL in a fresh signed-out tab. Results below are from local Chrome on 12 December 2026.

| Step | Private draft | Live now | Same anonymous link |
| --- | --- | --- | --- |
| Upload, mark reviewed, approve and publish v1 | None | Community Walk: Saturday | Community Walk: Saturday |
| Edit website, change only the h1 to “Community Walk: Sunday”, save as private draft | Sunday v2 | Saturday v1 | Saturday |
| Try Publish v2 without approval | Sunday v2, blocked | Saturday v1 | Saturday |
| Mark as reviewed and approve v2 | Sunday v2, approved | Saturday v1 | Saturday |
| Click Publish v2 | None | Sunday v2 | Sunday |

**Passed.** The publishing tab followed the normal publish redirect and displayed v2 with the Sunday heading without a manual refresh. Already-open tabs on other clients do not receive push updates. The test compared the stored draft contents against v1 with only the requested heading replaced, and checked that no signature or reviewer was inherited.

For the CSS test, create a second project, publish `samples/website-v1`, then upload and approve [website-v2](samples/website-v2/). Only `style.css` differs. The automated test changes the approved snapshot in the disposable database. Publishing is blocked and both live views retain the cream v1 background. Restoring the exact approved snapshot allows mint v2 to publish at the same URL. **Passed.** Adding, removing or renaming a file also blocked publication. Normal re-upload creates a new version needing its own approval. Never edit the real database to repeat the fault injection.

## Architecture and data

Django session authentication, CSRF and server-side membership guard project operations. Website snapshots are uncompressed ZIP bytes assembled in memory with sorted paths and fixed metadata. The app never extracts an uploaded archive. SHA-256 covers the full snapshot. The Ed25519 manifest binds the project token, kind, version, name, content digest, uploader, reviewer, rule and epoch. The PDF manifest retains its existing type identifier. Publication verifies the signature and bytes, then updates the published blob, checksum, version and release event in one SQLite transaction. Failed verification or a failed history write leaves the old link intact.

Data and keys are in ignored `.local/private`. Keep these private and never commit or serve them. Run `. ./env.sh` followed by `.venv/bin/python backup.py` from the project folder for a SQLite snapshot under `.local/backups/private`. Preserve the original keys separately for recovery. Superseded versions remain in SQLite with no public archive. The app does not encrypt its database at rest. The signer runs under the same service account. Local administrators and a compromised host are outside the trust model.

## Verification

Use local Chrome and Node. Run each suite separately with port 8766 free. They create and modify disposable data under `.local/test`. Expected logs include denied requests, an injected database failure and a deliberately rejected PDF preview. The regular server uses port 18765.

```sh
cd ~/Desktop/Permaro
. ./env.sh
./run.sh check
.venv/bin/python manage.py makemigrations --check --dry-run
node website-test.mjs
node test.mjs
node preview-test.mjs
node site-test.mjs
```

- **Website passed** — headline and CSS checks above, invalid folders, local pages and nested assets, script and external request blocking in the sample, mobile fit, stale and unauthorized saves, replacement confirmation, permission checks and separate reviewer approval.
- **PDF integration passed** — both approval modes, download-for-review prerequisite, verification failures, unchanged anonymous bytes, isolation, concurrent publication, history rollback, backup recovery and restart.
- **PDF preview passed** — desktop and emulated phone layouts, keyboard, touch, page controls, comparison, permission changes, stale previews, rendering failure and authorized download fallback.
- **Site passed** — responsive pages, reduced motion, keyboard, sign-in, profile, sidebar, independent PDF and static website demos, keyboard completion and resets in both directions, and the separate Quick Edit walkthrough. The samples and four-step HTML tour use sample data.
- **Django checks passed** with no pending model migrations. Earlier migration checks compared both existing PDF projects, versions, memberships, review receipts and events with the pre-migration backup. The existing live link returned identical PDF bytes.
- **Untested** — non-Chromium browser behavior, physical phones, production hosting, sustained load and independent security assessment. Do not expose this local beta to untrusted uploads. The current renderer supports a limited HTML and CSS subset.

[Editor](.local/web-editor.png) · [Approved draft and live page](.local/web-approved.png) · [Mobile draft](.local/web-approved-mobile.png) · [Published viewer](.local/web-published.png) · [Fresh anonymous tab](.local/web-public.png)

The 12 December redesign passed 45 groups across four suites. Logs are .local/judging-website-test.log (7), .local/judging-test.log (10), .local/judging-preview-test.log (21) and .local/judging-site-test.log (7). The preview test now opens Quick Edit from the sidebar and checks that the main project actions omit it. The sample projects belong to the test database. Select the sample folder in a new project to reproduce the demo on port 18765.

## Earlier design research



The earlier design review covered the official homepages at 1360 and 390 CSS pixels wide in Chrome. These are observations of those views, which may change with region or time.

- [Stripe](https://stripe.com/) paired a strong edge graphic with direct actions and shortened its opening message on mobile. Permaro keeps the copy concise at both sizes so the gate has room on phones.
- [Apple](https://www.apple.com/) used generous space around a product and a short set of actions. The gate has the opening section to itself, with both demos immediately after.
- [Vercel](https://vercel.com/) rearranged a recognizable central shape around its call to action. Permaro moves the illustration below the buttons on smaller screens to preserve a usable first view.
- [Linear](https://linear.app/) brought its workspace into the product story. Permaro shows a four-step HTML tour after the demos so the visitor can connect the result to the controls.
- [Figma](https://www.figma.com/) emphasized its main action on small screens and used layered artifacts to suggest the product. Permaro uses a document and a browser window with a single mint action leading to both demos. No third-party assets ship with the site.

## Earlier launch proposal, pending approval

Historical estimates only. Recheck costs and platform support before considering launch. A Linux host needs an equivalent tested PDF sandbox. Review the website isolation model, resource limits, content handling and abuse controls before accepting untrusted uploads.

- Start with one invited team on a single [DigitalOcean Basic Droplet](https://www.digitalocean.com/pricing/droplets) with 1 vCPU, 2 GiB and 50 GiB, estimated USD 12/month. [Weekly Droplet backups](https://www.digitalocean.com/pricing/backups) add 20%, giving USD 14.40/month before tax, domain, extra traffic, independent encrypted backups and any identity service charges. Confirm prices, region and budget before purchase. No account or resources created.
- Keep Django authentication invite-only. Provision unique accounts, add secure one-time onboarding and recovery, enforce MFA for operators, rate-limit authentication and uploads and document revocation. Establish retention, abuse response, storage limits, key rotation and a procedure for a leaked link. Review PDF parser isolation and resource limits before accepting untrusted uploads.
- Use a stable dedicated hostname and TLS. The inert nginx.conf.example needs real DNS, certificate paths and validation. On an approved host install only source and pinned runtime dependencies. Use a private service account, encrypted persistent storage, fresh production keys, a supervised loopback process and PERMARO_HTTPS_HOST set to the exact HTTPS hostname behind a TLS-only reverse proxy. Firewall 18765 and restrict management access. Redact download tokens from all logs. Keep URL paths and tokens stable across upgrades. Local links remain local. Do not migrate demo credentials or data.
- Use SQLite on local persistent disk with a single instance. Monitor disk, backup age, failed publication and latency. Consider private versioned object storage and PostgreSQL before multi-instance writes. Run `.venv/bin/python backup.py` daily. This writes an integrity-checked private snapshot under .local/backups/private. Encrypt and transfer off-host only after approval, retain 30 daily copies and escrow signing and verification keys separately. Aim for at most 24 hours of data loss. Rehearse clean-host recovery before launch. Stop writers, preserve the current directory, restore a consistent snapshot into an empty private directory with matching keys, rotate session secret, clear sessions, check integrity, verify an existing link and a pending signature before allowing traffic.
- Follow the [Django deployment checklist](https://docs.djangoproject.com/en/5.2/howto/deployment/checklist/). Local HTTP lacks HTTPS redirects, HSTS and secure cookies by design. The HTTPS profile has two remaining Django warnings for HSTS subdomains and preload. Decide after domain ownership and HTTPS coverage are confirmed. Validate proxy, TLS, backups, key recovery, authorization, upload limits, log privacy and the real anonymous path in approved staging. Test rollback with a pre-migration snapshot and previous application build. No hosted, load, penetration, malware or disaster-recovery certification. Get explicit approval before any external action.


## After judging only · review and recovery backlog

Planning notes only. Keep these out of the judging demo and public claims. Do not start development during judging.

### Changed since live

Show a private report on the review screen. Check review permission on each request. Bind the report to the exact live and draft snapshots, including version identifiers and fingerprints. Reject stale reports when either snapshot changes.

- For a static website, list added, removed and modified paths. Include readable line diffs of changed HTML and CSS. Display source as escaped text.
- For PDFs, add changed-page indicators to Compare with live. Flag unmatched pages. Explain that visual comparison can miss text changes.
- Verify reviewer access, denial for unauthorized users and stale comparisons after a new upload or publish.

### Owner-only logged rollback

Let the owner preview a previously approved release and show “Restore vN → replaces live vM at the same link.” Recheck ownership, the saved release’s integrity, the expected current live version and the current approval policy on the server. Require fresh review and approval whenever the old approval cannot be relied on. Keep the current release live until verification and restoration succeed.

Record the actor, time, previous live version, restored version and outcome in history. Test a successful restore at the same URL, unauthorized attempts and a failed restore that leaves the current live content unchanged. Verify the fresh-approval path after a policy change.

## Post-hackathon milestone: edit and redeploy in Permaro

Planned only. Not part of the 12 December hackathon build or judging.

- Website projects: expand the current index.html editor so authorized editors can update other pages and CSS, and replace supported assets, directly in Permaro.
- PDF and file projects: let authorized editors modify supported uploaded files in Permaro, starting with editable PDFs. Define other file formats separately; do not imply all files are editable.
- Save changes as a new private version. Review and approve the exact edited file or website bundle, then redeploy it directly from Permaro to the same live site or download link. Editing or approval alone must never change what is live. A blocked publish leaves the previous release intact.

Acceptance: edit a website and an uploaded PDF inside Permaro, preview both drafts, verify both old links are unchanged until approval and publication, then confirm those same links serve the approved revisions without downloading and re-uploading.
