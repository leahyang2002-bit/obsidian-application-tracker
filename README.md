# Application Tracker for Obsidian

Keep a job search in one local `.jobs` file. Switch between a sortable table and a drag-and-drop board. Create a Markdown note only when a role deserves a closer look.

## Install on desktop

1. Download this repository using **Code → Download ZIP** and extract it.
2. In your vault, create `.obsidian/plugins/application-tracker/`. Copy **main.js**, **manifest.json** and **styles.css** directly into that folder.
3. Reload Obsidian and enable **Application Tracker** under **Settings → Community plugins**.
4. Run **Application Tracker: Open application tracker** from the command palette. The first run creates an empty `Tracker_Application.jobs` at the vault root. Click **New** to add a job.

To try it with fictional data, copy [example.jobs](example.jobs) into the vault and open it separately. The example links use example.org. The plugin targets Obsidian Desktop 1.8 or newer.

## Working with jobs

| Action | Gesture |
| --- | --- |
| Edit company or location | Click the cell. Press Enter to save or Esc to cancel. |
| Visit a posting | Click Position once. A short delay distinguishes a double-click. |
| Rename a position | Double-click Position. The URL stays intact. Right-click → Edit job to change the URL. |
| Update progress | Pick a status, select multiple rows for a batch update, or drag a card on Status Board. |
| Track submissions | Enter Date Applied separately. Submitted and This Week use that date, even after the status changes. |
| Prepare for an interview | Right-click → Create JD to start a note in Job Descriptions. |
| Review a mistake | Undo up to 15 edits in the current session. Undoing a JD link leaves the note intact. |

AIE and MLE are the two built-in tracks. The starting status 待筛选 means awaiting review. Other options are Saved, Applied, OA, Interview, Rejected, Offer and Closed. View preferences reset when the view closes.

Add this block to a dashboard for a Monday–Sunday submission summary. For a fixed range put two ISO dates separated by a space inside the block.

```application-summary
```

## Optional Excel import

Use Python 3.10+ with openpyxl installed. Close the tracker first. Run the script from the vault root with paths to the script and the workbooks. The active worksheet must begin with **Company, Position, URL, Location** or **公司、岗位、链接、地点** in that order.

```sh
python3 /path/to/import_jobs.py --aie ai.xlsx --mle ml.xlsx
```

Review the preview, then repeat with `--apply`. Use either flag alone or repeat it for several files. The importer matches normalized posting URLs, skips invalid links and conflicting employers or tracks, and preserves your dates, status, notes and JD links. Cross-platform duplicate postings may need manual review. Before replacing an existing file it saves a copy in `~/.application-tracker-backups/`.

## Privacy and development

Data is plain JSON in your vault. Keep it out of public repositories. Vault sync and backups can copy it to other devices. Opening a job link visits the external site. The plugin has no hosted backend. Avoid simultaneous edits on different devices.

Use Node.js 24 to run `node build.cjs` and `node test.cjs` from the repository root. Tests use the fictional example and a mock vault. The compiled plugin is included for manual installation.
