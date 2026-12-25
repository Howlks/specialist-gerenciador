// The contract between the manager window and the local agent.
// Each function becomes POST /api/call/<name> (body: the argument list); each event arrives through GET /api/events (SSE).
import type { GitHubCounts } from '@specialist-agent/core/github-counts'
import type { Limits } from '@specialist-agent/core/sandbox'
import type { Catalog } from './catalog.ts'
import type {
  AnalysisResult,
  AccountState,
  Ai,
  AgentRemoval,
  AgentSource,
  AppUpdateState,
  BackupList,
  BackupResult,
  BootData,
  ChangeIds,
  Changelog,
  CommunityFeed,
  TipsFile,
  Feed,
  GitBackupInfo,
  GitPullResult,
  GitPushResult,
  GitSent,
  Hardware,
  InstallAi,
  HooksView,
  Job,
  OpenSessions,
  OpenTarget,
  OverlapView,
  OwnTrashInfo,
  Plan,
  PlanRequest,
  ProfileChange,
  ProfileDraft,
  ProfileRequest,
  ProfileSaved,
  ProfilesView,
  Progress,
  Registry,
  RestoreResult,
  RulesView,
  ScanState,
  SecurityReport,
  SecurityReportSave,
  Settings,
  SkillAnswers,
  SkillCreateResult,
  SkillPreview,
  SkillProject,
  SkillTo,
  SettingsResult,
  UnifyResult,
  RuleApplyResult,
  RulePlanResult,
  RuleRequest,
  UsageByDays,
  WebExportResult,
  WebRecord,
} from './types.ts'

export interface SaCalls {
  boot(): Promise<BootData>
  scan(): Promise<ScanState>
  check(): Promise<ScanState>
  /** ai: where the skills and connectors go (default Claude Code); an AI that is not on the computer is refused. */
  /** limits: the ones the person typed for the connectors of the plan. */
  plan(ids: string[], ai?: InstallAi, limits?: Limits): Promise<Plan>
  /** warningsRead: the "li os avisos" check (without it, an advanced-use plan fails with `warnings`); fingerprint: the shown plan's (a changed plan fails). */
  install(ids: string[], warningsRead?: boolean, fingerprint?: string, from?: UrlSource, ai?: InstallAi, limits?: Limits): Promise<Job | null>
  update(keys: string[], from?: UrlSource): Promise<Job | null>
  /** `mark` (here and in `remove`): the `Entry.mark` of the row that was clicked. When the key is another one's now, the answer is null and nothing changes. */
  toggle(key: string, on: boolean, from?: UrlSource, mark?: string): Promise<Job | null>
  remove(key: string, from?: UrlSource, mark?: string): Promise<Job | null>
  /** Goes back to the version stored before the last update. */
  rollback(key: string, from?: UrlSource): Promise<Job | null>
  /** Skips the version (or, with null, warns again). */
  ignoreVersion(key: string, version: string | null): Promise<ScanState>
  /** What's new of the update: version notes or compare link. */
  changelog(key: string): Promise<Changelog | null>
  cancel(id: string): Promise<boolean>
  answer(id: string, value: string | null): Promise<boolean>
  clearJobs(): Promise<Job[]>
  usage(refresh: boolean): Promise<UsageByDays | null>
  hw(refresh: boolean): Promise<Hardware | null>
  details(key: string): Promise<{ tokens: number | null; text?: string } | null>
  settings(patch: Partial<Settings>): Promise<SettingsResult>
  mark(id: string, on: boolean): Promise<Registry | null>
  open(target: OpenTarget): Promise<boolean>
  copy(text: string): Promise<boolean>
  pickFolder(): Promise<string | null>
  decode(code: string): Promise<string[] | null>
  dismissRequest(): Promise<null>
  /** The user said no to a profile request of the terminal in this window: it leaves the others too (core/profile-requests.md R6). */
  dismissProfileRequest(request: ProfileRequest): Promise<null>
  webList(): Promise<WebRecord[]>
  /** Builds the item's .zip files when one is missing or out of date (on-the-web.md R10). */
  webExport(key: string): Promise<WebExportResult>
  /** "Já enviei" (on) or undoing it (off) for these skills of the item; returns the new list. */
  webMarkSent(key: string, names: string[], on: boolean): Promise<WebRecord[]>
  /** "Tirar da lista": the whole item, or only the named skill. */
  webForget(key: string, name?: string | null): Promise<WebRecord[]>
  updateCheck(): Promise<AppUpdateState>
  updateDownload(): Promise<AppUpdateState>
  updateInstall(): Promise<boolean>
  accountLogin(): Promise<AccountState>
  accountCancel(): Promise<AccountState>
  accountLogout(): Promise<AccountState>
  accountSync(): Promise<AccountState>
  /** The window regained focus: the agent syncs if the last sync is more than 2 minutes old. */
  accountFocus(): Promise<AccountState>
  accountErase(): Promise<AccountState>
  accountDismiss(itemId: string): Promise<AccountState>
  /** Only the calling window keeps its key; every other window enters again. Returns how many keys were dropped. */
  revokeWindows(): Promise<number>
  /** Size of the app's own trash (removed folders it kept and orphan .zip files). */
  trashInfo(): Promise<OwnTrashInfo>
  /** Deletes for good what is in the app's own trash; returns what is left. */
  emptyTrash(): Promise<OwnTrashInfo>
  /** Where each agent of the usage log comes from (usage.md R19), resolved in the agent. */
  agentSources(names: string[]): Promise<AgentSource[]>
  /** Moves the user's or the project's file of this agent to the trash; the agent finds the file itself (usage.md R21). */
  removeAgent(name: string, id?: string): Promise<AgentRemoval>
  /** "Atualizar o Claude": one job that runs `claude update` (claude-code-version.md R10). null: no claude to update. */
  claudeUpdate(): Promise<Job | null>
  /** Windows, after a permission error: the same update in a PowerShell window with administrator rights (R12). Takes no argument. */
  claudeUpdateAdmin(): Promise<Job | null>
  /** "Verificar de novo": reads the Claude Code version again (R2). */
  claudeCheck(): Promise<ScanState>
  /** The security report of the AIs on this computer; reads only (security-report.md R9). */
  securityReport(): Promise<SecurityReport>
  /** Asks for the folder and saves the report there as Markdown, under a new name; only with the window key. */
  saveSecurityReport(): Promise<SecurityReportSave>
  /** Every library backup in Drive, of every computer, newest first; reads only (drive-backup-and-export.md R12). */
  backupList(): Promise<BackupList>
  /** "Fazer cópia agora": sends the library and profiles to Drive; only with the window key (R1 to R11). */
  backupNow(): Promise<BackupResult>
  /** The plan of restoring that copy; changes nothing, only with the window key (R13). `different`: also the other version of what is here (R14b). */
  backupPlan(id: string, different: boolean): Promise<RestoreResult>
  /** Restores that copy, only if the plan is still the one with this mark, never replacing anything here; only with the window key (R14). */
  backupRestore(id: string, mark: string, different: boolean): Promise<RestoreResult>
  /** The Claude Code hooks and permission rules, with where each comes from; reads only (hooks-and-permissions.md R2). */
  hooksAndPermissions(): Promise<HooksView>
  /** Switches a user, project or local hook or rule off, as a queue job; only with the window key (R6). null: not switchable now. */
  settingOff(id: string): Promise<Job | null>
  /** Puts a switched-off hook or rule back, as a queue job; only with the window key (R7). null: not switched off now. */
  settingOn(id: string): Promise<Job | null>
  /** The live star and fork counts of the product repository, asked by the agent (community.md R14, R15); null when none is known. */
  githubCounts(): Promise<GitHubCounts | null>
  /** The "Criar" screen's draft, checks and target files; reads only, no key (manager/create-skill-screen.md R2). */
  skillPreview(answers: SkillAnswers, to: SkillTo): Promise<SkillPreview>
  /** Saves the skill in every chosen folder or in none, never replacing; only with the window key (R4). */
  skillCreate(answers: SkillAnswers, to: SkillTo): Promise<SkillCreateResult>
  /** "Num projeto": the agent opens its own folder dialog and keeps the folder; the window gets an id, never sends a path. Only with the window key (R6). */
  skillProject(): Promise<SkillProject | null>
  /** The "Perfis" screen: what each AI loads and every profile; reads only (manager/profiles-screen.md R2, R6). */
  profiles(): Promise<ProfilesView>
  /** What applying a saved profile (its id) or the editor's draft would do; reads only. null: no such profile, or the AI is not here. */
  profilePreview(profile: string | ProfileDraft, ai: Ai): Promise<ProfileChange | null>
  /** What going back to the state before the profiles would do; reads only. null: no active profile in the AI. */
  restorePreview(ai: Ai): Promise<ProfileChange | null>
  /** Writes the profile in profiles.json; only with the window key. isNew: an id that is taken is refused. */
  profileSave(profile: ProfileDraft, isNew: boolean): Promise<ProfileSaved>
  /** Deletes the user's profile, or takes a changed default back to the default; only with the window key. */
  profileDelete(id: string): Promise<ProfileSaved>
  /** "Sempre ligado", in every profile; only with the window key. */
  profilePin(name: string, on: boolean): Promise<ProfileSaved>
  /** The limit of tokens per conversation of the AI (null: none); only with the window key. */
  budgetSave(ai: Ai, tokens: number | null): Promise<ProfileSaved>
  /** Applies the profile as a queue job, only if the plan is still the one shown; only with the window key. */
  profileApply(id: string, ai: Ai, shown: ChangeIds): Promise<Job | null>
  /** Goes back to the state before the profiles, as profileApply. null: no active profile in the AI. */
  profileRestore(ai: Ai, shown: ChangeIds): Promise<Job | null>
  /** The Claude Code sessions a change would make read everything again; reads only (manager/cache-cost-warning.md R7). */
  sessions(): Promise<OpenSessions>
  /** The Git repository of the library backup and its last sends; no network, reads only (manager/git-backup-screen.md R2). */
  gitBackup(): Promise<GitBackupInfo>
  /** The plan of a send (`sent` null), or the send, only if the plan is still the one shown; only with the window key (R4, R5). `url` null: the repository kept. */
  gitPush(url: string | null, sent: GitSent | null): Promise<GitPushResult>
  /** The plan of a pull (`mark` null), or the pull, only if the plan is still the one shown; only with the window key (R4, R7). `different`: also the other version of what is here. */
  gitPull(url: string | null, mark: string | null, different: boolean): Promise<GitPullResult>
  /** The security analysis of an installed thing (`key`) or of a public GitHub repository (`url`); only with the window key, kept nowhere (manager/analyze-in-the-window.md R1). */
  analyze(target: { key: string } | { url: string }, network: boolean): Promise<AnalysisResult>
  /** Stops the analysis that is running, which then answers `stopped`; false: there was none. Only with the window key (R10). */
  stopAnalysis(): Promise<boolean>
  /** The instruction and rule files each AI reads, in every conversation or also in one project (its id); reads only (manager/rules-and-overlap.md R2). */
  rules(project: string | null): Promise<RulesView>
  /** Creates the CLAUDE.md that reads AGENTS.md in that project, never over a file; only with the window key (R6). */
  unifyRules(project: string): Promise<UnifyResult>
  /** What installing or removing a rule would do. Writes nothing; a catalog rule is downloaded, so it needs the window key. */
  rulePlan(request: RuleRequest): Promise<RulePlanResult>
  /** Does the plan that was shown (`mark`). `read`: the warning was read. */
  ruleApply(request: RuleRequest, mark: string, read: boolean): Promise<RuleApplyResult>
  /** What is repeated between the global folders and the projects; reads only, in a separate thread (R8). */
  overlap(): Promise<OverlapView>
  /** What storing one item in the library (on: bringing it back) would do; reads only. null: it is not there to move. */
  libraryPreview(id: string, ai: Ai, on: boolean): Promise<ProfileChange | null>
  /** Stores the item or brings it back, as a queue job, only if the plan is still the one shown; only with the window key (R7). */
  libraryMove(id: string, ai: Ai, on: boolean, shown: ChangeIds): Promise<Job | null>
}

/** Where a request that came in the window's address came from, for the `job` line of the log (log.md R11). */
export type UrlSource = 'site' | 'terminal' | 'link'

/**
 * Started on the click, before any await (on-the-web.md R10): an empty tab and a clipboard write whose text comes later.
 * `load` puts the address in the tab (null closes it); `copy` gives the text (null gives up) and says whether it went.
 */
export interface ClickHandoff {
  load(url: string | null): void
  copy(text: string | null): Promise<boolean>
}

export interface SaEvents {
  state: ScanState
  job: Job
  /** The whole job list, when jobs leave it ("Limpar"): all windows replace the one they have. */
  jobs: Job[]
  progress: Progress
  hw: Hardware | null
  usage: UsageByDays | null
  /** null: the pending request is gone (confirmed or discarded). */
  request: PlanRequest | null
  /** Sent only to the windows that say they show it (`PROFILE_REQUESTS`); nothing is kept. */
  profileRequest: ProfileRequest
  /** A profile request that a window answered with a no; with a yes, the job says it. */
  profileAnswered: ProfileRequest
  catalog: Catalog
  feed: Feed
  /** The community packs, when a newer file came from the site (community.md R2). */
  community: CommunityFeed
  /** The community tips, when a newer file came from the site (operations/community-tips.md R17). */
  tips: TipsFile
  update: AppUpdateState
  account: AccountState
}

export type SaEvent = keyof SaEvents

export interface SaApi extends SaCalls {
  on<E extends SaEvent>(event: E, fn: (data: SaEvents[E]) => void): () => void
  /** Window without the key: asks the agent to open another one through the entry path, where it can confirm. */
  requestWindow?(): Promise<void>
  /** Opens the empty tab and starts the copy on the click itself (on-the-web.md R10); missing where the window has no browser tab. */
  openOnClick?(): ClickHandoff
}

// One name more or less here is a compile error.
const CALL_NAMES: Record<keyof SaCalls, true> = {
  boot: true, scan: true, check: true, plan: true, install: true, update: true, toggle: true, remove: true, rollback: true, ignoreVersion: true, changelog: true, cancel: true,
  answer: true, clearJobs: true, usage: true, hw: true, details: true, settings: true, mark: true, open: true, copy: true,
  pickFolder: true, decode: true, dismissRequest: true, dismissProfileRequest: true, webList: true, webExport: true, webMarkSent: true, webForget: true,
  updateCheck: true, updateDownload: true, updateInstall: true,
  accountLogin: true, accountCancel: true, accountLogout: true, accountSync: true, accountFocus: true, accountErase: true, accountDismiss: true,
  revokeWindows: true, trashInfo: true, emptyTrash: true, agentSources: true, removeAgent: true,
  claudeUpdate: true, claudeUpdateAdmin: true, claudeCheck: true,
  securityReport: true, saveSecurityReport: true,
  backupList: true, backupNow: true, backupPlan: true, backupRestore: true,
  hooksAndPermissions: true, settingOff: true, settingOn: true,
  githubCounts: true,
  skillPreview: true, skillCreate: true, skillProject: true,
  profiles: true, profilePreview: true, restorePreview: true, profileSave: true, profileDelete: true, profilePin: true, budgetSave: true, profileApply: true, profileRestore: true,
  sessions: true,
  gitBackup: true, gitPush: true, gitPull: true,
  analyze: true, stopAnalysis: true,
  rules: true, unifyRules: true, rulePlan: true, ruleApply: true, overlap: true, libraryPreview: true, libraryMove: true,
}
export const CALLS = Object.keys(CALL_NAMES) as (keyof SaCalls)[]

export const EVENTS = ['state', 'job', 'jobs', 'progress', 'hw', 'usage', 'request', 'profileRequest', 'profileAnswered', 'catalog', 'feed', 'community', 'tips', 'update', 'account'] as const satisfies readonly SaEvent[]

