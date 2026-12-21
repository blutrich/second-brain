# Private GitHub snapshots

Use this for selected Markdown notes on GitHub. The starter repository contains software. Your notes go in a **different empty private repository you own**. Keep an independent backup of attachments and the rest of your vault.

- **github** lets another desktop pull new notes and appended text. Pull before each session and push afterward. Use one editor at a time. Manual edits to earlier paragraphs may require reconciliation.
- **both** uses [Obsidian Sync](obsidian-sync.md) for all cross-device changes. One desktop takes reviewed, one-way snapshots to GitHub. Use `obsidian` on other computers. Never pull into a live native Sync vault.

A private GitHub repo contains readable Markdown and previous revisions. Removing a file locally does not erase its remote history. The credential check catches some patterns only. Select content you are permitted to upload, including project names and links inside Home. GitHub uploads require a fresh review every time. No timer, Git plugin or Git checkout inside the vault is needed.

## First desktop

1. Check `git --version` (2.37+) and `gh --version`. Use `gh auth login --hostname github.com --web` if needed. The owner completes the browser flow. Verify `gh api user --jq .login`. Do not print authentication tokens.
2. Agree on a new name such as `my-private-notes`. After approval, use [gh repo create](https://cli.github.com/manual/gh_repo_create) with `gh repo create OWNER/NAME --private`, substituting the verified personal login and chosen name. Leave it empty. Verify `gh repo view OWNER/NAME --json nameWithOwner,visibility,isEmpty`. Stop for a different owner, existing content, a fork, or non-private visibility. To reuse an existing Second Brain snapshot, see restore below.
3. In [setup](../AGENTS.md), select the mode, repository and paths. Start small. Here is a configuration fragment.

```json
{
  "remote": "github",
  "github": "OWNER/NAME",
  "include": ["Daily Notes/", "Weekly Summaries/"]
}
```

Each path is an exact vault-relative Markdown file or a folder ending in `/`. Folders include future Markdown descendants. Hidden paths, symlinks, attachments, skill installations and machine settings are excluded. Choose additional files deliberately. For a self-contained wiki include both `Wiki/` and `Sources/`. Source text may be sensitive. If you only select a subset, some links in the restored copy may be missing. Keep your include list for other devices. Shrinking it below the files already on the remote stops sync. Use a new private repo to change that scope.

## Preview and upload

1. From the starter, run `node src/cli.js preview`. Inspect the exact destination, changed files and `replacements`. It fetches the remote without writing notes. Show the owner what changed. Do not send file contents to any extra service. Stop on unexpected names or private details. An empty list means no changes.
2. For any replacement, compare both versions first. Preserve other-device changes before proceeding. Review the specific replacements with the owner. A token prefixed with `replace-` authorizes replacement of those remote notes in the next revision. Cancel if unsure.
3. **Ask the owner to approve this upload.** Only after approval run `node src/cli.js push TOKEN`, substituting the exact `approval` value from preview. The tool verifies the repository owner, privacy and content again. If anything changed, review a fresh preview. Never force-push.
4. Check the returned `head` and repeat preview. Confirm the same remote head and no pending files. A failed verification requires a fresh check before a retry. Empty repositories with no selected notes stay empty.

The initial snapshot includes a `.second-brain` format marker. Only an empty repo or an existing snapshot on a single `main` branch is supported. The Git reader has a 64 MiB batch limit. This workflow suits small Markdown collections.

## Restore or add a desktop

For an existing native remote, [connect it directly](obsidian-sync.md). Use GitHub restore for GitHub-only devices or an independent recovery copy.

1. On the new machine open a clean starter and authenticate GitHub. Read `setup.example.json` and assemble settings using the same repo and include list. Use **a new empty destination** outside all other vaults. Local paths and installed tools can differ.
2. Pass the full settings JSON to `node src/cli.js restore --stdin` on standard input **before setup**. Confirm the listed files and inspect a known note. Restore does not activate the copy or change machine settings.
3. For a second GitHub-only machine, run setup with the new settings and open the folder as a vault. For disaster recovery, keep the copy separate until you compare it with existing notes.
4. In GitHub-only mode use `node src/cli.js pull` before editing. It creates missing notes and appends suffixes when the previous text matches. A divergent file stops the update. Save an independent copy of each side, restore into a fresh directory and reconcile with the owner. Never reset the vault. Verify with one harmless addition in each direction and compare the actual text.

If credentials fail, recheck the signed-in account and private repo access. Never put a token in a Git URL, note, settings file or chat.
