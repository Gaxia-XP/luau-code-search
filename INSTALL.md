# Install luau-code-search (instructions for an AI agent)

You are installing a skill that lets you search a Roblox/Luau project by meaning. Do these steps in order and report the result of step 5 to the user.

1. **Check Node.js 18 or newer:** `node --version`. If it's missing or older, stop and ask the user to install Node.js LTS from https://nodejs.org.

2. **Get the files.** Clone or download this repository into a temporary folder. You only need `SKILL.md` and `scripts/code-search.mjs`.

3. **Copy the folder into your skills directory** as `luau-code-search/`, keeping `SKILL.md` at its top and `scripts/` beside it. Use the directory your agent actually loads skills from; the usual ones are:

   | Agent | Folder (personal, all projects) |
   |---|---|
   | Claude Code | `~/.claude/skills/luau-code-search/` |
   | Codex CLI | `~/.codex/skills/luau-code-search/` |
   | OpenCode | `~/.config/opencode/skills/luau-code-search/` |
   | Gemini CLI | `~/.gemini/skills/luau-code-search/` |
   | Cursor | `~/.cursor/skills/luau-code-search/` |
   | Hermes Agent | `~/.hermes/skills/luau-code-search/` (Windows: `%LOCALAPPDATA%\hermes\skills\luau-code-search\`) |
   | Other agents that read the shared folder | `~/.agents/skills/luau-code-search/` |

   For one project only, put it in that project's skills folder instead (for Claude Code: `<project>/.claude/skills/`). If your agent has no skills feature, copy the body of `SKILL.md` (everything below the `---` block) into the project's `AGENTS.md` or `CLAUDE.md`, and write the script's full path in place of `<skill-dir>/scripts/code-search.mjs`.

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

6. **Tell the user** it's installed, and that from now on you will use it when they ask where something is in their Luau code. The skill loads by itself. Restart the agent if your skills list was read at startup.
