# Install luau-code-search (instructions for an AI agent)

You are installing a skill that lets you search a Roblox/Luau project by meaning. Do these steps in order and report the results of steps 5 and 6 to the user.

1. **Check Node.js 18 or newer:** `node --version`. If it's missing or older, stop and ask the user to install Node.js LTS from https://nodejs.org.

2. **Clone it once, to the shared folder** (needs git; this clone is what `update` pulls later):

   ```bash
   git clone https://github.com/Gaxia-XP/luau-code-search ~/.agents/skills/luau-code-search
   ```

   If it is already there, run `git -C ~/.agents/skills/luau-code-search pull --ff-only` instead. Without git, download the repo as a zip and unpack it there; the user will then have to replace the folder by hand for updates. `<skill-dir>` below means this folder.

3. **Link it into every agent on this machine**, so all of them see it in every project. Check which of these agent homes exist and, for each one that does, link its user-level skills folder to `<skill-dir>`:

   | Agent | Link to create |
   |---|---|
   | Claude Code | `~/.claude/skills/luau-code-search` |
   | Codex CLI | `~/.codex/skills/luau-code-search` |
   | OpenCode | `~/.config/opencode/skills/luau-code-search` |
   | Gemini CLI | `~/.gemini/skills/luau-code-search` |
   | Cursor | `~/.cursor/skills/luau-code-search` |
   | Hermes Agent | `~/.hermes/skills/luau-code-search` (Windows: `%LOCALAPPDATA%\hermes\skills\luau-code-search`) |

   Agents that read `~/.agents/skills/` directly need no link. Create the parent `skills` folder if it is missing.
   - macOS / Linux: `ln -s ~/.agents/skills/luau-code-search ~/.claude/skills/luau-code-search`
   - Windows (cmd, no admin needed): `mklink /J "%USERPROFILE%\.claude\skills\luau-code-search" "%USERPROFILE%\.agents\skills\luau-code-search"`
   - If a link can't be made, copy the folder instead, and tell the user that copies don't update with `update`.

   Don't put it inside a project folder unless the user asks for one project only. If your agent has no skills feature, copy the body of `SKILL.md` (everything below the `---` block) into the project's `AGENTS.md` or `CLAUDE.md`, and write the script's full path in place of `<skill-dir>/scripts/code-search.mjs`.

4. **Save the API key.** Ask the user for their key: a string starting with `gx-` that they got from the server's owner. Never guess one or reuse a key from somewhere else. Then run:

   ```bash
   node <skill-dir>/scripts/code-search.mjs config <the-key>
   ```

   This writes `~/.luau-code-search/config.json`. The environment variable `LUAU_CODE_SEARCH_KEY` also works and takes priority over the file.

5. **Verify:**

   ```bash
   node <skill-dir>/scripts/code-search.mjs check
   ```

   You should see `ok: https://ai.gaxia-studio.com/v1 answered with a 2000-dim vector`. If the user has a Luau project open, also run one real search on it, using a 10-minute command timeout because the first run embeds every file:

   ```bash
   node <skill-dir>/scripts/code-search.mjs search <project-root> "where do players get money"
   ```

6. **Install the rest of the required stack.** This skill only works in projects that use Rojo + git + codegraph (see "Required" in `SKILL.md`). Check `rojo --version` (7.7 or newer), `git --version` and `codegraph --version`. Tell the user which are missing and why they are needed, ask, then install:
   - Rojo: `rokit add rojo-rbx/rojo --global` (install Rokit first from https://github.com/rojo-rbx/rokit if needed), then `rojo plugin install`.
   - git: https://git-scm.com
   - codegraph: `npm install -g @colbymchenry/codegraph`

   If the user has a Luau project open, run `node <skill-dir>/scripts/code-search.mjs check <project-root>` and fix what it lists (an existing game made only in Studio is converted as described in `SKILL.md`).

7. **Tell the user** it's installed, which agents you linked it into, and that from now on you will use it when they ask where something is in their Luau code. The skill loads by itself; agents that read their skills list at startup need a restart.

## Updating

At most once a day the script checks GitHub for a newer version and, if there is one, prints `update available: ...`. It never updates itself. When you see that line, ask the user, and if they agree run `node <skill-dir>/scripts/code-search.mjs update` (a `git pull` in `<skill-dir>`; every linked agent gets the new version). `version` shows the installed and latest version.
