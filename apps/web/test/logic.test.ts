import { describe, expect, it, vi } from 'vitest'
import { languageScript } from '@/lib/i18n/language-script'
import { decodeCode as decodeCore, encodeSetup } from '@specialist-agent/core/codes'
import { buildPublicConfig } from '@/lib/config'
import { GPU_TABLES, parseGPU as coreParseGPU, pcKnown as corePcKnown, verdict as coreVerdict } from '@specialist-agent/core/hardware'
import { CATALOG, ITEMS, STAR_THRESHOLD, PACKS, THEMES, itemById } from '@/lib/catalog'
import { SYNONYMS, THEME_SYNONYMS } from '@specialist-agent/core/find-pack'
import { setupCode, codeIds, readCode } from '@/lib/codes'
import { BRAZIL_TIME_ZONES, detectLang } from '@/lib/i18n/detect'
import { crc16, pixPayload } from '@/features/support/pix'
import { findPack } from '@/features/find-pack/find'
import { normalizeRepo, submitPackUrl, DEFAULT_REPO } from '@/features/community/submit'
import { readCommunity } from '@/features/community/data'
import { filterEntries, emptyFilter } from '@specialist-agent/core/filters'
import { ITEM_ENTRIES, fromSaved, toSave } from '@/features/explore/filters'
import { detectOS, parseGPU } from '@/features/my-pc/gpu'
import { pcIsKnown, shortPc, longPc } from '@/features/my-pc/pc'
import { corePC, verdict, packVerdict } from '@/features/my-pc/verdict'
import { changeField } from '@/features/my-pc/PCDialog'
import { securityLevel, withRisk, checkStatus, summaryKey } from '@/features/security/security'
import { contextInfo, forInstall, resolveSetup } from '@/features/setup/resolve'
import { youTubeId, tutorialLink } from '@/features/setup/youtube'
import { hashRoute } from '@/features/layout/UrlEffects'
import { installCommand, managerAddress, installLink, setupLink, hasAgent } from '@/features/app/links'
import { EN, PT, pc } from './support'

describe('setup codes', () => {
  it('round-trips with the core SA- prefix and accepts the old ones', () => {
    const c = setupCode(['ollama', 'open-webui'])
    expect(c).toBe(encodeSetup(['ollama', 'open-webui']))
    expect(c.startsWith('SA-')).toBe(true)
    expect(codeIds(c)).toEqual(['ollama', 'open-webui'])
    expect(decodeCore(c)).toEqual(['ollama', 'open-webui'])
    expect(codeIds('PLUG-' + Buffer.from('ollama').toString('base64').replace(/=+$/, ''))).toEqual(['ollama'])
    expect(codeIds('SA-' + Buffer.from('ollama,nao-existe').toString('base64url'))).toEqual(['ollama'])
    expect(codeIds('qualquer coisa')).toEqual([])
  })
  it('readCode keeps apart the ids that are no longer in the catalog (shared-pack R3)', () => {
    expect(readCode('SA-' + Buffer.from('ollama,nao-existe,ollama,sumiu').toString('base64url'))).toEqual({ ids: ['ollama'], missing: ['nao-existe', 'sumiu'] })
    expect(readCode(setupCode(['ollama', 'open-webui']))).toEqual({ ids: ['ollama', 'open-webui'], missing: [] })
    expect(readCode('qualquer coisa')).toEqual({ ids: [], missing: [] })
  })
  it('app links to install and to a setup', () => {
    expect(installLink(['a', 'b'], 47821)).toBe('http://127.0.0.1:47821/?install=a,b')
    expect(setupLink(['ollama'], 47821)).toMatch(/^http:\/\/127\.0\.0\.1:47821\/\?code=SA-[\w-]+$/)
    expect(decodeCore(new URL(setupLink(['ollama', 'comfyui'], 47821)).searchParams.get('code'))).toEqual(['ollama', 'comfyui'])
  })
  it('the config has no code prefix: a custom brand.prefixoCodigo is ignored (setup-code-and-sharing R1)', () => {
    expect(buildPublicConfig({ brand: { prefixoCodigo: 'XYZ' } }).brand).not.toHaveProperty('prefixoCodigo')
    expect(managerAddress(47822)).toBe('http://127.0.0.1:47822/')
  })
})

describe('Pix', () => {
  it('CRC matches the Central Bank example', () => {
    expect(crc16('00020126580014br.gov.bcb.pix0136123e4567-e12b-12d1-a456-4266554400005204000053039865802BR5913Fulano de Tal6008BRASILIA62070503***6304')).toBe('1D3D')
  })
  it('well-formed copy-and-paste code, without accents and with the right CRC', () => {
    const pix = pixPayload({ key: 'teste@exemplo.com', name: 'Fulana Júlia', city: 'Sao Paulo' })
    expect(pix.startsWith('000201')).toBe(true)
    expect(pix).toContain('br.gov.bcb.pix')
    expect(pix).toContain('FULANA JULIA')
    expect(pix).toMatch(/6304[0-9A-F]{4}$/)
    expect(crc16(pix.slice(0, -4))).toBe(pix.slice(-4))
  })
})

describe('language', () => {
  it('?lang wins, then the saved choice, then the browser and the time zone', () => {
    expect(detectLang({ param: 'en', saved: 'pt', languages: ['pt-BR'], timeZone: 'America/Sao_Paulo' })).toBe('en')
    expect(detectLang({ param: 'pt-BR', saved: 'en', languages: ['en-US'] })).toBe('pt')
    expect(detectLang({ param: 'fr', saved: 'en', languages: ['pt-BR'] })).toBe('en')
    expect(detectLang({ saved: 'pt', languages: ['en-US'], timeZone: 'Europe/London' })).toBe('pt')
    expect(detectLang({ languages: ['en-US', 'pt-BR'], timeZone: 'America/New_York' })).toBe('pt')
    expect(detectLang({ languages: ['pt-PT'], timeZone: 'Europe/Lisbon' })).toBe('pt')
    expect(BRAZIL_TIME_ZONES.every((tz) => detectLang({ languages: ['en-US'], timeZone: tz }) === 'pt')).toBe(true)
    expect(BRAZIL_TIME_ZONES).toHaveLength(16)
    expect(detectLang({ languages: ['es-AR'], timeZone: 'America/Argentina/Buenos_Aires' })).toBe('en')
    expect(detectLang({})).toBe('en')
  })
  it('the script before the first paint trims the browser languages, like detectLang, and hides the body only for Portuguese (R4)', () => {
    const d = document.documentElement
    const languages = vi.spyOn(navigator, 'languages', 'get').mockReturnValue([' pt-BR'])
    const zone = vi.spyOn(Intl, 'DateTimeFormat').mockReturnValue({ resolvedOptions: () => ({ timeZone: 'Europe/London' }) } as never)
    try {
      // The generated HTML is in English: a Portuguese browser marks <html> and hides the body until React swaps the texts.
      d.lang = 'en'
      new Function(languageScript())()
      expect(d.lang).toBe('pt-BR')
      expect(d.classList.contains('lang-pending')).toBe(true)
      expect(detectLang({ languages: [' pt-BR'], timeZone: 'Europe/London' })).toBe('pt')
      // An English browser outside Brazil: the English HTML shows as it is.
      d.lang = 'en'
      d.classList.remove('lang-pending')
      languages.mockReturnValue(['en-GB'])
      new Function(languageScript())()
      expect(d.lang).toBe('en')
      expect(d.classList.contains('lang-pending')).toBe(false)
      expect(d.classList.contains('js')).toBe(true)
      // An English browser in a Brazil time zone opens in Portuguese, so the body is hidden (R3).
      zone.mockReturnValue({ resolvedOptions: () => ({ timeZone: 'America/Manaus' }) } as never)
      new Function(languageScript())()
      expect(d.lang).toBe('pt-BR')
      expect(d.classList.contains('lang-pending')).toBe(true)
    } finally {
      languages.mockRestore()
      zone.mockRestore()
      d.lang = 'en'
      d.classList.remove('lang-pending')
    }
  })
  it('?lang=en wins over a Portuguese browser in the script too: nothing is hidden (R1, R4)', () => {
    const d = document.documentElement
    const languages = vi.spyOn(navigator, 'languages', 'get').mockReturnValue(['pt-BR'])
    try {
      history.replaceState(null, '', '/?lang=en')
      d.lang = 'en'
      new Function(languageScript())()
      expect(d.lang).toBe('en')
      expect(d.classList.contains('lang-pending')).toBe(false)
      history.replaceState(null, '', '/?lang=pt')
      new Function(languageScript())()
      expect(d.lang).toBe('pt-BR')
      expect(d.classList.contains('lang-pending')).toBe(true)
    } finally {
      languages.mockRestore()
      history.replaceState(null, '', '/')
      d.lang = 'en'
      d.classList.remove('lang-pending')
    }
  })
  it('English catalog texts fall back to Portuguese when a translation is missing', () => {
    const withEn = ITEMS.find((m) => m.en?.what)!
    expect(EN.tx(withEn, 'what')).toBe(withEn.en!.what)
    expect(EN.tx({ what: 'Só em português' } as never, 'what')).toBe('Só em português')
    expect(EN.t('pk.prog', { n: 3, tot: 4 })).toBe('3 of 4 installed')
    expect(PT.tn('ex.count', 1)).not.toBe(PT.tn('ex.count', 2))
  })
})

describe('My PC and verdict', () => {
  it('reads the GPU name', () => {
    expect(parseGPU('ANGLE (NVIDIA GeForce RTX 3060 Direct3D11)')).toMatchObject({ brand: 'nvidia', gpu: 'RTX 3060', vram: '12', note: { k: 'pc.noteVar' } })
    expect(parseGPU('NVIDIA GeForce RTX 4060 Laptop GPU')).toMatchObject({ gpu: 'RTX 4060', vram: '8', lap: 1 })
    expect(parseGPU('AMD Radeon RX 7900 XTX')).toMatchObject({ brand: 'amd', vram: '24' })
    expect(parseGPU('Intel(R) UHD Graphics 630')).toMatchObject({ brand: 'intel', vram: '0', note: { k: 'pc.noteIntel' } })
    expect(parseGPU('Apple M2')).toMatchObject({ brand: 'apple' })
    expect(detectOS('Mozilla/5.0 (Windows NT 10.0; Win64; x64)')).toBe('win')
    expect(detectOS('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)')).toBe('mobile')
  })
  it('reads every model of the core GPU tables with the core memory', () => {
    const { NV, NVL, NV_VAR, AMD, ARC } = GPU_TABLES
    const names = [
      ...Object.keys(NV).map((k) => 'NVIDIA GeForce RTX ' + k.toUpperCase()),
      ...Object.keys(NVL).map((k) => 'NVIDIA GeForce RTX ' + k.toUpperCase() + ' Laptop GPU'),
      ...Object.keys(AMD).map((k) => 'AMD Radeon RX ' + k.toUpperCase()),
      ...Object.keys(ARC).map((k) => 'Intel(R) Arc(TM) ' + k.toUpperCase() + ' Graphics'),
    ]
    for (const name of names) {
      const site = parseGPU(name)
      const core = coreParseGPU(name)
      expect([name, site.brand, site.vram]).toEqual([name, core.brand, String(core.vram)])
    }
    for (const [k, [a, b]] of Object.entries(NV_VAR)) {
      expect(parseGPU('NVIDIA GeForce RTX ' + k.toUpperCase()).note).toEqual({ k: 'pc.noteVar', v: { a, b } })
      expect(coreParseGPU('NVIDIA GeForce RTX ' + k.toUpperCase()).note).toBe(`Existe versão de ${a} ou ${b} GB. Confira.`)
    }
    expect(parseGPU('Apple M6 Max').brand).toBe('apple')
    expect(parseGPU('Apple GPU').brand).toBe('')
  })
  it('same rules as the core package, with the same Portuguese texts', () => {
    const byId = Object.fromEntries(ITEMS.map((x) => [x.id, x])) as never
    const cases = [pc({ os: 'win', brand: 'nvidia', vram: '8', ram: '16' }), pc({ os: 'mac', brand: 'apple', ram: '16' }), pc({ os: 'mac', brand: 'apple' }), pc({ os: 'linux', brand: 'amd', vram: '0', ram: '8' }), pc({ os: 'win', brand: 'intel', vram: '0' }), pc({}), pc({ os: 'mobile' })]
    for (const p of cases) {
      const toCore = corePC(p)
      expect(pcIsKnown(p)).toBe(corePcKnown(toCore))
      for (const m of ITEMS) {
        const site = verdict(m, p, PT)
        const core = coreVerdict(m as never, toCore, byId)
        // the phone text says that only the setup is built on the site; the terminal never sees a phone
        if (site.t === PT.t('vd.pcT')) expect([m.id, site.k, core.k, core.t]).toEqual([m.id, 'none', 'none', 'Abra no computador'])
        else expect([m.id, site.k, site.t, site.d]).toEqual([m.id, core.k, core.t, core.d])
      }
    }
  })
  it('known cases', () => {
    const nv8 = pc({ os: 'win', brand: 'nvidia', vram: '8', ram: '16' })
    expect(verdict(itemById('framepack')!, nv8, PT).k).toBe('ok')
    expect(verdict(itemById('ltx-desktop')!, nv8, PT).k).toBe('no')
    expect(verdict(itemById('terminal-browser')!, nv8, PT).k).toBe('no')
    expect(verdict(itemById('framepack')!, pc({ os: 'mac', brand: 'apple', ram: '16' }), PT).k).toBe('no')
    expect(packVerdict(['addon', 'ok'])).toBe('ok')
    expect(packVerdict(['ok', 'slow', 'none'])).toBe('none')
  })
  it('describes the PC and clears the GPU when the person changes it by hand', () => {
    const p = pc({ os: 'win', brand: 'nvidia', vram: '12', ram: '32', gpu: 'RTX 3060' })
    expect(shortPc(p, PT)).toBe('RTX 3060 · 12 GB')
    expect(longPc(p, EN)).toContain('Windows')
    expect(changeField(p, 'brand', 'apple')).toMatchObject({ brand: 'apple', vram: '', gpu: '', src: 'manual' })
    expect(changeField(p, 'brand', 'none').vram).toBe('0')
    expect(changeField(p, 'ram', '64').gpu).toBe('RTX 3060')
  })
})

describe('Explore, setup and security', () => {
  it('saved filters: the current format and the previous one, without the search', () => {
    const old = fromSaved({ q: 'x', env: ['ccpc', 3], kind: ['mod'], stars: 2, sort: 'name', fits: true, novos: true, recent: true, perm: true })
    expect(old).toMatchObject({ q: '', f: { env: ['ccpc'], kind: ['mod'], license: ['MIT', 'Apache-2.0'] }, minStars: 1000, order: 'name', fits: true, newProjects: true, days: 90 })
    expect(fromSaved(null)).toEqual(emptyFilter())
    expect(fromSaved(toSave({ ...old, q: 'busca' }))).toEqual(old)
  })
  it('search in both languages, without accents and with typos', () => {
    const ctx = { now: Date.now() }
    const found = (q: string) => filterEntries(ITEM_ENTRIES, { ...emptyFilter(), q, newProjects: true }, ctx).list.some((e) => e.id === 'superpowers')
    expect(found('metodo')).toBe(true)
    expect(found('engineer')).toBe(true)
    expect(found('superpowrs')).toBe(true)
    expect(found('xyzzy')).toBe(false)
  })
  it('the count of hidden new projects follows the search and the filters', () => {
    const ctx = { now: Date.now(), starThreshold: STAR_THRESHOLD }
    const added = ITEMS.filter((m) => m.gh.stars < STAR_THRESHOLD)
    const hidden = (change: object) => filterEntries(ITEM_ENTRIES, { ...emptyFilter(), ...change }, ctx).counts.newProjects
    expect(added.length).toBeGreaterThan(0)
    expect(hidden({})).toBe(added.length)
    expect(hidden({ q: 'zzzqqqxx' })).toBe(0)
    expect(hidden({ f: { kind: [added[0]!.kind] } })).toBe(added.filter((m) => m.kind === added[0]!.kind).length)
    expect(hidden({ newProjects: true })).toBe(0)
  })
  it('dependencies come first and what is installed is left out, unless the person asks for it', () => {
    const withDep = ITEMS.find((m) => m.deps.length)!
    const r = resolveSetup([withDep.id])
    expect(r.ids.indexOf(withDep.deps[0])).toBeLessThan(r.ids.indexOf(withDep.id))
    expect(r.reason[withDep.deps[0]]).toBe(withDep.id)
    const pack = PACKS.find((p) => p.mods.length > 1)!
    const list = pack.mods.slice(0, 2).map((id) => itemById(id)!)
    expect(forInstall(list, (id) => id === pack.mods[0], false).map((m) => m.id)).toEqual([pack.mods[1]])
    expect(forInstall(list, (id) => id === pack.mods[0], true)).toHaveLength(2)
    expect(contextInfo([], PT).k).toBe('ok')
  })
  it('the curation review wins over the check', () => {
    const base = itemById('superpowers')!
    expect(securityLevel({ ...base, security: { level: 'risk', reviewed: { level: 'ok', note: 'Engano' } } })).toBe('ok')
    expect(securityLevel({ ...base, security: { level: 'ok', reviewed: { level: 'risk' } } })).toBe('risk')
    expect(securityLevel({ ...base, security: undefined })).toBe('')
    expect(withRisk([{ ...base, security: { level: 'risk' } }, base])).toHaveLength(1)
    expect(checkStatus({ id: 'oficial', ok: false })).toBe('na')
    expect(checkStatus({ id: 'conteudo', ok: false })).toBe('no')
  })
  it('the summary says the curation set the level when its review changed it (security-and-seals R4)', () => {
    const base = itemById('superpowers')!
    expect(summaryKey({ ...base, security: { level: 'ok', reviewed: { level: 'risk' } } })).toBe('security.sum.rev.risk')
    expect(summaryKey({ ...base, security: { level: 'risk', reviewed: { level: 'ok', note: 'Engano' } } })).toBe('security.sum.rev.ok')
    expect(summaryKey({ ...base, security: { level: 'risk', reviewed: { level: 'risk' } } })).toBe('security.sum.risk')
    expect(summaryKey({ ...base, security: { level: 'warning' } })).toBe('security.sum.warning')
    expect(summaryKey({ ...base, security: undefined })).toBe('')
  })
  it('YouTube: only a YouTube id or link', () => {
    expect(youTubeId('https://youtu.be/dQw4w9WgXcQ')).toBe('dQw4w9WgXcQ')
    expect(youTubeId('x" onload="alert(1)')).toBe('')
    expect(tutorialLink(undefined, 'Ollama').url).toBe('https://www.youtube.com/results?search_query=Ollama%20tutorial')
  })
  it('old links with # lead to the new pages', () => {
    expect(hashRoute('#explorar')).toBe('/explore')
    expect(hashRoute('#pacotes')).toBe('/packs')
    expect(hashRoute('#cursos/zero')).toBe('/')
    expect(hashRoute('#qualquer')).toBe('')
  })
  it('published agent and the install command for each system', () => {
    expect(hasAgent({ agent: { url: '' } })).toBe(false)
    expect(hasAgent({ agent: { url: 'https://github.com/HerbertJulio/specialist-agent/releases/download/v3.2.0/specialist-agent-3.2.0.tgz' } })).toBe(true)
    expect(installCommand('win', 'https://specialistagent.com.br/')).toBe('irm https://specialistagent.com.br/install.ps1 | iex')
    expect(installCommand('mac', 'https://specialistagent.com.br')).toBe('curl -fsSL https://specialistagent.com.br/install.sh | sh')
  })
})

describe('Find your pack', () => {
  const findPacks = (q: string) => findPack(q, PT, () => 'ok').pack
  it('finds the right pack in Portuguese and in English', () => {
    expect(findPacks('quero fazer jogos de Roblox')).toBe('jogos-roblox')
    expect(findPack('I want to make Roblox games', EN, () => 'ok').pack).toBe('jogos-roblox')
    expect(findPacks('criar jogos na Unity para celular')).toBe('jogos-unity')
    expect(findPacks('make games with Godot')).toBe('jogos-godot')
    expect(findPacks('dublar vídeos com a voz original')).toBe('dublagem')
    expect(findPacks('IA grátis no meu PC, sem internet')).toBe('ia-local')
    expect(findPacks('engenharia reversa de um binário')).toBe('reversa-pc')
    expect(findPacks('reverse engineering an APK')).toBe('reversa-android')
    expect(findPacks('quero entender como um app Android funciona')).toBe('reversa-android')
    expect(findPacks('descobrir a API de um site')).toBe('reversa-web')
    expect(findPacks('analisar firmware de roteador')).toBe('reversa-firmware')
    expect(findPacks('quero aprender CTF')).toBe('reversa-ctf')
  })
  it('every catalog category and theme has its synonyms in the tables', () => {
    expect(Object.keys(CATALOG.categories).filter((c) => !SYNONYMS[c])).toEqual([])
    expect(THEMES.filter((t) => !THEME_SYNONYMS[t])).toEqual([])
  })
  it('suggests other items outside the pack, and nothing when nothing matches', () => {
    const r = findPack('quero fazer jogos de Roblox', PT, () => 'ok')
    const pack = PACKS.find((p) => p.id === 'jogos-roblox')!
    expect(r.ids.length).toBeGreaterThan(0)
    expect(r.ids.some((id) => pack.mods.includes(id))).toBe(false)
    expect(findPack('xyzzy qwerty', PT, () => 'ok')).toEqual({ pack: '', ids: [] })
  })
})

describe('pack promises', () => {
  it('a pack only says it works in all of Claude when every item does', () => {
    for (const p of PACKS) if (/nos três Claude/.test(p.goal)) expect(p.mods.filter((id) => !['chat', 'ccweb', 'ccpc'].every((e) => (itemById(id)!.env as readonly string[]).includes(e))), p.id).toEqual([])
  })
})

describe('community', () => {
  it('default repository and issue link with the code and the items', () => {
    expect(normalizeRepo('')).toBe(DEFAULT_REPO)
    expect(normalizeRepo('https://github.com/fulano/repo/')).toBe('fulano/repo')
    const u = new URL(submitPackUrl('fulano/repo', 'SA-abc', ['Ollama', 'Open WebUI']))
    expect(u.pathname).toBe('/fulano/repo/issues/new')
    expect(u.searchParams.get('template')).toBe('pack.yml')
    expect(u.searchParams.get('codigo')).toBe('SA-abc')
    expect(u.searchParams.get('itens')).toBe('Ollama, Open WebUI')
    // A title left as it came still names the pack: the robot drops an empty one.
    expect(u.searchParams.get('title')).toBe('Pack: Ollama, Open WebUI')
    const long = new URL(submitPackUrl('fulano/repo', 'SA-abc', ['Ollama', 'Open WebUI', 'n8n', 'Kokoro', 'ComfyUI'])).searchParams.get('title')
    expect(long).toBe('Pack: Ollama, Open WebUI, n8n +2')
    expect(new URL(submitPackUrl('fulano/repo', 'SA-abc', ['x'.repeat(200)])).searchParams.get('title')!.length).toBeLessThanOrEqual(86)
  })
  it('in the browser, only packs with catalog items and GitHub links', () => {
    const list = readCommunity({
      packs: [
        { number: 1, title: 'Bom', author: { login: 'a', avatar: 'https://avatars.githubusercontent.com/u/1?v=4' }, url: 'https://github.com/x/y/issues/1', createdAt: '2026-11-01', items: ['ollama', 'nao-existe'] },
        { number: 2, title: 'Sem itens', url: 'https://github.com/x/y/issues/2', items: ['nao-existe'] },
        { number: 3, title: 'Link ruim', url: 'javascript:alert(1)', items: ['ollama'] },
        { number: 4, title: 'Avatar ruim', author: { login: 'b', avatar: 'https://evil.example/a.png' }, url: 'https://github.com/x/y/issues/4', items: ['ollama'] },
      ],
    })
    expect(list.map((p) => p.number)).toEqual([1, 4])
    expect(list[0].items).toEqual(['ollama'])
    expect(list[1].author.avatar).toBe('')
  })
})
