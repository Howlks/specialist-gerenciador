// Conta Google e sincronização com o Drive, só no processo principal: os tokens nunca chegam à janela.
// Sincroniza depois de entrar, ao abrir, depois de cada tarefa, a cada 15 minutos e quando a janela volta ao foco.
import { criarDrive, sincronizar } from '@specialist-agent/sync/drive'
import { ErroConta } from '@specialist-agent/sync/google'
import { criarLoginDesktop, type Cofre, type LoginDesktop } from '@specialist-agent/sync/node'
import { escolher, escolhidos, salvarDispositivo, salvarEnvioWeb, type Perfil } from '@specialist-agent/sync/perfil'
import type { AccountErrorCode, AccountState, Entry, Lang, OS, PC } from '../../shared/types.ts'
import type { LocalProfile } from './local.ts'
import { chosenHere, deviceSnapshot } from './snapshot.ts'

const EVERY = 15 * 60e3
const DEBOUNCE = 5e3
const FOCUS_GAP = 2 * 60e3

export interface AccountDeps {
  clientId: string
  clientSecret: string
  cofre: Cofre
  local: LocalProfile
  fetch: typeof fetch
  openBrowser: (url: string) => unknown
  lang: () => Lang
  device: () => { nome: string; os: OS; app: string; entries: Entry[]; pc: PC | null | undefined }
  knownItem: (id: string) => boolean
  emit: (state: AccountState) => void
}

export type Account = ReturnType<typeof createAccount>

export function createAccount(d: AccountDeps) {
  const configured = !!(d.clientId && d.clientSecret)
  let login: LoginDesktop | null = null
  let state: AccountState = { configured, user: null, busy: null, lastSync: null, error: null, chosen: [] }
  let timer: ReturnType<typeof setTimeout> | null = null
  let loop: ReturnType<typeof setInterval> | null = null
  let syncing: Promise<void> | null = null
  /** Hora da última tentativa de sincronizar, boa ou não: o foco da janela espera 2 minutos a partir dela. */
  let lastTry = 0

  const chosen = (p: Perfil) => (state.user ? chosenHere(escolhidos(p), d.device().entries, d.knownItem) : [])
  const set = (patch: Partial<AccountState>) => {
    state = { ...state, ...patch }
    d.emit(state)
    return state
  }
  const codeOf = (e: unknown): AccountErrorCode => (e instanceof ErroConta ? e.codigo : 'rede')

  function getLogin(): LoginDesktop | null {
    if (!configured) return null
    login ||= criarLoginDesktop({ clientId: d.clientId, clientSecret: d.clientSecret, abrirNavegador: d.openBrowser, cofre: d.cofre, fetch: d.fetch, idioma: d.lang() })
    return login
  }

  const drive = (l: LoginDesktop) => criarDrive({ token: (forcar) => l.token(forcar), fetch: d.fetch })

  /**
   * Erro `sem-login`: sai da conta no estado, sem apagar o perfil local. O cofre só é apagado quando o Drive
   * recusou o token (401), e sem revogar no Google, para não tirar os outros computadores da conta.
   * Um `invalid_grant` já apagou o cofre em `token()`; cofre vazio ou ilegível não apaga nada.
   */
  async function lost(l: LoginDesktop, e: unknown) {
    if (e instanceof ErroConta && e.status === 401) await l.esquecer().catch(() => undefined)
    return set({ busy: null, error: 'sem-login', user: null, chosen: [] })
  }

  async function runSync() {
    const l = getLogin()
    if (!l || !state.user) return
    lastTry = Date.now()
    set({ busy: 'sync', error: null })
    try {
      const local = d.local.read()
      const dev = d.device()
      const id = d.local.deviceId()
      const withDevice = salvarDispositivo(local, deviceSnapshot(local, { id, ...dev }))
      const r = await sincronizar(drive(l), withDevice)
      d.local.write(r.perfil)
      set({ busy: null, lastSync: new Date().toISOString(), chosen: chosen(r.perfil) })
    } catch (e) {
      const code = codeOf(e)
      if (code === 'sem-login') await lost(l, e)
      else set({ busy: null, error: code })
    }
  }

  /** Sincroniza agora (uma por vez; quem chega durante uma sincronização espera a mesma). */
  function sync(): Promise<void> {
    syncing ||= runSync().finally(() => (syncing = null))
    return syncing
  }

  /** Junta várias mudanças seguidas (instalar, atualizar, remover) numa sincronização só. */
  function syncSoon() {
    if (!state.user) return
    if (timer) clearTimeout(timer)
    timer = setTimeout(() => {
      timer = null
      void sync()
    }, DEBOUNCE)
  }

  /** Foco da janela: sincroniza se a última tentativa (mesmo a que falhou) tem mais de 2 minutos. */
  function onFocus() {
    if (state.user && !state.busy && Date.now() - lastTry > FOCUS_GAP) void sync()
  }

  async function start() {
    const l = getLogin()
    if (!l) return
    const user = await l.usuario().catch(() => null)
    set({ user: user ? { nome: user.nome, email: user.email, ...(user.foto ? { foto: user.foto } : {}) } : null, chosen: user ? chosen(d.local.read()) : [] })
    loop ||= setInterval(() => void sync(), EVERY)
    if (user) await sync()
  }

  async function signIn() {
    const l = getLogin()
    if (!l || state.busy === 'login') return state
    set({ busy: 'login', error: null })
    try {
      const user = await l.entrar()
      set({ busy: null, user: { nome: user.nome, email: user.email, ...(user.foto ? { foto: user.foto } : {}) } })
      await sync()
    } catch (e) {
      set({ busy: null, error: codeOf(e) })
    }
    return state
  }

  function cancel() {
    login?.cancelar()
    return state
  }

  async function signOut(error: AccountErrorCode | null = null) {
    const l = getLogin()
    if (!l) return state
    set({ busy: 'logout' })
    await l.sair().catch(() => undefined)
    d.local.clear()
    return set({ busy: null, user: null, lastSync: null, chosen: [], error })
  }

  /** "Apagar meus dados do Drive": tira o arquivo do Drive, limpa a cópia local e sai da conta. */
  async function erase() {
    const l = getLogin()
    if (!l || !state.user) return state
    set({ busy: 'erase', error: null })
    try {
      await drive(l).apagar()
    } catch (e) {
      const code = codeOf(e)
      return code === 'sem-login' ? lost(l, e) : set({ busy: null, error: code })
    }
    return signOut()
  }

  function update(change: (p: Perfil) => Perfil) {
    if (!state.user) return state
    const next = change(d.local.read())
    d.local.write(next)
    set({ chosen: chosen(next) })
    syncSoon()
    return state
  }

  return {
    get: () => state,
    start,
    signIn,
    cancel,
    signOut: () => signOut(),
    sync: async () => (await sync(), state),
    syncSoon,
    onFocus,
    erase,
    /** "Dispensar" um item escolhido no site: sai do Meu setup em todos os computadores. */
    dismiss: (itemId: string) => update((p) => escolher(p, [itemId], false)),
    /** Skills levadas (ou tiradas) da tela "Na web". */
    webSent: (names: string[], itemId: string | null, on: boolean) => update((p) => names.reduce((acc, nome) => salvarEnvioWeb(acc, nome, { itemId: itemId || undefined, on }), p)),
    /** Recalcula os escolhidos depois de uma nova leitura do que está instalado. */
    refreshChosen: () => (state.user ? set({ chosen: chosen(d.local.read()) }) : state),
    stop() {
      if (loop) clearInterval(loop)
      if (timer) clearTimeout(timer)
      login?.cancelar()
    },
  }
}
