import { describe, expect, it } from 'vitest'
import { decodeCode as decodeCore } from '@specialist-agent/core/codes'
import { pcKnown as pcConhecidoCore, verdict as vereditoCore } from '@specialist-agent/core/hardware'
import { ITENS, LIMITE_ESTRELAS, PACKS, itemPorId } from '@/lib/catalogo'
import { codigoDoSetup, idsDoCodigo } from '@/lib/codigos'
import { FUSOS_BRASIL, detectLang } from '@/lib/i18n/detectar'
import { crc16, pixPayload } from '@/features/apoio/pix'
import { acharPack } from '@/features/achar-pack/achar'
import { normalizarRepo, urlEnviarPack, REPO_PADRAO } from '@/features/comunidade/enviar'
import { lerComunidade } from '@/features/comunidade/dados'
import { filterEntries, emptyFilter } from '@specialist-agent/core/filters'
import { ENTRADAS_ITENS, doSalvo, paraSalvar } from '@/features/explorar/filtros'
import { detectOS, parseGPU } from '@/features/meu-pc/gpu'
import { pcConhecido, pcCurto, pcLongo } from '@/features/meu-pc/pc'
import { veredito, vereditoPack } from '@/features/meu-pc/veredito'
import { mudarCampo } from '@/features/meu-pc/DialogoPC'
import { nivelSeg, comRisco, estadoCheck } from '@/features/seguranca/seguranca'
import { infoContexto, paraInstalar, resolver } from '@/features/setup/resolver'
import { idDoYouTube, linkTutorial } from '@/features/setup/youtube'
import { rotaDoHash } from '@/features/layout/EfeitosDeUrl'
import { comandoInstalar, enderecoGerenciador, linkInstalar, linkSetup, temAgente } from '@/features/app/links'
import { EN, PT, pc } from './apoio'

describe('códigos de setup', () => {
  it('vai e volta com o prefixo do config e aceita os antigos', () => {
    const c = codigoDoSetup(['ollama', 'open-webui'], 'SA')
    expect(c.startsWith('SA-')).toBe(true)
    expect(idsDoCodigo(c)).toEqual(['ollama', 'open-webui'])
    expect(decodeCore(c)).toEqual(['ollama', 'open-webui'])
    expect(idsDoCodigo('PLUG-' + Buffer.from('ollama').toString('base64').replace(/=+$/, ''))).toEqual(['ollama'])
    expect(idsDoCodigo('SA-' + Buffer.from('ollama,nao-existe').toString('base64url'))).toEqual(['ollama'])
    expect(idsDoCodigo('qualquer coisa')).toEqual([])
  })
  it('links do app para instalar e para um setup', () => {
    expect(linkInstalar(['a', 'b'], 47821)).toBe('http://127.0.0.1:47821/?instalar=a,b')
    expect(linkSetup(['ollama'], 'SA', 47821)).toMatch(/^http:\/\/127\.0\.0\.1:47821\/\?codigo=SA-[\w-]+$/)
    expect(enderecoGerenciador(47822)).toBe('http://127.0.0.1:47822/')
  })
})

describe('Pix', () => {
  it('CRC bate com o exemplo do Banco Central', () => {
    expect(crc16('00020126580014br.gov.bcb.pix0136123e4567-e12b-12d1-a456-4266554400005204000053039865802BR5913Fulano de Tal6008BRASILIA62070503***6304')).toBe('1D3D')
  })
  it('copia e cola bem formado, sem acento e com o CRC certo', () => {
    const pix = pixPayload({ chave: 'teste@exemplo.com', nome: 'Fulana Júlia', cidade: 'Sao Paulo' })
    expect(pix.startsWith('000201')).toBe(true)
    expect(pix).toContain('br.gov.bcb.pix')
    expect(pix).toContain('FULANA JULIA')
    expect(pix).toMatch(/6304[0-9A-F]{4}$/)
    expect(crc16(pix.slice(0, -4))).toBe(pix.slice(-4))
  })
})

describe('idioma', () => {
  it('?lang vence, depois a escolha salva, depois o navegador e o fuso', () => {
    expect(detectLang({ param: 'en', saved: 'pt', languages: ['pt-BR'], timeZone: 'America/Sao_Paulo' })).toBe('en')
    expect(detectLang({ param: 'pt-BR', saved: 'en', languages: ['en-US'] })).toBe('pt')
    expect(detectLang({ param: 'fr', saved: 'en', languages: ['pt-BR'] })).toBe('en')
    expect(detectLang({ saved: 'pt', languages: ['en-US'], timeZone: 'Europe/London' })).toBe('pt')
    expect(detectLang({ languages: ['en-US', 'pt-BR'], timeZone: 'America/New_York' })).toBe('pt')
    expect(detectLang({ languages: ['pt-PT'], timeZone: 'Europe/Lisbon' })).toBe('pt')
    expect(FUSOS_BRASIL.every((tz) => detectLang({ languages: ['en-US'], timeZone: tz }) === 'pt')).toBe(true)
    expect(FUSOS_BRASIL).toHaveLength(16)
    expect(detectLang({ languages: ['es-AR'], timeZone: 'America/Argentina/Buenos_Aires' })).toBe('en')
    expect(detectLang({})).toBe('en')
  })
  it('textos do catálogo em inglês caem para o português quando falta tradução', () => {
    const comEn = ITENS.find((m) => m.en?.what)!
    expect(EN.tx(comEn, 'what')).toBe(comEn.en!.what)
    expect(EN.tx({ what: 'Só em português' } as never, 'what')).toBe('Só em português')
    expect(EN.t('pk.prog', { n: 3, tot: 4 })).toBe('3 of 4 installed')
    expect(PT.tn('ex.count', 1)).not.toBe(PT.tn('ex.count', 2))
  })
})

describe('Meu PC e veredito', () => {
  it('lê o nome da placa', () => {
    expect(parseGPU('ANGLE (NVIDIA GeForce RTX 3060 Direct3D11)')).toMatchObject({ brand: 'nvidia', gpu: 'RTX 3060', vram: '12', note: { k: 'pc.noteVar' } })
    expect(parseGPU('NVIDIA GeForce RTX 4060 Laptop GPU')).toMatchObject({ gpu: 'RTX 4060', vram: '8', lap: 1 })
    expect(parseGPU('AMD Radeon RX 7900 XTX')).toMatchObject({ brand: 'amd', vram: '24' })
    expect(parseGPU('Intel(R) UHD Graphics 630')).toMatchObject({ brand: 'intel', vram: '0', note: { k: 'pc.noteIntel' } })
    expect(parseGPU('Apple M2')).toMatchObject({ brand: 'apple' })
    expect(detectOS('Mozilla/5.0 (Windows NT 10.0; Win64; x64)')).toBe('win')
    expect(detectOS('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)')).toBe('mobile')
  })
  it('mesmas regras do pacote core', () => {
    const casos = [pc({ os: 'win', brand: 'nvidia', vram: '8', ram: '16' }), pc({ os: 'mac', brand: 'apple', ram: '16' }), pc({ os: 'linux', brand: 'amd', vram: '0', ram: '8' }), pc({})]
    for (const p of casos) {
      const paraCore = { os: p.os || undefined, brand: p.brand, vram: p.vram === '' ? null : Number(p.vram), ram: p.ram === '' ? null : Number(p.ram) }
      expect(pcConhecido(p)).toBe(pcConhecidoCore(paraCore as never))
      for (const m of ITENS) expect([m.id, veredito(m, p, PT).k]).toEqual([m.id, vereditoCore(m as never, paraCore as never, Object.fromEntries(ITENS.map((x) => [x.id, x])) as never).k])
    }
  })
  it('casos conhecidos', () => {
    const nv8 = pc({ os: 'win', brand: 'nvidia', vram: '8', ram: '16' })
    expect(veredito(itemPorId('framepack')!, nv8, PT).k).toBe('ok')
    expect(veredito(itemPorId('ltx-desktop')!, nv8, PT).k).toBe('no')
    expect(veredito(itemPorId('terminal-browser')!, nv8, PT).k).toBe('no')
    expect(veredito(itemPorId('framepack')!, pc({ os: 'mac', brand: 'apple', ram: '16' }), PT).k).toBe('no')
    expect(vereditoPack(['addon', 'ok'])).toBe('ok')
    expect(vereditoPack(['ok', 'slow', 'none'])).toBe('none')
  })
  it('descreve o PC e limpa a placa quando a pessoa muda à mão', () => {
    const p = pc({ os: 'win', brand: 'nvidia', vram: '12', ram: '32', gpu: 'RTX 3060' })
    expect(pcCurto(p, PT)).toBe('RTX 3060 · 12 GB')
    expect(pcLongo(p, EN)).toContain('Windows')
    expect(mudarCampo(p, 'brand', 'apple')).toMatchObject({ brand: 'apple', vram: '', gpu: '', src: 'manual' })
    expect(mudarCampo(p, 'brand', 'none').vram).toBe('0')
    expect(mudarCampo(p, 'ram', '64').gpu).toBe('RTX 3060')
  })
})

describe('Explorar, setup e segurança', () => {
  it('filtros salvos: o formato atual e o de antes, sem a busca', () => {
    const antigo = doSalvo({ q: 'x', env: ['ccpc', 3], kind: ['mod'], stars: 2, sort: 'name', fits: true, novos: true, recent: true, perm: true })
    expect(antigo).toMatchObject({ q: '', f: { env: ['ccpc'], tipo: ['mod'], licenca: ['MIT', 'Apache-2.0'] }, estrelasMin: 1000, ordem: 'nome', cabe: true, novos: true, dias: 90 })
    expect(doSalvo(null)).toEqual(emptyFilter())
    expect(doSalvo(paraSalvar({ ...antigo, q: 'busca' }))).toEqual(antigo)
  })
  it('busca nos dois idiomas, sem acento e com erro de digitação', () => {
    const ctx = { agora: Date.now() }
    const achou = (q: string) => filterEntries(ENTRADAS_ITENS, { ...emptyFilter(), q, novos: true }, ctx).lista.some((e) => e.id === 'superpowers')
    expect(achou('metodo')).toBe(true)
    expect(achou('engineer')).toBe(true)
    expect(achou('superpowrs')).toBe(true)
    expect(achou('xyzzy')).toBe(false)
  })
  it('a conta de projetos novos escondidos segue a busca e os filtros', () => {
    const ctx = { agora: Date.now(), limiteEstrelas: LIMITE_ESTRELAS }
    const novos = ITENS.filter((m) => m.gh.estrelas < LIMITE_ESTRELAS)
    const escondidos = (mudanca: object) => filterEntries(ENTRADAS_ITENS, { ...emptyFilter(), ...mudanca }, ctx).contagens.novos
    expect(novos.length).toBeGreaterThan(0)
    expect(escondidos({})).toBe(novos.length)
    expect(escondidos({ q: 'zzzqqqxx' })).toBe(0)
    expect(escondidos({ f: { tipo: [novos[0]!.kind] } })).toBe(novos.filter((m) => m.kind === novos[0]!.kind).length)
    expect(escondidos({ novos: true })).toBe(0)
  })
  it('dependências entram antes e o que está instalado sai, a não ser que a pessoa peça', () => {
    const comDep = ITENS.find((m) => m.deps.length)!
    const r = resolver([comDep.id])
    expect(r.ids.indexOf(comDep.deps[0])).toBeLessThan(r.ids.indexOf(comDep.id))
    expect(r.porque[comDep.deps[0]]).toBe(comDep.id)
    const pack = PACKS.find((p) => p.mods.length > 1)!
    const lista = pack.mods.slice(0, 2).map((id) => itemPorId(id)!)
    expect(paraInstalar(lista, (id) => id === pack.mods[0], false).map((m) => m.id)).toEqual([pack.mods[1]])
    expect(paraInstalar(lista, (id) => id === pack.mods[0], true)).toHaveLength(2)
    expect(infoContexto([], PT).k).toBe('ok')
  })
  it('a revisão da curadoria vence a checagem', () => {
    const base = itemPorId('superpowers')!
    expect(nivelSeg({ ...base, seg: { nivel: 'risco', revisado: { nivel: 'ok', nota: 'Engano' } } })).toBe('ok')
    expect(nivelSeg({ ...base, seg: { nivel: 'ok', revisado: { nivel: 'risco' } } })).toBe('risco')
    expect(nivelSeg({ ...base, seg: undefined })).toBe('')
    expect(comRisco([{ ...base, seg: { nivel: 'risco' } }, base])).toHaveLength(1)
    expect(estadoCheck({ id: 'oficial', ok: false })).toBe('na')
    expect(estadoCheck({ id: 'conteudo', ok: false })).toBe('no')
  })
  it('YouTube: só id ou link do YouTube', () => {
    expect(idDoYouTube('https://youtu.be/dQw4w9WgXcQ')).toBe('dQw4w9WgXcQ')
    expect(idDoYouTube('x" onload="alert(1)')).toBe('')
    expect(linkTutorial(undefined, 'Ollama').url).toBe('https://www.youtube.com/results?search_query=Ollama%20tutorial')
  })
  it('links antigos com # levam às páginas novas', () => {
    expect(rotaDoHash('#explorar')).toBe('/explorar')
    expect(rotaDoHash('#pacotes')).toBe('/packs')
    expect(rotaDoHash('#cursos/zero')).toBe('/')
    expect(rotaDoHash('#qualquer')).toBe('')
  })
  it('agente publicado e o comando de instalação de cada sistema', () => {
    expect(temAgente({ agente: { url: '' } })).toBe(false)
    expect(temAgente({ agente: { url: 'https://github.com/HerbertJulio/specialist-agent/releases/download/v3.2.0/specialist-agent-3.2.0.tgz' } })).toBe(true)
    expect(comandoInstalar('win', 'https://specialistagent.com.br/')).toBe('irm https://specialistagent.com.br/instalar.ps1 | iex')
    expect(comandoInstalar('mac', 'https://specialistagent.com.br')).toBe('curl -fsSL https://specialistagent.com.br/instalar.sh | sh')
  })
})

describe('Ache o seu pack', () => {
  const achar = (q: string) => acharPack(q, PT, () => 'ok').pack
  it('acha o pack certo em português e em inglês', () => {
    expect(achar('quero fazer jogos de Roblox')).toBe('jogos-roblox')
    expect(acharPack('I want to make Roblox games', EN, () => 'ok').pack).toBe('jogos-roblox')
    expect(achar('criar jogos na Unity para celular')).toBe('jogos-unity')
    expect(achar('make games with Godot')).toBe('jogos-godot')
    expect(achar('dublar vídeos com a voz original')).toBe('dublagem')
    expect(achar('IA grátis no meu PC, sem internet')).toBe('ia-local')
    expect(achar('engenharia reversa de um binário')).toBe('reversa-pc')
    expect(achar('reverse engineering an APK')).toBe('reversa-android')
    expect(achar('quero entender como um app Android funciona')).toBe('reversa-android')
    expect(achar('descobrir a API de um site')).toBe('reversa-web')
    expect(achar('analisar firmware de roteador')).toBe('reversa-firmware')
    expect(achar('quero aprender CTF')).toBe('reversa-ctf')
  })
  it('sugere outros itens fora do pack e nada quando nada combina', () => {
    const r = acharPack('quero fazer jogos de Roblox', PT, () => 'ok')
    const pack = PACKS.find((p) => p.id === 'jogos-roblox')!
    expect(r.ids.length).toBeGreaterThan(0)
    expect(r.ids.some((id) => pack.mods.includes(id))).toBe(false)
    expect(acharPack('xyzzy qwerty', PT, () => 'ok')).toEqual({ pack: '', ids: [] })
  })
})

describe('comunidade', () => {
  it('repositório padrão e link da issue com o código e os itens', () => {
    expect(normalizarRepo('')).toBe(REPO_PADRAO)
    expect(normalizarRepo('https://github.com/fulano/repo/')).toBe('fulano/repo')
    const u = new URL(urlEnviarPack('fulano/repo', 'SA-abc', ['Ollama', 'Open WebUI']))
    expect(u.pathname).toBe('/fulano/repo/issues/new')
    expect(u.searchParams.get('template')).toBe('pack.yml')
    expect(u.searchParams.get('codigo')).toBe('SA-abc')
    expect(u.searchParams.get('itens')).toBe('Ollama, Open WebUI')
  })
  it('no navegador, só packs com itens do catálogo e links do GitHub', () => {
    const lista = lerComunidade({
      packs: [
        { numero: 1, titulo: 'Bom', autor: { login: 'a', avatar: 'https://avatars.githubusercontent.com/u/1?v=4' }, url: 'https://github.com/x/y/issues/1', criadoEm: '2026-11-01', itens: ['ollama', 'nao-existe'] },
        { numero: 2, titulo: 'Sem itens', url: 'https://github.com/x/y/issues/2', itens: ['nao-existe'] },
        { numero: 3, titulo: 'Link ruim', url: 'javascript:alert(1)', itens: ['ollama'] },
        { numero: 4, titulo: 'Avatar ruim', autor: { login: 'b', avatar: 'https://evil.example/a.png' }, url: 'https://github.com/x/y/issues/4', itens: ['ollama'] },
      ],
    })
    expect(lista.map((p) => p.numero)).toEqual([1, 4])
    expect(lista[0].itens).toEqual(['ollama'])
    expect(lista[1].autor.avatar).toBe('')
  })
})
