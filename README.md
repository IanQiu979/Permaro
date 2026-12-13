# Permaro

**Review a private draft. Approve the exact version. Publish it at the same link.**

Permaro is an approval-based publishing app for PDFs and static websites. It lets a small team prepare an update without changing what readers see. The new version goes live only when an authorized person publishes the exact content that was approved. If the publish check fails, the previous version stays live.

I built Permaro during a solo hackathon to answer a simple question: **how can a team update something it has already shared without accidentally publishing the wrong version?**

> **Project status:** Local hackathon beta. The app runs on your own computer. It has not been deployed publicly or independently security-audited. Use sample files and keep the server on localhost.

## The problem

Imagine you printed posters with a QR code for a community walk. The event moves from Saturday to Sunday, but the posters are already out. You need to correct the PDF guide or the event website without changing the QR code. You also want someone to check the new version before readers see it.

With Permaro, you stage the Sunday update privately. The QR code still leads to Saturday while the team reviews and approves the draft. When an authorized person clicks **Publish**, the same link switches to Sunday. If someone tries to publish without a valid approval for that exact version, the link keeps serving Saturday.

## How a release works

| Step | What the team does | What a visitor sees |
| --- | --- | --- |
| Stage | Upload a new PDF or static site folder as a private draft. | The previous release, if there is one. |
| Review | Open the draft and compare it with what is live. | No change. |
| Approve | An eligible reviewer approves that exact version. | No change. The approved draft is still private. |
| Publish | An authorized publisher requests publication. The server verifies the approval and the content. | The new version at the same link, only if the checks pass. |

Each project has one draft in progress and one stable link. Replacing the draft creates a new version that needs its own review and approval. Before the first successful publish, the link has nothing to serve. After publication, anyone who can reach the server and has the link can open it without signing in. The link is not a privacy control and can be forwarded.

## Run it locally

The documented setup was tested on macOS. You’ll need Python 3, [uv](https://docs.astral.sh/uv/), and a browser. Use Chrome for the website-folder workflow and browser tests. The hackathon build used Python 3.14.

From the repository folder:

```sh
./run.sh member owner
./run.sh member reviewer
./run.sh
```

The first two commands create local accounts and prompt for passwords. The first run creates a virtual environment, installs the pinned Python dependencies, and applies database migrations. There’s no public sign-up. If you only want to try the homepage demos, you can skip creating accounts and run `./run.sh` directly.

Open [Permaro](http://127.0.0.1:18765/) or go straight to the [homepage demos](http://127.0.0.1:18765/overview/). Use the exact host `127.0.0.1`. Press **Control-C** in Terminal to stop the server. The demo URLs work on the computer running Permaro; they aren’t internet links.

### Try the PDF workflow

1. Sign in as the owner. From **Projects**, create a **PDF** project.
2. Upload [samples/field-guide-v1.pdf](samples/field-guide-v1.pdf). It starts as a private draft.
3. Choose **Download for review** and open the downloaded PDF. This action records that you requested the review copy; simply looking at the inline preview does not count as review.
4. Approve and publish the first version. Copy the live link and open it in a separate browser window.
5. Stage [samples/field-guide-v2.pdf](samples/field-guide-v2.pdf). Use **Compare with live** to inspect the two versions. Try publishing without approval and confirm that the link still serves the first PDF.
6. Download the new review copy, approve it, and check the same link again. It should still serve version 1. Publish version 2, then reopen the link to see the replacement.

Permaro accepts readable, unencrypted PDFs up to **10 MiB**. To edit a real PDF, use an external editor and upload the revised file. **Quick Edit Sample** is a separate demo, not an editor for uploaded PDFs. If the macOS page renderer cannot preview a file, authorized users can still download the review copy.

### Try the static website workflow

1. Create a **Static website** project. Upload the [samples/website-v1](samples/website-v1/) folder itself, with `index.html` at the folder root.
2. Preview the pages in the draft, choose **Mark as reviewed**, approve the draft, and publish it. Open the live link in a separate window.
3. Under **Live now**, choose **Edit website**. Change the heading in `index.html`, preview your change, and **Save as private draft**. Saving carries over the other files from the live site; it does not update the live link.
4. Try publishing before approval. Confirm that the original heading stays live. Mark the new draft as reviewed and approve it, then check the old heading is still live. Publish and reopen the same link to see the new heading.

The built-in editor only changes the root `index.html`. To update another page, stylesheet, or image, upload the full updated folder. The upload supports UTF-8 HTML and CSS plus local PNG, JPEG, GIF, and WebP assets. Limits are **100 files**, **10 MiB total**, and **1 MiB per HTML or CSS file**.

Permaro renders a restricted version of the site. It doesn’t execute uploaded JavaScript or server code, fetch external resources, accept ZIP uploads, or build frameworks. Some HTML and CSS may display differently than on a general-purpose web host.

## Who can approve and publish?

| Project role | What they can do |
| --- | --- |
| Owner | Manage members and approval rules; upload, edit, review, approve, and publish. |
| Editor | Upload, edit the live site’s root HTML into a draft, review, approve, and publish. |
| Reviewer | Inspect private drafts, record a review, and approve. Cannot publish. |
| Publisher | Publish an approved draft and see live content. Cannot inspect the private draft. |

**Self-approval is on by default.** A person working alone can review and approve their own upload. For a two-person workflow, the owner adds another local account in **Settings → Team access** and turns on **Require a different reviewer**. With that rule enabled, even an owner cannot approve their own upload. Changing the approval rule invalidates a pending approval.

## What the release gate verifies

Permaro uses a **SHA-256 fingerprint** of the actual content, so a filename is not proof that two versions are identical. For a PDF, the fingerprint covers the PDF bytes. For a website, it covers a deterministic snapshot of every included path and file. A changed stylesheet or a renamed file changes the snapshot.

After review, the backend signs a release record with **Ed25519**. The signed record ties the fingerprint to a specific project and version, along with the reviewer and approval rule. When someone clicks Publish, the backend checks their permissions, verifies the signature, and compares the candidate’s actual fingerprint with the approved one. The live version and its history entry update together in a SQLite transaction. A failed check leaves the previous release alone.

Release history records actions such as reviews, approvals, and publish attempts. This helps answer **who approved this version, what went live, and why an update was blocked**.

**Scope of the security check:** Permaro verifies that the content going live matches the approved version. It doesn’t verify that someone read every page, that the material is accurate, or that a PDF is free of malware. Local signing keys and the database are trusted by the app. This prototype is not designed to accept untrusted public uploads.

## Repository guide

| Path | Purpose |
| --- | --- |
| [run.sh](run.sh) | Local setup, account commands, and server startup. |
| [releases/](releases/) | Project permissions, approval and signing logic, PDF previews, and website handling. |
| [templates/](templates/) and [static/](static/) | Django pages, styling, and browser interactions. |
| [samples/](samples/) | Non-sensitive example PDFs and websites. |
| [HANDOFF.md](HANDOFF.md) | Detailed setup notes, test evidence, and roadmap. |

The app uses **Django**, **SQLite**, and **Waitress**. Local databases, uploads, signing keys, and backups belong under the ignored `.local/` directory. Don’t commit this directory or expose it through a web server.

## Run the checks

For the browser suites, install Node.js, have local Chrome available, and leave port **8766** free. Run the suites one at a time. They use separate, disposable data rather than your normal projects.

```sh
./run.sh check
npm ci
node website-test.mjs
node test.mjs
node preview-test.mjs
node site-test.mjs
```

The hackathon checks covered approval rules, private draft access, a blocked replacement keeping the old release live, and the approved replacement becoming available at the same link after publication. The homepage demos are browser simulations; use the signed-in workflows above to exercise the real backend.

## What I’d build next

- **Better comparisons:** Show which website files and PDF pages changed since the live version.
- **Rollback:** Let an owner restore a previously published release and record it in history. Leaving the old release alone after a failed check is already supported; restoring one after a successful publish is not.
- **Edit and republish:** Extend website editing beyond `index.html` and add editing for supported uploaded PDFs. Edited content would still become a private draft and need a fresh approval.
- **A hosted beta:** Test the workflow with real two-person teams and verify production HTTPS, account recovery, upload isolation, signing-key protection, and backup recovery before accepting real customer files.

Built by Ian during a solo hackathon.
