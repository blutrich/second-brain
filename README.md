# Second Brain

Ever finish a long conversation with a clear decision, then spend twenty minutes the next day trying to find it? Second Brain gives you a place to save **what you decided, why, and what to do next**. You can come back a week later and ask your agent to show you the original note.

You talk to **Claude Code or Codex**. The agent keeps notes in **Obsidian**, where you can read, edit and link them yourself. A *vault* is simply the folder that holds those notes. Each `.md` file is a plain-text note.

**New here?** Start with [setup](#set-up-with-your-agent) and [save one decision](#save-one-decision). You can ignore the technical section.

**Already set up?** Jump to [the routine](#a-routine-you-can-keep), [the wiki](#build-a-wiki-you-can-question), [sync](#choose-how-your-notes-travel) or [troubleshooting](#when-something-goes-wrong).

## Set up with your agent

You need a computer with [Obsidian](https://obsidian.md/download) and either Claude Code or Codex available locally. The agent can check the other requirements and help install anything missing. You can do the whole walkthrough in conversation.

### 1. Open the starter

If someone sent you a ZIP, unzip it and put the extracted folder somewhere you plan to keep it. If you have GitHub access, you can also use **Code → Download ZIP** or clone the repository.

Open the folder containing `README.md`, `AGENTS.md` and `src` as a project in your coding agent. Choose a local session on this computer. A cloud session with a copy of the starter cannot reach your local notes.

### 2. Paste this message

> Read AGENTS.md and set up my Second Brain on this computer. Ask me one question at a time, explain my options in plain language and do the technical steps for me. Create my notes from my answers. Ask before connecting accounts or uploading files. Help me save one real decision, find it again and choose a routine I can keep.

**If you already have notes on another device**, tell the agent before it creates anything. Ask it to help back up the existing vault and check which copy is current. For an existing Obsidian remote, download it first into a fresh folder. For an existing GitHub snapshot, follow [restore](docs/github.md#restore-or-add-a-desktop) first.

### 3. Make a few choices

If you're starting from scratch, this is a good first setup. You can change it later.

| When the agent asks about… | A simple answer |
| --- | --- |
| What you want to remember | “Decisions, promises I made and the next thing to do.” |
| Where to keep notes | “Create a new vault called Second Brain in my home folder.” |
| Devices | “Start on this computer.” If you need your phone today, see [sync options](#choose-how-your-notes-travel). |
| Which tool to use | “Install the skill for the agent I'm using now.” A skill is a set of instructions the agent can reuse. |
| Projects and accounts | “Skip these for now.” You can capture conversations without connecting anything. |
| Custom helpers and coaching | “Let me try the daily notes first.” Both are optional. |

Review the folder and file list the agent shows you. Sign in directly in the relevant app. Keep passwords, verification codes and encryption keys out of the chat and notes.

### 4. Open the right folder in Obsidian

There are two folders. They serve different purposes.

| Folder | Where to open it | What belongs there |
| --- | --- | --- |
| The starter you downloaded | Claude Code or Codex | Instructions and tools. Keep it in place so the installed skills can find it. |
| The vault your agent created or confirmed | Obsidian | Your notes, starting with `Home.md`. This folder stays separate from the starter. |

In Obsidian, choose **Open folder as vault** and select the exact path the agent gives you. If another vault is already open, use the [vault switcher](https://help.obsidian.md/manage-vaults) at the bottom left and choose **Manage vaults**. If you already opened this vault during remote setup, go straight to **Home**.

Open today's date from **Home**, then follow **This week**. The weekly note uses Monday's date, even if you start on a Thursday. Empty sections are normal on day one.

## Save one decision

Return to the same agent conversation. Try this with a decision you actually made.

> What did I decide during setup, why did I choose it, and what's my next step? Use only this conversation. Show me one sentence, wait for my approval, then capture it in today's note and tell me where to find it.

An example of a useful entry might be **“I chose local notes so I can try this privately for a week. On Friday I'll decide whether I need phone sync.”**

Open the daily note and check the wording. Then start a **new chat** in the same project and ask the agent to retrieve it.

> Read only today's daily note in my Second Brain. What did I decide about sync? Link me to the note. If it isn't there, tell me.

Use the subject of your own decision if it was different. If the new chat can point to the sentence you just saw in Obsidian, you've tested both saving and retrieval. You can stop here for your first day.

## A routine you can keep

Start with **one capture at the end of each workday and one review on your last workday of the week**. Add the other steps when you find them useful. The times below are suggestions.

### Morning · 2 minutes

Before reading new messages, pick up the thread from your last workday. If you use another device, [bring your notes up to date](#choose-how-your-notes-travel) first.

> Read my most recent daily note and this week's summary. What did I leave unfinished? Suggest one first step I could finish this morning. Link to the evidence and keep the plan in chat.

### After a decision · 30 seconds

While the reason is still fresh, use the conversation where the decision happened.

> Capture the decision we just made, the reason and the next action in today's note. Leave out the discussion and any sensitive details. Use this chat only.

If the decision happened away from your computer, type one sentence directly in Obsidian. You don't have to run the agent for every note.

### End of day · 3 minutes

> Help me close out today. Ask what changed, what I'm waiting for and what I should do first tomorrow. Check today's note for repeats. Show me three short lines and save the ones I approve.

If you track coding projects, you can add **“Sync today's work from my selected projects first. Skip messages and email.”** The agent can collect Git activity. You supply the reason a change mattered.

### Last workday · 10 minutes

> Review this week's summary and the daily notes it links to. Show me what I finished, what is still open and one thing worth doing next week. Cite the dates. Let me correct it, then save the approved highlights to this week's summary.

A saved weekly highlight appears in today's note and the current week's summary. If you're catching up on a previous week, give the dates and ask for a draft in chat first. Leave gaps where the evidence is missing.

### Once a month · 5 minutes

Look back before tidying up. “Read this month's weekly summaries. What kept coming up, and what should I stop carrying over? Show me the dates.” Then check the health of the notes themselves.

> Run a read-only lint check across my vault. Give me counts first, then the three issues most worth fixing. Explain each one in plain language. Wait for me before changing anything.

*Lint* means checking the notes for problems such as broken links, missing source summaries, conflicting claims and old project entries. A note with no incoming links can be perfectly useful. You decide what to fix. See [how the checks work](docs/wiki.md#3-lint-and-review).

### Make the routine yours

> Ask me when my workweek ends and which habit I'd actually keep. Draft a short “My routine” note in my language with the prompts I chose. Show it to me before saving it and linking it from Home.

**Nothing in this starter runs on a timer.** The routine is a suggestion. If a reminder would help, start with one reminder at the end of your last workday. You can use a calendar or ask your agent to help you set up a local scheduled task.

<details>
<summary>Optional reminder you can give a desktop scheduler</summary>

Try the prompt manually before scheduling it. Choose the day, local time and time zone yourself.

> Remind me to do my Second Brain weekly review. Ask what I finished, what I learned and what can wait. Display the questions only. Do not open notes, scan accounts, write files or upload anything.

For scheduled work that needs local files, check the [Codex desktop scheduling guide](https://developers.openai.com/codex/app/automations/) or [Claude Code scheduling options](https://code.claude.com/docs/en/scheduled-tasks). Choose a local desktop task and keep the required app and computer running. Keep uploads and conflict resolution in a live conversation where you can review them.

</details>

## Choose how your notes travel

“Sync” can mean three different things. **Capture** saves a conversation. **Sync my work** collects activity from selected projects and, if configured, sources. **Sync my devices** moves files between computers or phones. You can use the first two entirely on one computer.

| I want… | Choose | What to do |
| --- | --- | --- |
| Notes on one computer | **Local** | Open the same vault each time. Keep a separate backup. |
| Notes on my phone and desktop | **[Obsidian Sync](docs/obsidian-sync.md)** | Use your own paid Sync subscription. Connect both devices to the same remote vault. Wait for **Fully Synced** before switching. |
| Reviewed copies of selected notes on GitHub | **[Private GitHub](docs/github.md)** | Use a separate private repository you own. Pull additions before editing on another computer. Review the file list and approve each upload. |
| Phone sync plus GitHub history | **Both** | Obsidian Sync moves edits between devices. One desktop sends reviewed snapshots to GitHub. Use Obsidian Sync alone on the other devices. |

**Check that it works.** With Obsidian Sync, create a harmless note on one device, verify its exact text on the other, then test the reverse direction with a second note. With GitHub, ask the agent to show the destination and file list before uploading. After approval, have it verify the saved revision and check for pending changes.

**Protect your notes.** Native Sync can upload notes as soon as you write them. GitHub keeps earlier versions of selected Markdown files. A selected folder includes future notes under it. Review links and source text before sharing a snapshot. Never use the starter repository for your vault. Keep an [independent backup](https://help.obsidian.md/backup) of notes and attachments.

## Build a wiki you can question

Use a daily note for **“What did I decide?”** Use the wiki for **“What evidence do I have?”** The coding agent is the language model behind the wiki. It reads material you choose, writes a summary and connects it to related topics.

Imagine you're planning a workshop. You have a venue email saying the room holds 24 people, but you're unsure whether that includes presenters.

1. **Give the agent the relevant excerpt.** Remove personal details. Include the source and date. Use material you're allowed to store.
2. **Ask for a source note.** “Add this excerpt to my wiki. Keep the original wording, summarize the room limit and connect it to a topic called Workshop planning.”
3. **Ask a question.** “Can I invite 24 guests plus two presenters? Check the original, cite it and tell me what remains unclear.”
4. **Check the answer.** The source supports a limit of 24 people. It doesn't establish an exception for presenters. A useful answer flags the uncertainty and suggests confirming the count with the venue.
5. **Keep the answer if useful.** “Save the supported claim with its citation. Leave the open question visible.”

Follow **Home → Wiki → summary → Original** to inspect the wording yourself. If you later get a revised policy, add it as a new dated source so you can compare both. The [wiki guide](docs/wiki.md) explains saved answers and conflicting sources.

By default, wiki search looks in **Wiki** and **Sources**. If you're looking for a promise you made last Tuesday, point the agent to that daily note. You can give permission for a broader search when you need one.

## Find your way around

| Where to look | What you'll find |
| --- | --- |
| **Home** | Links to your dates, weeks, wiki and any helpers you chose. |
| **My setup** | Your preferred language and what you want to remember. Ask the agent to change the actual settings. |
| **Daily Notes** | Captures, decisions and recorded project activity by date. |
| **Weekly Summaries** | Links to the week's days and highlights you ask the agent to save. |
| **Sources** and **Wiki** | Original text, summaries, topics, saved answers, an index and a history of additions. |
| **Work** or **Personal** | A project history when a selected Git project has activity. |
| **Agents** and **Coach** | Optional role descriptions, goals, next actions and reviews. |

Some folders appear only after you use the corresponding feature. You can edit your own notes directly. Keep original sources intact and put corrections in their summaries.

## Personalize it when you're ready

**Track a project.** Ask the agent to add a specific local Git repository and confirm the email you use for commits. A full work sync checks the last seven local calendar days. It records matching commit titles, dates, short identifiers and whether unfinished changes were present. It leaves the project files alone. You can skip this entirely if you don't code.

**Choose other sources.** You can ask the agent to use selected conversations, meeting notes, email or calendar entries through tools you've already connected. Give it a narrow scope, such as one meeting. It should tell you what it couldn't access. Choosing a source during setup doesn't sign you in or import your history.

**Create your own helper.** A role is a note describing the help you want. It gives the agent no extra access. For example, try “Make a role called Editor. When I give you a draft, find the least clear sentence and suggest two rewrites. Keep my tone. Show me the role before saving it.”

**Try the [optional coach](docs/coach.md).** Ask to enable coaching, then try “I have ten minutes each Friday to work on a goal. Ask me one question at a time. Use this chat only and show me one next action before saving anything.” Coaching starts when you ask. You choose which notes it can read.

**Change your mind.** “Show me my current Second Brain settings. Keep everything else the same and help me change just one choice.” Disabling an option leaves previous notes and remote copies in place. The coding agent you use may process the material you let it read, even when the vault itself is local.

## When something goes wrong

| What you see | What to try |
| --- | --- |
| Obsidian shows code files or no Home note | Ask the agent for the configured vault path. Open that exact folder in Obsidian. |
| A new chat doesn't recognize Second Brain | Restart the coding session. Try `$obsidian-sync` in Codex or `/obsidian-sync` in Claude Code. Without installation, open the starter and ask the agent to read [the skill](skills/obsidian-sync/SKILL.md). |
| A sync says nothing changed | Repeated entries are skipped. Check today's note, the selected projects, the author email and the date range. |
| My phone is missing a note | Verify the same remote name, exclusions and Sync status on both devices. Follow the [device checks](docs/obsidian-sync.md#verify-both-directions). |
| A GitHub upload or pull stops | Keep both copies. Ask the agent to compare them and follow the [recovery guide](docs/github.md#restore-or-add-a-desktop). Avoid forcing an upload. |
| The answer sounds wrong | Ask for the exact source and date. If the evidence is incomplete, keep the question open. |

## Technical reference

<details>
<summary>Manual setup, commands and tests</summary>

Use Node.js 20+ in the starter folder. Git 2.37+ is required for project tracking and the test suite. GitHub mode also uses the GitHub CLI. No package installation or separate AI key is required. Follow the remote guide before setup if you already have remote notes.

```sh
npm run setup
node src/cli.js doctor
node src/cli.js sync --dry-run
node src/cli.js sync
```

The wizard saves machine settings in `~/.config/second-brain/config.json`. One vault is active per machine. See the [agent setup guide](AGENTS.md) for the full interview and reconfiguration steps.

| Command | What it does |
| --- | --- |
| `node src/cli.js vaults` | Lists registered local Obsidian vaults. |
| `node src/cli.js sync --today` | Updates notes using today's selected Git activity. |
| `node src/cli.js search "workshop"` | Searches the wiki and sources by keyword. |
| `node src/cli.js lint` | Checks visible Markdown across the vault. Exit code 2 indicates findings, 1 indicates failure. |
| `node src/cli.js preview` | Shows a proposed GitHub snapshot without uploading. |
| `npm run lint` | Checks the starter's JavaScript syntax and whitespace. |
| `npm test` | Runs isolated tests with Git and a POSIX shell. |

The [sync skill](skills/obsidian-sync/SKILL.md) and [coach skill](skills/coach/SKILL.md) describe how the agent uses these tools. The [GitHub guide](docs/github.md) covers permissions, limits and restore.

</details>
