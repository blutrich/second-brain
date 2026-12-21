# Second Brain

Turn a local Obsidian folder into a record of your work and a wiki you can ask questions. Start with Claude Code or Codex. Choose what to remember, where to sync and whether you want a coach.

## Give this to your coding agent

1. Download and unzip this starter, or clone the repo if you have access. Open **the folder containing this README** in Claude Code or Codex on your computer.
2. Paste this message.

> Read AGENTS.md and set up my Second Brain. Ask me one question at a time. Do the setup and checks for me. Let me choose what goes into my vault, create my Markdown files from my answers and guide me through any sign-ins. Show me a working example before we finish.

3. Open the folder your agent gives you in Obsidian. Start at **Home**. Keep this starter folder in place so the installed skills can find it.

The starter has no access to anyone else's notes, accounts or agents. Your answers go into a local settings file and your own vault. No account is needed for a local vault. The coding agent you choose may process what you share with it.

## What you can ask next

| Say this | What happens |
| --- | --- |
| “Capture what we decided in this session.” | Adds a short entry to today's note. |
| “Sync my work this week.” | Reads your selected Git projects, updates dated notes and links each project to its history. |
| “Add this article to my wiki and connect it to what I know.” | Preserves the source, writes a summary, updates topic pages and cites the source. |
| “What do my notes say about this? Show me the evidence.” | Searches the wiki, cites notes and offers to save the answer. |
| “Lint my vault.” | Reports broken links, missing citations, stale pages and open conflicts. |
| “Make me a role for reviewing my drafts.” | Asks how you want feedback and creates your own role note. |
| “Coach me on one goal.” | Starts an optional, user-led check-in. |

## Choose where notes go

| Choice | How it works |
| --- | --- |
| Local | Everything starts in your chosen folder. You can add a remote later. |
| [Obsidian Sync](docs/obsidian-sync.md) | Use your own Sync subscription for automatic desktop and phone updates. |
| [Private GitHub](docs/github.md) | Review selected Markdown files before pushing. Pull additions on another computer. |
| Both | Obsidian Sync moves changes between devices. One desktop sends reviewed snapshots to your own private GitHub repo. |

**Keep this repo separate from your vault.** Never push notes to the starter. Native Sync may upload files in the chosen vault as soon as they are written. GitHub receives only the Markdown paths you select. Neither replaces an independent backup.

## Run it yourself

Use Node.js 20+ and a local terminal in this folder. No package installation or extra AI key is needed. Git 2.37+ is required for project tracking and tests. GitHub mode also uses the GitHub CLI.

```sh
npm run setup
node src/cli.js doctor
node src/cli.js sync
node src/cli.js lint
```

For an existing remote, follow its guide **before** setup. The wizard configures local files. It cannot sign in, buy a subscription or connect a device. The [agent setup guide](AGENTS.md) covers the whole process, including how to change settings. See [wiki and lint](docs/wiki.md), [optional coaching](docs/coach.md) and [GitHub recovery](docs/github.md).

For maintainers, `npm run lint` checks JavaScript syntax and whitespace. `npm test` runs isolated fixtures with Git and a POSIX shell. `npm run lint:vault` checks your actual configured Markdown.
