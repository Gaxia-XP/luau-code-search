---
name: roblox-project-setup
description: "Use when starting agent work on a Roblox game, or when luau-code-search reports missing pieces. Installs Rojo + git + codegraph, turns the game into a Rojo project and syncs it with Studio."
---

# Roblox project setup

Gets a Roblox game ready for an agent to work on: every tool installed, the scripts on disk as a Rojo project under git, indexed by codegraph and luau-code-search, and live-synced into Studio. Run it once per machine (tools) and once per game (project); after that, use "Every work session" at the end.

`<lcs>` below is `~/.agents/skills/luau-code-search` (the shared install; on Windows `%USERPROFILE%\.agents\skills\luau-code-search`). Always use this full path, not a path relative to this file.

Ask before you install anything or create files in the user's project. Say what is missing and why in a few lines, then do it all in one pass.

## 1. Ask two things

- **New game or existing game?** An existing game is one whose scripts currently live only in Studio (or in a `.rbxl` file).
- **Which folder** should hold the project? (For an existing Rojo project: where is it?)

If the folder already has a `*.project.json`, skip to step 4.

## 2. Tools (once per machine)

Check each one, install only what is missing:

| Tool | Check | Install |
|---|---|---|
| Node.js 18+ | `node --version` | https://nodejs.org (LTS). Stop and ask the user to install it. |
| git | `git --version` | https://git-scm.com |
| Rokit | `rokit --version` | https://github.com/rojo-rbx/rokit (installer on the releases page) |
| Rojo 7.7+ | `rojo --version` | `rokit add rojo-rbx/rojo --global` (if it asks, `rokit trust rojo-rbx/rojo` first) |
| Rojo Studio plugin | Plugins tab in Studio shows Rojo | `rojo plugin install`. Run it again after every Rojo update: the plugin and `rojo serve` must be the same version. If Studio still shows the old plugin, restart Studio. |
| codegraph | `codegraph --version` | `npm install -g @colbymchenry/codegraph` |
| luau-code-search | `node <lcs>/scripts/code-search.mjs check` | see `<lcs>/INSTALL.md`; it needs a `gx-` key from the user |

Rojo pitfalls:
- `rojo --version` prints an **Aftman error** when an old Aftman shim is earlier in PATH than Rokit's. Fix it by putting `~/.rokit/bin` before `~/.aftman/bin` in the user's PATH (Windows: user environment variables), or by deleting `~/.aftman/bin/rojo(.exe)`. Ask first.
- Older than 7.7: `rokit update rojo`. 7.7 is needed for `rojo syncback`.

## 3. Make it a Rojo project

### New game
```bash
rojo init <folder>
```
This creates `default.project.json`, `src/{server,client,shared}`, a `.gitignore`, and runs `git init`.

### Existing game
`rojo init`'s default project does not match a real place, so syncback fails with it. Use the template:

1. Create `<folder>`, copy `<lcs>/templates/existing-place.project.json` to `<folder>/default.project.json`, and create the folders it maps (empty): `src/ReplicatedFirst`, `src/ReplicatedStorage`, `src/ServerScriptService`, `src/ServerStorage`, `src/StarterGui`, `src/StarterPlayer/StarterPlayerScripts`, `src/StarterPlayer/StarterCharacterScripts`.
2. Ask the user to open the game in Studio and save it with **File > Save to File As** as `<folder>/place.rbxl`. This file is also the backup if anything goes wrong.
3. Preview: `rojo syncback . --input place.rbxl --dry-run --list` (in `<folder>`). If it says a child "is present only in a project file", remove that service from `default.project.json` and its folder, and preview again.
4. Scripts inside Workspace (in parts or models): if the game has them, add `"Workspace": {"$path": "src/Workspace"}` to the tree, create the folder, and preview again.
5. Write the files: `rojo syncback . --input place.rbxl -y`. Look at `src/` and tell the user how many scripts came out.

## 4. git

In `<folder>`, if `git rev-parse --show-toplevel` fails, run `git init`. Make sure `.gitignore` contains:

```
*.rbxl
*.rbxlx
*.rbxl.lock
*.rbxlx.lock
sourcemap.json
.codegraph/
```

Then `git add -A` and `git commit -m "Rojo project setup"`.

## 5. Index

```bash
codegraph init -i <folder>
node <lcs>/scripts/code-search.mjs check <folder>
node <lcs>/scripts/code-search.mjs index <folder>
```

`check` must print `ok` for both lines. Run `index` in the background or with a long timeout: the first run embeds every script (about 400 chunks a minute).

## 6. Sync with Studio

1. Start the Rojo server in `<folder>` as a **background, long-running** process (it never exits on its own): `rojo serve`. Check it is up: `curl -s http://localhost:34872/api/rojo` returns data containing `serverVersion`.
2. Tell the user:
   - New game: open a place in Studio. A fresh one can be built from the files: `rojo build -o game.rbxl`, then open `game.rbxl`.
   - Existing game: open the original game in Studio, the same one saved as `place.rbxl`.
   - In Studio: **Plugins > Rojo > Connect** (address `localhost`, port `34872`).
   - Rojo shows the changes it is about to make before it applies them. For an existing game converted in step 3 there should be almost no changes. **If it wants to delete or replace things the user cares about, press Cancel** and tell me what it listed.
3. Verify the sync:
   - If you can reach Studio through an MCP server (for example Roblox Studio MCP), create a small module in a synced folder, e.g. `src/shared/SyncCheck.luau` containing `return 1` (path depends on the project file), and read it back in Studio (with `execute_luau` in Edit: `return game.ReplicatedStorage.Shared.SyncCheck.Source`). It appears within a couple of seconds. Then delete the file and confirm the instance is gone.
   - Otherwise ask the user whether the Rojo panel says Connected.

## 7. Report and the rules from now on

Tell the user, briefly: what was installed, the project folder, and that it is synced. Then these rules, which matter for every later session:

- **Edit scripts in the files, not in Studio.** Rojo syncs files into Studio, not back. A script edited in Studio is not saved to the file, and it is overwritten the next time that file changes or Rojo reconnects.
- Building, terrain and UI layout can still be done in Studio. Anything inside a synced service (the folders under `src/`) comes from the files; if the user builds something there in Studio, pull it into the files with a fresh `place.rbxl` and `rojo syncback` before the next connect.
- Commit with git before and after each change.

## Every work session

1. In the project folder: `git status` (start clean or know what is pending).
2. Start `rojo serve` in the background, and ask the user to Connect in Studio.
3. `codegraph sync <folder>`. luau-code-search refreshes its own index on each search.
4. Work: luau-code-search to find code, `codegraph impact` before editing, git commits.
