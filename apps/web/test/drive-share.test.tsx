// Send and open a pack through Google Drive (docs/specs/site/drive-share.md), with a fake Google, Picker and Drive.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { SCOPES } from '@specialist-agent/sync/google'
import { findCode, setupCode } from '@/lib/codes'
import { buildPublicConfig, driveShareOn, type PublicConfig } from '@/lib/config'
import { readState } from '@/lib/state'
import { TEXTS } from '@/lib/i18n/texts'
import { drive as DRIVE_TEXTS } from '@/lib/i18n/texts/drive'
import { AccountButton } from '@/features/account/AccountButton'
import { useAccount } from '@/features/account/AccountProvider'
import { DRIVE_FILE_SCOPE, type PickerResponse } from '@/features/drive/drive-file'
import { OpenFromDrive } from '@/features/drive/DriveButtons'
import { Packs } from '@/features/packs/Packs'
import { ReceivedPack } from '@/features/packs/ReceivedPack'
import { Share } from '@/features/setup/Share'
import { PT, Providers } from './support'

const router = vi.hoisted(() => ({ push: vi.fn(), replace: vi.fn() }))
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: router.push, replace: router.replace, prefetch: vi.fn() }),
  usePathname: () => '/',
}))

const CLIENT = 'teste.apps.googleusercontent.com'
const APP_ID = '906855993915'
const KEY = 'AIzaFakeBrowserKeyForTests_0123456789'
const configWith = (account: Record<string, string>, key = '') => buildPublicConfig({ account }, {}, {}, { SA_GOOGLE_PICKER_KEY: key })
const ON = configWith({ googleClientIdWeb: CLIENT, googlePickerAppId: APP_ID }, KEY)
const CODE = setupCode(['ollama', 'open-webui'])
const LINK = `https://specialistagent.com.br/pack?c=${encodeURIComponent(CODE)}`

interface DriveClient {
  scope: string
  include_granted_scopes: boolean
}

/** Fake Google: the sign-in client, the drive.file client, the Picker and Drive. */
function fakeGoogle() {
  const g = {
    signInScopes: [] as string[],
    driveClients: [] as DriveClient[],
    driveAsks: [] as { prompt?: string; login_hint?: string }[],
    /** What the drive.file popup answers: a token (with this scope), the popup closed, or the popup blocked by the browser. */
    driveAnswer: 'ok' as 'ok' | 'closed' | 'blocked',
    driveScope: DRIVE_FILE_SCOPE,
    /** The drive.file token the popup gives; every one starts with "dtok". */
    driveToken: 'dtok',
    user: { sub: '42', email: 'ana@exemplo.com', name: 'Ana' },
    picker: [] as Record<string, unknown>[],
    /** null: the Picker stays open and never answers. */
    pickerAnswer: { action: 'picked', docs: [{ id: 'p1', name: 'Pack do Specialist Agent.txt' }] } as PickerResponse | null,
    pickedText: `Pack do Specialist Agent\n\nSAP-perfil-nao-conta\nAbra este link:\n${LINK}\n`,
    uploadStatus: 200,
    offline: false,
    requests: [] as { url: string; method: string; auth: string; body?: string }[],
  }
  class PickerBuilder {
    o: Record<string, unknown> = {}
    addView(v: unknown) { this.o.view = v; return this }
    setOAuthToken(t: string) { this.o.token = t; return this }
    setDeveloperKey(k: string) { this.o.key = k; return this }
    setAppId(a: string) { this.o.appId = a; return this }
    setLocale(l: string) { this.o.locale = l; return this }
    setTitle(t: string) { this.o.title = t; return this }
    setCallback(cb: (r: PickerResponse) => void) { this.o.cb = cb; return this }
    build() {
      const o = this.o
      g.picker.push(o)
      return {
        setVisible: () => {
          const cb = o.cb as (r: PickerResponse) => void
          cb({ action: 'loaded' })
          const answer = g.pickerAnswer
          if (answer) setTimeout(() => cb(answer), 0)
        },
      }
    }
  }
  class DocsView {
    types = ''
    constructor(public id?: string) {}
    setMimeTypes(t: string) { this.types = t; return this }
  }
  const f = vi.fn(async (entry: RequestInfo | URL, init: RequestInit = {}) => {
    const url = String(entry)
    const method = init.method || 'GET'
    const auth = String((init.headers as Record<string, string> | undefined)?.Authorization || '')
    g.requests.push({ url, method, auth, body: typeof init.body === 'string' ? init.body : undefined })
    const driveToken = auth.startsWith('Bearer dtok')
    if (g.offline && driveToken) throw new TypeError('Failed to fetch')
    if (url.includes('/userinfo')) return Response.json(g.user)
    if (url.includes('/revoke')) return new Response('')
    if (driveToken) {
      if (url.includes('/upload/drive/v3/files')) {
        if (g.uploadStatus !== 200) return new Response('no', { status: g.uploadStatus })
        return Response.json({ id: 'd1', webViewLink: 'https://drive.google.com/file/d/d1/view?usp=drivesdk' })
      }
      if (url.includes('/files/p1?alt=media')) return new Response(g.pickedText)
      return new Response('?', { status: 500 })
    }
    // The sign-in sync: an empty Drive, so the local setup stays as it is.
    if (url.includes('/upload/drive/v3/files')) return Response.json({ id: 'f1' })
    if (url.includes('alt=media')) return new Response('', { status: 404 })
    if (url.includes('/drive/v3/files')) return Response.json({ files: [] })
    return new Response('?', { status: 500 })
  })
  const google = {
    accounts: {
      oauth2: {
        initTokenClient: (cfg: DriveClient & { callback: (r: object) => void; error_callback?: (e: { type: string }) => void }) => {
          if (cfg.scope === DRIVE_FILE_SCOPE) {
            g.driveClients.push({ scope: cfg.scope, include_granted_scopes: cfg.include_granted_scopes })
            return {
              requestAccessToken: (o: { prompt?: string; login_hint?: string } = {}) => {
                g.driveAsks.push(o)
                if (g.driveAnswer === 'closed') cfg.error_callback?.({ type: 'popup_closed' })
                else if (g.driveAnswer === 'blocked') cfg.error_callback?.({ type: 'popup_failed_to_open' })
                else cfg.callback({ access_token: g.driveToken, expires_in: 3600, scope: g.driveScope })
              },
            }
          }
          g.signInScopes.push(cfg.scope)
          return { requestAccessToken: () => cfg.callback({ access_token: 'tok', expires_in: 3600, scope: SCOPES.join(' ') }) }
        },
      },
    },
    picker: { PickerBuilder, DocsView, ViewId: { DOCS: 'all' } },
  }
  return { g, f, google }
}

let fake: ReturnType<typeof fakeGoogle>
const openTab = vi.fn()
beforeEach(() => {
  fake = fakeGoogle()
  vi.stubGlobal('fetch', fake.f)
  vi.stubGlobal('open', openTab)
  ;(window as unknown as { google: unknown }).google = fake.google
})
afterEach(() => {
  vi.unstubAllGlobals()
  delete (window as unknown as { google?: unknown }).google
  openTab.mockReset()
  router.push.mockReset()
  history.replaceState(null, '', '/')
})

const saveButton = () => screen.queryByRole('button', { name: 'Salvar no Google Drive' })
const openButton = () => screen.queryByRole('button', { name: 'Abrir um pack do Drive' })

async function signIn() {
  fireEvent.click(screen.getByRole('button', { name: 'Entrar com Google' }))
  await waitFor(() => expect(screen.getByRole('link', { name: /Minha conta: ana@exemplo.com/ })).toBeTruthy())
}

/** The account page's "Sair", without the rest of the page (site/account-page.md R6). */
function SignOut() {
  const account = useAccount()
  return account.user ? <button onClick={() => void account.signOut()}>Sair</button> : null
}

function renderShare(config: PublicConfig = ON, onCode = vi.fn()) {
  render(
    <Providers config={config}>
      <AccountButton />
      <SignOut />
      <Share code={CODE} />
      <OpenFromDrive onCode={onCode} />
    </Providers>,
  )
  return onCode
}

describe('Drive share: config (R1)', () => {
  it('on only with the client ID, the app id (digits) and the key from the build variable', () => {
    expect(driveShareOn(ON)).toBe(true)
    expect(ON.account).toEqual({ googleClientIdWeb: CLIENT, googlePickerAppId: APP_ID, googlePickerKey: KEY })
    expect(driveShareOn(configWith({ googleClientIdWeb: CLIENT }, KEY))).toBe(false)
    expect(driveShareOn(configWith({ googleClientIdWeb: CLIENT, googlePickerAppId: APP_ID }))).toBe(false)
    expect(driveShareOn(configWith({ googlePickerAppId: APP_ID }, KEY))).toBe(false)
    // the app id is the project number, digits only
    expect(configWith({ googlePickerAppId: 'meu-projeto' }).account.googlePickerAppId).toBe('')
    // a key written in the config file is never read: only the build variable counts
    expect(configWith({ googleClientIdWeb: CLIENT, googlePickerAppId: APP_ID, googlePickerKey: KEY }).account.googlePickerKey).toBe('')
    expect(configWith({}, 'not a key!').account.googlePickerKey).toBe('')
  })

  it('the repository config has no key, so the published site keeps it off until the owner sets the variable', () => {
    const real = JSON.parse(readFileSync(join(__dirname, '..', '..', '..', 'data/config.json'), 'utf8'))
    expect(JSON.stringify(real)).not.toMatch(/AIza|googlePickerKey/)
    expect(driveShareOn(buildPublicConfig(real))).toBe(false)
  })
})

describe('Drive share: hidden until configured and connected (R1)', () => {
  it('no client ID: nothing shows', () => {
    renderShare(buildPublicConfig({}))
    expect(saveButton()).toBeNull()
    expect(openButton()).toBeNull()
  })

  for (const [what, config] of [
    ['no app id', configWith({ googleClientIdWeb: CLIENT }, KEY)],
    ['no browser key', configWith({ googleClientIdWeb: CLIENT, googlePickerAppId: APP_ID })],
  ] as const) {
    it(`${what}: hidden even signed in, and no drive.file client`, async () => {
      renderShare(config)
      await signIn()
      expect(saveButton()).toBeNull()
      expect(openButton()).toBeNull()
      expect(fake.g.driveClients).toEqual([])
    })
  }

  it('configured but not signed in: hidden, and nothing asked', async () => {
    renderShare()
    await act(async () => new Promise((r) => setTimeout(r, 20)))
    expect(screen.getByRole('button', { name: 'Entrar com Google' })).toBeTruthy()
    expect(saveButton()).toBeNull()
    expect(openButton()).toBeNull()
    expect(fake.g.driveAsks).toEqual([])
  })

  it('on /packs it is hidden without the feature, and the page needs no router for it', () => {
    render(<Providers><Packs /></Providers>)
    expect(openButton()).toBeNull()
  })
})

describe('Drive share: drive.file only in the click, in memory (R2, R3)', () => {
  it('signing in never asks for drive.file; its own client with include_granted_scopes false asks only on the click', async () => {
    renderShare()
    await signIn()
    expect(fake.g.signInScopes).toEqual([SCOPES.join(' ')])
    expect(fake.g.signInScopes[0]).not.toContain('drive.file')
    await waitFor(() => expect(saveButton()).toBeTruthy())
    expect(openButton()).toBeTruthy()
    // the client is ready, but nothing was asked yet
    await waitFor(() => expect(fake.g.driveClients).toEqual([{ scope: DRIVE_FILE_SCOPE, include_granted_scopes: false }]))
    expect(fake.g.driveAsks).toEqual([])
    await act(async () => fireEvent.click(saveButton()!))
    expect(fake.g.driveAsks).toEqual([{ prompt: '', login_hint: 'ana@exemplo.com' }])
  })

  it('the token is never stored and is reused while valid', async () => {
    renderShare()
    await signIn()
    await waitFor(() => expect(saveButton()).toBeTruthy())
    await act(async () => fireEvent.click(saveButton()!))
    await screen.findByText('Abrir no Google Drive')
    await act(async () => fireEvent.click(saveButton()!))
    await waitFor(() => expect(fake.g.requests.filter((r) => r.auth === 'Bearer dtok').length).toBe(2))
    expect(fake.g.driveAsks.length).toBe(1)
    const stored = [...Object.keys(localStorage).map((k) => localStorage.getItem(k)), ...Object.keys(sessionStorage).map((k) => sessionStorage.getItem(k))].join('\n')
    expect(stored).not.toContain('dtok')
    expect(stored).not.toContain('drive.file')
  })

  it('signing out forgets the token without revoking it: the next account asks again with its own e-mail and never uses the old token', async () => {
    renderShare()
    await signIn()
    await waitFor(() => expect(saveButton()).toBeTruthy())
    await act(async () => fireEvent.click(saveButton()!))
    await screen.findByText('Abrir no Google Drive')
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Sair' })))
    await waitFor(() => expect(saveButton()).toBeNull())
    // dropped, never revoked: the revocation would end the manager's session too (R3)
    expect(fake.g.requests.some((r) => r.url.includes('/revoke'))).toBe(false)
    // another person signs in on the same tab
    fake.g.user = { sub: '43', email: 'bia@exemplo.com', name: 'Bia' }
    fake.g.driveToken = 'dtok-bia'
    fireEvent.click(screen.getByRole('button', { name: 'Entrar com Google' }))
    await waitFor(() => expect(screen.getByRole('link', { name: /Minha conta: bia@exemplo.com/ })).toBeTruthy())
    await waitFor(() => expect(saveButton()).toBeTruthy())
    // the link of the file Ana saved does not show for Bia
    expect(screen.queryByText('Abrir no Google Drive')).toBeNull()
    const before = fake.g.requests.length
    await act(async () => fireEvent.click(saveButton()!))
    await screen.findByText('Abrir no Google Drive')
    expect(fake.g.driveAsks).toEqual([
      { prompt: '', login_hint: 'ana@exemplo.com' },
      { prompt: '', login_hint: 'bia@exemplo.com' },
    ])
    const after = fake.g.requests.slice(before)
    expect(after.some((r) => r.auth === 'Bearer dtok')).toBe(false)
    expect(after.some((r) => r.url.includes('/upload/') && r.auth === 'Bearer dtok-bia')).toBe(true)
  })

  it('signing out in another tab forgets the token too', async () => {
    renderShare()
    await signIn()
    await waitFor(() => expect(saveButton()).toBeTruthy())
    await act(async () => fireEvent.click(saveButton()!))
    await screen.findByText('Abrir no Google Drive')
    await act(async () => {
      localStorage.removeItem('sa-account')
      window.dispatchEvent(new StorageEvent('storage', { key: 'sa-account' }))
    })
    await waitFor(() => expect(saveButton()).toBeNull())
    expect(openButton()).toBeNull()
    expect(screen.getByRole('button', { name: 'Entrar com Google' })).toBeTruthy()
    expect(fake.g.requests.some((r) => r.url.includes('/revoke'))).toBe(false)
  })

  it('a token without drive.file is dropped, not revoked, and becomes the denied toast', async () => {
    fake.g.driveScope = 'openid'
    renderShare()
    await signIn()
    await waitFor(() => expect(saveButton()).toBeTruthy())
    await act(async () => fireEvent.click(saveButton()!))
    await screen.findByText(PT.t('drive.error.denied'))
    expect(fake.g.requests.some((r) => r.url.includes('/revoke'))).toBe(false)
    expect(fake.g.requests.some((r) => r.url.includes('/upload/') && r.auth === 'Bearer dtok')).toBe(false)
  })
})

describe('Drive share: saving to Drive (R4)', () => {
  it('creates a text file with the /pack?c= link and the code, opens it in Drive and keeps the link', async () => {
    renderShare()
    await signIn()
    await waitFor(() => expect(saveButton()).toBeTruthy())
    await act(async () => fireEvent.click(saveButton()!))
    const link = await screen.findByText('Abrir no Google Drive')
    expect(link.getAttribute('href')).toBe('https://drive.google.com/file/d/d1/view?usp=drivesdk')
    expect(link.getAttribute('rel')).toContain('noopener')
    expect(openTab).toHaveBeenCalledWith('https://drive.google.com/file/d/d1/view?usp=drivesdk', '_blank', 'noopener')
    expect(screen.getByText(PT.t('drive.saved'))).toBeTruthy()
    const upload = fake.g.requests.find((r) => r.url.includes('/upload/drive/v3/files') && r.auth === 'Bearer dtok')!
    expect(upload.method).toBe('POST')
    expect(upload.url).toContain('uploadType=multipart')
    expect(upload.body).toContain(JSON.stringify({ name: 'Pack do Specialist Agent.txt', mimeType: 'text/plain' }))
    expect(upload.body).toContain(`${location.origin}/pack?c=${encodeURIComponent(CODE)}`)
    expect(upload.body).toContain(`Código: ${CODE}`)
    // the file it wrote opens a pack again
    expect(findCode(upload.body!)).toBe(CODE)
  })
})

describe('Drive share: opening a pack from Drive (R5, R6)', () => {
  it('on /packs, the picked file opens its /pack?c= preview', async () => {
    render(
      <Providers config={ON}>
        <AccountButton />
        <Packs />
      </Providers>,
    )
    await signIn()
    await waitFor(() => expect(openButton()).toBeTruthy())
    await act(async () => fireEvent.click(openButton()!))
    await waitFor(() => expect(router.push).toHaveBeenCalledWith(`/pack?c=${encodeURIComponent(CODE)}`))
    const p = fake.g.picker[0]
    expect(p).toMatchObject({ token: 'dtok', key: KEY, appId: APP_ID, locale: 'pt-BR', title: PT.t('drive.pickTitle') })
    expect((p.view as { types: string }).types).toBe('text/plain')
    const read = fake.g.requests.find((r) => r.url.includes('/files/p1?alt=media'))!
    expect(read.auth).toBe('Bearer dtok')
    expect(readState().setup).toEqual([])
  })

  it('on /pack, the preview opens in place and nothing goes into the setup before the accept', async () => {
    history.replaceState(null, '', '/pack')
    render(
      <Providers config={ON}>
        <AccountButton />
        <ReceivedPack />
      </Providers>,
    )
    await signIn()
    await waitFor(() => expect(openButton()).toBeTruthy())
    await act(async () => fireEvent.click(openButton()!))
    const add = await screen.findByRole('button', { name: 'Pôr no meu setup' })
    expect(new URLSearchParams(location.search).get('c')).toBe(CODE)
    expect(readState().setup).toEqual([])
    await act(async () => fireEvent.click(add))
    expect(readState().setup).toEqual(expect.arrayContaining(['ollama', 'open-webui']))
  })

  it('while the Picker is open, the button is busy and a short status says so', async () => {
    fake.g.pickerAnswer = null
    renderShare()
    await signIn()
    await waitFor(() => expect(openButton()).toBeTruthy())
    expect(screen.queryByText(PT.t('drive.busy'))).toBeNull()
    await act(async () => fireEvent.click(openButton()!))
    await waitFor(() => expect(fake.g.picker.length).toBe(1))
    expect(openButton()!.getAttribute('aria-busy')).toBe('true')
    expect((openButton() as HTMLButtonElement).disabled).toBe(true)
    expect(screen.getByText(PT.t('drive.busy')).getAttribute('role')).toBe('status')
  })

  it('closing the Picker does nothing', async () => {
    fake.g.pickerAnswer = { action: 'cancel' }
    const onCode = renderShare()
    await signIn()
    await waitFor(() => expect(openButton()).toBeTruthy())
    await act(async () => fireEvent.click(openButton()!))
    await waitFor(() => expect(fake.g.picker.length).toBe(1))
    await act(async () => new Promise((r) => setTimeout(r, 20)))
    expect(onCode).not.toHaveBeenCalled()
    expect(fake.g.requests.some((r) => r.url.includes('alt=media') && r.auth === 'Bearer dtok')).toBe(false)
    expect(screen.queryByText(PT.t('drive.noCode'))).toBeNull()
  })

  it('a file with no valid code shows the toast and changes nothing', async () => {
    fake.g.pickedText = 'só um texto qualquer, SAP-abc e SA-!!!'
    const onCode = renderShare()
    await signIn()
    await waitFor(() => expect(openButton()).toBeTruthy())
    await act(async () => fireEvent.click(openButton()!))
    await screen.findByText(PT.t('drive.noCode'))
    expect(onCode).not.toHaveBeenCalled()
    expect(readState().setup).toEqual([])
  })
})

describe('Drive share: errors (R7)', () => {
  it('popup closed: canceled toast', async () => {
    fake.g.driveAnswer = 'closed'
    renderShare()
    await signIn()
    await waitFor(() => expect(saveButton()).toBeTruthy())
    await act(async () => fireEvent.click(saveButton()!))
    await screen.findByText(PT.t('drive.error.canceled'))
  })

  it('the browser blocks the Google window: blocked toast, not denied', async () => {
    fake.g.driveAnswer = 'blocked'
    renderShare()
    await signIn()
    await waitFor(() => expect(openButton()).toBeTruthy())
    await act(async () => fireEvent.click(openButton()!))
    await screen.findByText(PT.t('drive.error.blocked'))
    expect(screen.queryByText(PT.t('drive.error.denied'))).toBeNull()
  })

  it('no connection: network toast', async () => {
    fake.g.offline = true
    renderShare()
    await signIn()
    await waitFor(() => expect(saveButton()).toBeTruthy())
    await act(async () => fireEvent.click(saveButton()!))
    await screen.findByText(PT.t('drive.error.network'))
  })

  it('Drive refuses the token: signed-out toast, and the next click asks again', async () => {
    fake.g.uploadStatus = 401
    renderShare()
    await signIn()
    await waitFor(() => expect(saveButton()).toBeTruthy())
    await act(async () => fireEvent.click(saveButton()!))
    await screen.findByText(PT.t('drive.error.signed-out'))
    expect(fake.g.driveAsks.length).toBe(1)
    fake.g.uploadStatus = 200
    await act(async () => fireEvent.click(saveButton()!))
    await screen.findByText('Abrir no Google Drive')
    expect(fake.g.driveAsks.length).toBe(2)
  })

  it('any other answer: google toast', async () => {
    fake.g.uploadStatus = 500
    renderShare()
    await signIn()
    await waitFor(() => expect(saveButton()).toBeTruthy())
    await act(async () => fireEvent.click(saveButton()!))
    await screen.findByText(PT.t('drive.error.google'))
  })
})

describe('Drive share: finding the code in a file (R5)', () => {
  const plug = setupCode(['ollama'])
  it('a code alone, a link (encoded or not) and the first valid one', () => {
    expect(findCode(plug)).toBe(plug)
    expect(findCode(`veja ${LINK} aqui`)).toBe(CODE)
    expect(findCode(`https://specialistagent.com.br/pack?c=${CODE}`)).toBe(CODE)
    expect(findCode(`SA-naoexiste\n${plug}\n${CODE}`)).toBe(plug)
  })
  it('SAP- (a profile), a code inside a longer word and a text with no code give ""', () => {
    expect(findCode('SAP-' + Buffer.from('ollama').toString('base64url'))).toBe('')
    expect(findCode('xSA-' + Buffer.from('ollama').toString('base64url'))).toBe('')
    expect(findCode('nada aqui')).toBe('')
    expect(findCode('')).toBe('')
  })
})

describe('Drive share: texts (R10)', () => {
  it('every text in Portuguese and English, without "seguro" or "safe"', () => {
    const keys = Object.keys(DRIVE_TEXTS) as (keyof typeof DRIVE_TEXTS)[]
    expect(keys.length).toBeGreaterThan(10)
    for (const k of keys) {
      const [pt, en] = TEXTS[k]
      expect(pt.length).toBeGreaterThan(0)
      expect(en.length).toBeGreaterThan(0)
      expect(pt).not.toBe(en)
      expect(`${pt} ${en}`).not.toMatch(/\b(seguro|segura|safe|secure)\b/i)
    }
    expect(TEXTS['drive.save'][1]).toBe('Save to Google Drive')
    expect(TEXTS['drive.open'][1]).toBe('Open a pack from Drive')
  })
})
