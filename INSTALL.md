# Install luau-code-search (instructions for an AI agent)

You are installing a skill that lets you search a Roblox/Luau project by meaning. Do these steps in order and report the results of steps 5 and 6 to the user.

1. **Check Node.js 18 or newer:** `node --version`. If it's missing or older, stop and ask the user to install Node.js LTS from https://nodejs.org.

2. **Clone it once, to the shared folder** (needs git; this clone is what `update` pulls later):

   ```bash
   git clone https://github.com/Gaxia-XP/luau-code-search ~/.agents/skills/luau-code-search
   ```

   If it is already there, run `git -C ~/.agents/skills/luau-code-search pull --ff-only` instead. Without git, download the repo as a zip and unpack it there; the user will then have to replace the folder by hand for updates. `<skill-dir>` below means this folder.

3. **Link both skills into every agent on this machine**, so all of them see them in every project. The repo holds two skills: `luau-code-search` (the repo root) and `roblox-project-setup` (the `roblox-project-setup/` folder inside it). Check which of these agent homes exist and, for each one that does, create both links in its user-level skills folder:

   | Agent | Skills folder |
   |---|---|
   | Claude Code | `~/.claude/skills/` |
   | Codex CLI | `~/.codex/skills/` |
   | OpenCode | `~/.config/opencode/skills/` |
   | Antigravity (App, IDE and CLI) | `~/.gemini/config/skills/` (Windows: `%USERPROFILE%\.gemini\config\skills\`). Not `~/.gemini/skills/`: the Antigravity App doesn't read that one. |
   | Gemini CLI | `~/.gemini/skills/` |
   | Cursor | `~/.cursor/skills/` |
   | Hermes Agent | `~/.hermes/skills/` (Windows: `%LOCALAPPDATA%\hermes\skills\`) |

   Links: `<skills folder>/luau-code-search` -> `~/.agents/skills/luau-code-search`, and `<skills folder>/roblox-project-setup` -> `~/.agents/skills/luau-code-search/roblox-project-setup`. Always add the second link to `~/.agents/skills/` too (`~/.agents/skills/roblox-project-setup`): agents scan skills folders only one level deep, so the copy nested inside `luau-code-search/` is invisible to them. Create the parent `skills` folder if it is missing.
   - macOS / Linux: `ln -s ~/.agents/skills/luau-code-search ~/.claude/skills/luau-code-search` and `ln -s ~/.agents/skills/luau-code-search/roblox-project-setup ~/.claude/skills/roblox-project-setup`
   - Windows (cmd, no admin needed): `mklink /J "%USERPROFILE%\.claude\skills\luau-code-search" "%USERPROFILE%\.agents\skills\luau-code-search"` and `mklink /J "%USERPROFILE%\.claude\skills\roblox-project-setup" "%USERPROFILE%\.agents\skills\luau-code-search\roblox-project-setup"`
   - If a link can't be made, copy the folders instead, and tell the user that copies don't update with `update`.

   **Check it worked:** both `<skills folder>/luau-code-search/SKILL.md` and `<skills folder>/roblox-project-setup/SKILL.md` must open through the links. Then confirm with your own agent's skill list (for example Antigravity CLI `/skills`, Claude Code `/skills`), or tell the user to restart the agent and ask it which skills it has. If `roblox-project-setup` is missing, the Studio auto-connect setup will be skipped later.

   Don't put them inside a project folder unless the user asks for one project only. If your agent has no skills feature, copy the body of each `SKILL.md` (everything below the `---` block) into the project's `AGENTS.md` or `CLAUDE.md`, and write the script's full path in place of `<skill-dir>/scripts/code-search.mjs`.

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

6. **Set up the rest with the `roblox-project-setup` skill.** This skill only works in projects that use Rojo + git + codegraph. Follow `~/.agents/skills/luau-code-search/roblox-project-setup/SKILL.md` step 2 now to install the missing tools (ask the user first). If the user has a game to work on, offer to run the rest of that skill too: it turns the game into a Rojo project and syncs it with Studio.

7. **Tell the user** both skills are installed, which agents you linked them into, which tools you installed, and that from now on you will use it when they ask where something is in their Luau code. The skill loads by itself; agents that read their skills list at startup need a restart.

## Updating

At most once a day the script checks GitHub for a newer version and, if there is one, prints `update available: ...`. It never updates itself. When you see that line, ask the user, and if they agree run `node <skill-dir>/scripts/code-search.mjs update` (a `git pull` in `<skill-dir>`; every linked agent gets the new version). `version` shows the installed and latest version.
