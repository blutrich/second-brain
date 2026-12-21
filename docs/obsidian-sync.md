# Set up Obsidian Sync

Choose [Obsidian Sync](https://help.obsidian.md/sync) for automatic desktop and mobile sync with an Obsidian account and a paid Sync subscription. Pick `obsidian` for native sync alone. Pick `both` to add [one-way GitHub snapshots](github.md) from one desktop. In either case only Obsidian Sync transfers edits between devices.

**Before connecting**, [back up](https://help.obsidian.md/backup) each existing vault, including attachments and `.obsidian`, to a separate location. Keep the working vault outside this starter repository and [outside folders managed by other sync services](https://help.obsidian.md/sync/switch). Synced deletions can reach every device.

The owner enters account credentials, verification codes and encryption passwords directly in Obsidian. Keep these out of chats, commands, notes and logs. The agent can guide setup and check the approved local folder.

## Choose where to start

- **Already connected on desktop?** Verify the remote name under **Settings → Sync** and wait for **Fully Synced**. Continue at [Configure the starter](#configure-the-starter).
- **Remote vault already exists?** [Download it](#connect-another-device) on desktop first. If you also have separate local notes, keep them apart. Cancel any unexpected merge prompt. After the download, compare both copies and import only the notes and attachments you choose, preserving both versions of conflicting files.
- **No remote yet?** Follow the steps below.

## Create a remote vault from desktop

1. In Obsidian's [vault switcher](https://help.obsidian.md/manage-vaults), choose **Open folder as vault** for existing notes or **Create new vault** to start fresh.
2. Log in under **Settings → General → Account**. Enable **Sync** under **Settings → Core plugins**.
3. Open **Settings → Sync → Remote vault → Choose → Create new vault**. Pick a name and region. Keep end-to-end encryption enabled and store the separate vault password in a password manager. [Obsidian cannot recover it](https://help.obsidian.md/sync/security). Protect local files and backups separately.
4. Select **Create**, then **Connect** beside the new remote. Enter the vault password and choose **Unlock vault**. [Review settings](#review-settings-on-each-device) before starting.

## Connect another device

1. Open the [vault switcher](https://help.obsidian.md/sync/setup). On desktop choose **Open vault from Obsidian Sync → Setup**. On mobile choose **Setup Obsidian Sync**.
2. Sign in to the same account. Choose **Connect** beside the intended remote and unlock it when prompted. Give the local copy a fresh location and choose **Create**.
3. Complete the settings below. Wait for this device to finish before connecting the next.

## Review settings on each device

Dismiss the connection prompt temporarily. In [Settings → Sync](https://help.obsidian.md/sync/settings), give each device a distinct name. Review excluded folders, attachment types and vault configuration sync before uploading. Later exclusions leave earlier uploads on the remote.

Restart Obsidian if settings changed. Choose **Start Syncing** or **Resume**. Keep Obsidian open until the Sync log shows **Fully Synced** and the indicator turns green.

## Configure the starter

Once the desktop copy has fully synced, confirm its folder path with the owner. If `node src/cli.js doctor` already shows that folder and the intended mode, skip setup. Otherwise run setup from the starter, choose `obsidian` or `both` and point it to that local vault. For an existing remote, never prefill a second folder before downloading. Connect any remaining devices [from the same remote](#connect-another-device).

## Verify both directions

1. Choose a fresh random suffix for this test. On desktop create a new root note such as `sync-out-7f3c91.md` with the matching text `out-7f3c91`. Wait for sync. Open it on the second device and verify the exact text.
2. On that device create `sync-back-7f3c91.md` with `back-7f3c91`, using the same fresh suffix. Wait and verify the contents on desktop.
3. Repeat with a new suffix for each device. Only report success for directions actually checked. If the owner approves cleanup, remove just the test notes and confirm their disappearance on both devices.

## If something goes wrong

For a missing test note, check the remote name, exclusions and [Sync log](https://help.obsidian.md/sync/troubleshoot) on both devices. For accidental changes, pause Sync on all devices and save separate copies. On one desktop, use **Open version history** from the note's context menu or **Settings → Sync → Deleted files → View**. [Preview a version before restoring](https://help.obsidian.md/sync/version-history). Resume one device at a time and verify the result. Use the independent backup if history is unavailable.
