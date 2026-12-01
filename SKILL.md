---
name: luau-code-search
description: "Use when you need to find where something is implemented in a Roblox/Luau project and don't know the exact names, or a grep for guessed names finds nothing or too much (e.g. \"where do players get coins\", \"ระบบเกิดใหม่อยู่ไหน\"). Searches .luau/.lua code by meaning, in Thai or English."
---

# Luau code search

Finds the functions in a Roblox / Luau project that match a question by meaning, even when the code uses different words than the question ("give money" finds `AwardCurrency`). Questions can be in Thai or English. The script is `scripts/code-search.mjs` in this skill's folder.

## When to use

- You know what the code does but not what it is called: "where is damage applied", "ระบบเก็บของลงกระเป๋า", "what saves player data".
- You are new to a project and need the entry points for a feature.

Use something else when:

- You already know a name (function, RemoteEvent, module): `grep`/`rg` is exact and instant.
- You need who calls what or what breaks if you change something: see "After you find it" below.
- The project has no `.luau`/`.lua` files on disk. A place that only lives in a `.rbxl` file has nothing to index; it needs Rojo (or a similar sync tool) first.

## How to use

```bash
node <skill-dir>/scripts/code-search.mjs search <project-root> "<question>" [-k 8] [--json]
```

- `<project-root>` is the folder with the source, usually the Rojo project folder (with `src/`).
- Each search first refreshes the index, re-embedding only the files that changed, so there is no separate update step.
- The first search in a project embeds every file, at about 400 chunks a minute. A small game takes 1-3 minutes, and a big one with vendored libraries checked in can take 15 or more; the script prints its estimate at the start. Run the first one with `index <project-root>` in the background, or with a long command timeout. If it gets stopped, the next run carries on from where it was, without starting over.
- `--json` returns `{results: [{file, start, end, score}]}` for parsing. `-k` sets how many hits (default 8).

Output, one hit per block:

```
0.612  src/server/Economy/Currency.luau:40-71
    local function AwardCurrency(player: Player, amount: number)
    local data = PlayerData.get(player)
```

## Reading results

- Hits are leads, not answers. Open the top 2-4 files at the given lines and confirm before you rely on them or edit anything.
- The ranking matters more than the absolute score. When the top scores are close together and none is clearly ahead, the code probably isn't there. Rephrase once in the project's own vocabulary (for example "Coins" instead of "money"), then fall back to grep.
- Ask about behaviour, not about words: "where does the round end and pick a winner" works better than "round".

## After you find it: who calls what (use codegraph)

This search finds where a feature lives; it doesn't know which functions call each other. For that, use **codegraph** (recommended companion): it builds a call graph of the project locally, and nothing is sent anywhere.

- **Not installed** (`codegraph --version` fails): recommend it to the user once, in one line, e.g. "To see who calls what before editing, I recommend installing codegraph: `npm install -g @colbymchenry/codegraph` (free, local only). Install it?" Install only if they agree. If they decline, don't ask again; use grep and follow the `require` lines instead.
- **First use in a project:** `codegraph init -i <project-root>` (builds `.codegraph/` in the project; seconds for a normal game).
- **Before each use:** `codegraph sync <project-root>`, because files changed since the last run are not in the graph until you do.
- **Commands:** `codegraph callers <name>` (who calls it), `codegraph callees <name>` (what it calls), `codegraph impact <name>` (everything affected if you change it; run this before editing). For Luau it follows module functions, `require` (including `WaitForChild` chains) and `Class.new` / `obj:Method()` calls.
- **RemoteEvents, RemoteFunctions and BindableEvents are invisible to any call graph:** `:FireServer()` on the client and `.OnServerEvent:Connect(handler)` on the server are not linked, so client to server flows look like dead ends. Grep the remote's name (for example `BuyItem`) to find both sides.

Typical order: search here for the entry point, then `impact`/`callers` before you edit, then grep remote names to cross between client and server.

## Errors

| Message | What to do |
|---|---|
| `no API key` / `API key rejected` | Ask the user for their key (from the person who runs the server). Never invent or reuse someone else's. Then run `node <skill-dir>/scripts/code-search.mjs config <key>`. |
| `cannot reach ...` | The embedding server is off. Tell the user, and use grep for now. |
| `rate limited, waiting 60s` | Normal during a big first index (60 requests a minute per key). It carries on by itself. |
| `update available: ...` | A newer version is out. Finish the user's task first, then mention it and ask; if they agree, run `node <skill-dir>/scripts/code-search.mjs update`. Never update without asking. |
| `... too old for the server` | Searching won't work until it is updated. Ask the user, then run the `update` command above. |

## Privacy

Code chunks are sent to the embedding server (by default `https://ai.gaxia-studio.com/v1`, run by Gaxia) to be turned into vectors. The server logs how many requests each key makes, not the code. The index (vectors only) stays on this machine in `~/.luau-code-search/index/`. Don't use it on code the user isn't allowed to send to a third party.
