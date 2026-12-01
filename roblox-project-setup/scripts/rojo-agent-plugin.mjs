// Builds and installs Rojo's Studio plugin with "agent control" added, from the source of the installed Rojo version
// (so plugin and `rojo serve` always match). Usage:
//
//   node rojo-agent-plugin.mjs install     build (cached per version) and replace RojoManagedPlugin.rbxm, keeping a backup
//   node rojo-agent-plugin.mjs build <out.rbxm>
//
// What the patch adds to the plugin (Edit mode only):
// - Agent commands through a Workspace attribute, which the Studio MCP can set with execute_luau:
//     workspace:SetAttribute("__Rojo_AgentConnect", "localhost:34872")          connect (Rojo's confirmation rules apply)
//     workspace:SetAttribute("__Rojo_AgentConnect", "localhost:34872|accept")   connect and accept the first patch
//     workspace:SetAttribute("__Rojo_AgentConnect", "disconnect")
//   The plugin clears the attribute as soon as it reads it, and reports in workspace:GetAttribute("__Rojo_AgentStatus"):
//   "connecting", "connected:<project>", "error:<message>", or nil when not connected.
// - workspace:GetAttribute("__Rojo_AgentControl") is set (to the patch version) while this build runs, so an agent can
//   tell it apart from stock Rojo or the Creator Store copy.
// - Auto-connect: every 5 s, if nothing is connected and the open place is published (PlaceId ~= 0), it connects to the
//   server at the last used address when that project lists the place in "servePlaceIds" OR this place was synced with
//   the same project before, accepting without a prompt. Pressing Disconnect or Abort pauses this until the next connect.
// Needs git and rojo on PATH. The patch is applied by exact text matches and stops with an error if Rojo's source changed.
import { execFileSync, execSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

const CACHE = path.join(os.homedir(), '.luau-code-search', 'rojo-plugin')
const PATCH_VERSION = '2' // bump whenever EDITS change, so cached builds are redone

function pluginsDir() {
  if (process.platform === 'win32') return path.join(process.env.LOCALAPPDATA ?? path.join(os.homedir(), 'AppData', 'Local'), 'Roblox', 'Plugins')
  if (process.platform === 'darwin') return path.join(os.homedir(), 'Documents', 'Roblox', 'Plugins')
  throw new Error('Roblox Studio plugins folder is only known for Windows and macOS')
}

function rojoVersion() {
  let out
  try { out = execSync('rojo --version', { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }) } catch (e) {
    throw new Error(`rojo --version failed: ${(e.stderr || e.message).toString().trim()}`)
  }
  const m = /Rojo (\d+\.\d+\.\d+\S*)/.exec(out)
  if (!m) throw new Error(`unexpected rojo --version output: ${out.trim()}`)
  return m[1]
}

const EDITS = [
  ['start agent control in Edit mode',
    `\t\tself:tryAutoReconnect():andThen(function(didReconnect)\n\t\t\tif not didReconnect then\n\t\t\t\tself:checkSyncReminder()\n\t\t\tend\n\t\tend)\n`,
    `\t\tself:tryAutoReconnect():andThen(function(didReconnect)\n\t\t\tif not didReconnect then\n\t\t\t\tself:checkSyncReminder()\n\t\t\tend\n\t\tend)\n\t\tself:startAgentControl() -- agent-control patch\n`],
  ['stop agent control on unmount',
    `\tself:stopSyncReminderPolling()\n\n\tself.autoConnectPlaytestServerListener()\n`,
    `\tself:stopSyncReminderPolling()\n\tself:stopAgentControl() -- agent-control patch\n\n\tself.autoConnectPlaytestServerListener()\n`],
  ['agent control functions',
    `function App:startSession()\n`,
    `local AGENT_CONTROL_VERSION = "${PATCH_VERSION}"

-- agent-control patch: commands from a Workspace attribute (set by an AI agent through the Studio MCP) and
-- auto-connect to servers whose project lists this place in servePlaceIds.
function App:setAgentStatus(status)
\tif RunService:IsEdit() then
\t\tworkspace:SetAttribute("__Rojo_AgentStatus", status)
\tend
end

function App:handleAgentCommand()
\tlocal command = workspace:GetAttribute("__Rojo_AgentConnect")
\tif type(command) ~= "string" or command == "" then
\t\treturn
\tend
\tworkspace:SetAttribute("__Rojo_AgentConnect", nil)
\tif command == "disconnect" then
\t\tself.agentPaused = true
\t\tself:endSession()
\t\tself:setAgentStatus(nil)
\t\treturn
\tend
\tlocal address, flag = string.match(command, "^([^|]+)|?(.*)$")
\tlocal host, port = string.match(address or "", "^(.+):(%d+)$")
\tif not host then
\t\tself:setAgentStatus("error:expected host:port, got " .. command)
\t\treturn
\tend
\tif self.serveSession ~= nil then
\t\tself:endSession()
\tend
\tself.setHost(host)
\tself.setPort(port)
\tself.agentAccept = flag == "accept"
\tself:setAgentStatus("connecting")
\tself:startSession()
end

function App:startAgentControl()
\tworkspace:SetAttribute("__Rojo_AgentControl", AGENT_CONTROL_VERSION) -- lets an agent check this build is installed
\tself.agentCommandConnection = workspace:GetAttributeChangedSignal("__Rojo_AgentConnect"):Connect(function()
\t\tself:handleAgentCommand()
\tend)
\ttask.defer(function()
\t\tself:handleAgentCommand()
\tend)
\tself.agentAutoThread = task.spawn(function()
\t\twhile task.wait(5) do
\t\t\tif game.PlaceId ~= 0 and not self.agentPaused and self.serveSession == nil and self:isSyncLockAvailable() then
\t\t\t\tself:findActiveServer()
\t\t\t\t\t:andThen(function(serverInfo)
\t\t\t\t\t\tlocal listed = serverInfo.expectedPlaceIds and table.find(serverInfo.expectedPlaceIds, game.PlaceId)
\t\t\t\t\t\t-- or this place was synced with the same project before (Rojo remembers it per PlaceId)
\t\t\t\t\t\tlocal prior = self:getPriorSyncInfo().projectName == serverInfo.projectName
\t\t\t\t\t\tif self.serveSession == nil and not self.agentPaused and (listed or prior) then
\t\t\t\t\t\t\tLog.info("Auto-connecting to '{}'", serverInfo.projectName)
\t\t\t\t\t\t\tself.agentAccept = true
\t\t\t\t\t\t\tself:startSession()
\t\t\t\t\t\tend
\t\t\t\t\tend)
\t\t\t\t\t:catch(function() end)
\t\t\t\t\t:await()
\t\t\tend
\t\tend
\tend)
end

function App:stopAgentControl()
\tif self.agentCommandConnection then
\t\tself.agentCommandConnection:Disconnect()
\tend
\tif self.agentAutoThread then
\t\ttask.cancel(self.agentAutoThread)
\tend
\tself:setAgentStatus(nil)
\tif RunService:IsEdit() then
\t\tworkspace:SetAttribute("__Rojo_AgentControl", nil)
\tend
end

function App:startSession()
\tself.agentPaused = false -- agent-control patch
`],
  ['report connected',
    `\t\t\tself:setPriorSyncInfo(host, port, details)\n\t\t\tself:setRunningConnectionInfo(baseUrl)\n`,
    `\t\t\tself:setPriorSyncInfo(host, port, details)\n\t\t\tself:setRunningConnectionInfo(baseUrl)\n\t\t\tself:setAgentStatus("connected:" .. tostring(details)) -- agent-control patch\n`],
  ['report disconnected',
    `\t\t\tself.serveSession = nil\n\t\t\tself:releaseSyncLock()\n`,
    `\t\t\tself.serveSession = nil\n\t\t\tself:releaseSyncLock()\n\t\t\tself:setAgentStatus(if details ~= nil then "error:" .. tostring(details) else nil) -- agent-control patch\n`],
  ['accept when the agent asked to',
    `\t\t\treturn "Accept"\n\t\tend\n\n\t\t-- Play solo auto-connect does not require confirmation\n`,
    `\t\t\treturn "Accept"\n\t\tend\n\n\t\tif self.agentAccept then -- agent-control patch\n\t\t\tself.agentAccept = false\n\t\t\treturn "Accept"\n\t\tend\n\n\t\t-- Play solo auto-connect does not require confirmation\n`],
  ['pause auto-connect on Abort',
    `\t\t\t\t\t\tonAbort = function()\n`,
    `\t\t\t\t\t\tonAbort = function()\n\t\t\t\t\t\t\tself.agentPaused = true -- agent-control patch\n`],
  ['pause auto-connect on Disconnect',
    `\t\t\t\t\t\tonDisconnect = function()\n\t\t\t\t\t\t\tself:endSession()\n`,
    `\t\t\t\t\t\tonDisconnect = function()\n\t\t\t\t\t\t\tself.agentPaused = true -- agent-control patch\n\t\t\t\t\t\t\tself:endSession()\n`],
]

function patch(file) {
  let src = fs.readFileSync(file, 'utf8').replace(/\r\n/g, '\n')
  for (const [what, from, to] of EDITS) {
    const n = src.split(from).length - 1
    if (n !== 1) throw new Error(`patch step "${what}" found ${n} matches in ${file}; this Rojo version needs an updated patch`)
    src = src.replace(from, () => to)
  }
  // The toolbar Disconnect actions (Rojo: Connect/Disconnect, Rojo: Disconnect) also pause auto-connect.
  const action = '\n\t\t\t\t\t\tself:endSession()\n' // exactly 6 tabs: only the two toolbar actions
  if (src.split(action).length - 1 !== 2) throw new Error('patch step "pause on toolbar disconnect" did not find its 2 matches')
  src = src.replaceAll(action, '\n\t\t\t\t\t\tself.agentPaused = true -- agent-control patch\n\t\t\t\t\t\tself:endSession()\n')
  fs.writeFileSync(file, src)
}

function build(out) {
  const version = rojoVersion()
  const src = path.join(CACHE, `rojo-${version}`)
  const mark = path.join(src, '.patched')
  if (!fs.existsSync(mark) || fs.readFileSync(mark, 'utf8') !== `${version}/${PATCH_VERSION}`) {
    fs.rmSync(src, { recursive: true, force: true })
    fs.mkdirSync(CACHE, { recursive: true })
    console.error(`downloading Rojo ${version} source...`)
    execFileSync('git', ['-c', 'advice.detachedHead=false', 'clone', '-q', '--depth', '1', '--branch', `v${version}`,
      'https://github.com/rojo-rbx/rojo', src], { stdio: ['ignore', 'inherit', 'inherit'] })
    // --recurse-submodules on a tag clone can leave the plugin's Packages empty; fetch them explicitly.
    execFileSync('git', ['-C', src, 'submodule', 'update', '--init', '--recursive', '--depth', '1'], { stdio: ['ignore', 'inherit', 'inherit'] })
    patch(path.join(src, 'plugin', 'src', 'App', 'init.lua'))
    fs.writeFileSync(mark, `${version}/${PATCH_VERSION}`)
  }
  // Run from outside the source tree: Rojo's repo has a rokit.toml pinning another rojo, which the Rokit shim would
  // try to run instead ("The system cannot find the path specified").
  execSync(`rojo build "${path.join(src, 'plugin.project.json')}" -o "${path.resolve(out)}"`, { cwd: CACHE, stdio: ['ignore', 'pipe', 'inherit'] })
  return version
}

const [cmd, arg] = process.argv.slice(2)
try {
  if (cmd === 'build' && arg) {
    console.log(`built Rojo ${build(arg)} plugin with agent control -> ${path.resolve(arg)}`)
  } else if (cmd === 'install') {
    const dir = pluginsDir()
    const target = path.join(dir, 'RojoManagedPlugin.rbxm')
    const tmp = path.join(CACHE, 'RojoManagedPlugin.rbxm')
    fs.mkdirSync(CACHE, { recursive: true })
    const version = build(tmp)
    fs.mkdirSync(dir, { recursive: true })
    if (fs.existsSync(target)) fs.copyFileSync(target, path.join(CACHE, 'RojoManagedPlugin.backup.rbxm'))
    fs.copyFileSync(tmp, target)
    console.log(`installed Rojo ${version} plugin with agent control -> ${target}` +
      (fs.existsSync(path.join(CACHE, 'RojoManagedPlugin.backup.rbxm')) ? ` (previous one saved to ${path.join(CACHE, 'RojoManagedPlugin.backup.rbxm')})` : ''))
    console.log('If Rojo from the Creator Store is also installed, turn it off in Plugins > Manage Plugins so only one Rojo runs.')
  } else {
    console.error('usage: rojo-agent-plugin.mjs install | build <out.rbxm>')
    process.exitCode = 1
  }
} catch (e) {
  console.error(e.message ?? e)
  process.exitCode = 1
}
