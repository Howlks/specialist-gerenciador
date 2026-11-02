// Comandos do terminal: catalogo, combos, instalar, pc, pro, ajuda e versão.
import { existsSync, readFileSync } from 'node:fs'
import { runMcp } from './mcp.mjs'
import { join, dirname } from 'node:path'
import { homedir } from 'node:os'
import { fileURLToPath } from 'node:url'
import { c, say, fail, wrap, field, tilde, fmtStars, fmtDate, relTime, daysAgo, ask, isYes, BRAND, CLI } from './ui.mjs'
import { COMMANDS, UsageError, parseArgs, checkFlags } from './args.mjs'
import { printHelp } from './help.mjs'
import {
  CatalogError, CACHE_PATH, loadCatalog, catalogUrl, downloadCatalog, saveCache, indexCatalog, isNew, kindLabel, byStars,
  whereShort, whereLong, matchesSearch, resolveChoice, licenseInfo,
} from './catalog.mjs'
import { encodeSetup } from './codes.mjs'
import { resolveTargets, resolveDeps, suggest } from './resolve.mjs'
import { OS_NAMES, currentOS, parseOS, detectHardware, applyOverrides, verdict, pcKnown, torchFor, describeGPU } from './hardware.mjs'
import { PRE_ORDER, PRE_LABELS, hasPrereq, commandExists } from './prereqs.mjs'
import { defaultBase, buildPlan, printPlan, executePlan, itemSteps, printSteps, runText, hasTorch } from './install.mjs'
import { runPro } from './pro.mjs'

const HERE = dirname(fileURLToPath(import.meta.url))

export function readVersion() {
  const file = join(HERE, '..', 'package.json')
  try {
    if (existsSync(file)) return 'v' + JSON.parse(readFileSync(file, 'utf8')).version
  } catch {}
  return 'versão de desenvolvimento'
}

function catalogNote(res) {
  const when = `dados de ${fmtDate(res.catalog.atualizadoEm)}`
  return res.source === 'cache' ? `${when}, cópia baixada em ${tilde(res.path)}` : when
}

// Carrega o catálogo. Com --atualizar, baixa um novo antes (nunca sem pedir).
async function getCatalog(flags) {
  let res = loadCatalog()
  if (res.cacheProblem) say(c.yellow(`  A cópia baixada do catálogo (${tilde(res.cacheProblem)}) está com problema; usei a que vem com o programa.`))
  if (!flags.atualizar) return res
  const url = catalogUrl(res.catalog)
  if (!url) {
    say(c.yellow(wrap('Não há endereço para baixar um catálogo novo. Defina a variável SPECIALIST_CATALOG_URL com um endereço https.', 2)))
    return res
  }
  say(c.dim(`  Baixando o catálogo de ${url}...`))
  try {
    const { catalog, text } = await downloadCatalog(url)
    saveCache(text, CACHE_PATH)
    res = { catalog, source: 'cache', path: CACHE_PATH }
    say(c.green(`  ✓ Catálogo atualizado: ${catalog.itens.length} projetos, dados de ${fmtDate(catalog.atualizadoEm)}.`))
  } catch (err) {
    say(c.yellow(`  Não consegui atualizar o catálogo: ${err.message}. Vou usar o que já está no computador.`))
    if (err.details) err.details.slice(0, 5).forEach((d) => say(c.dim('    - ' + d)))
  }
  return res
}

function choices(value, dict, key) {
  if (value == null) return null
  const out = []
  for (const part of String(value).split(',').map((s) => s.trim()).filter(Boolean)) {
    const id = resolveChoice(part, dict, key)
    if (!id) throw new UsageError(`"${part}" não é um valor válido para --${key}. Use: ${Object.keys(dict).join(', ')}`)
    out.push(id)
  }
  return out.length ? out : null
}

function itemLines(m, cat) {
  const tags = []
  if (m.official) tags.push('oficial')
  if (m.house) tags.push('da casa')
  if (isNew(m, cat)) tags.push('novo')
  say(`  ${c.bold(m.name)}  ${c.dim(m.id)}${tags.length ? '  ' + c.cyan(tags.join(' · ')) : ''}`)
  const kind = kindLabel(m, cat)
  const where = whereShort(m.env, cat)
  const facts = [kind, `★ ${fmtStars(m.gh.estrelas)}`, where !== kind ? where : ''].filter(Boolean).join(' · ')
  say(`    ${c.dim(facts)}${m.sub ? ' · ' + m.sub : ''}`)
}

function listCatalog(terms, flags, res) {
  const cat = res.catalog
  const tipos = choices(flags.tipo, cat.tipos, 'tipo')
  const cats = choices(flags.categoria, cat.categorias, 'categoria')
  const ondes = choices(flags.onde, cat.ambientes, 'onde')
  const match = cat.itens.filter((m) =>
    matchesSearch(m, terms, cat) &&
    (!tipos || tipos.includes(m.kind)) &&
    (!cats || m.cats.some((k) => cats.includes(k))) &&
    (!ondes || m.env.some((e) => ondes.includes(e))))
  const hidden = flags.todos ? [] : match.filter((m) => isNew(m, cat) && m.kind !== 'mod')
  const list = match.filter((m) => !hidden.includes(m)).sort(byStars)
  say()
  say('  ' + c.bold(`Catálogo do ${BRAND}`) + c.dim(` · ${list.length} de ${cat.itens.length} projetos · ${catalogNote(res)}`))
  const filters = [
    terms.length && `busca "${terms.join(' ')}"`,
    tipos && `tipo ${tipos.map((t) => cat.tipos[t]).join(' ou ')}`,
    cats && `categoria ${cats.map((k) => cat.categorias[k]).join(' ou ')}`,
    ondes && `onde ${ondes.map((e) => cat.ambientes[e].curto).join(' ou ')}`,
  ].filter(Boolean)
  if (filters.length) say('  ' + c.dim('Filtro: ' + filters.join(' · ')))
  say()
  if (!list.length) {
    say(hidden.length
      ? `  Nada entre os projetos mais estrelados. Há ${hidden.length} projeto(s) novo(s) com esse filtro: use --todos.`
      : '  Nada encontrado. Tente outra palavra ou tire os filtros.')
    say()
    return 0
  }
  list.forEach((m) => itemLines(m, cat))
  say()
  if (hidden.length) {
    const n = hidden.length
    const what = n === 1 ? '1 projeto novo, com menos de X estrelas, ficou de fora' : `${n} projetos novos, com menos de X estrelas, ficaram de fora`
    say(c.dim(wrap(what.replace('X', cat.limiteEstrelas) + '. Para ver: --todos', 2)))
  }
  say(`  Detalhes  ${CLI} catalogo <id>`)
  say(`  Instalar  ${CLI} instalar <id>`)
  say()
  return 0
}

function showItem(m, cat, index, targetOS) {
  const os = currentOS()
  const showOS = targetOS || os
  const r = m.req
  const tags = [kindLabel(m, cat), m.official && 'Oficial', m.house && 'Da casa', isNew(m, cat) && 'Projeto novo'].filter(Boolean)
  say()
  say(`  ${c.bold(m.name)}  ${tags.map((t) => c.cyan(`[${t}]`)).join(' ')}`)
  say('  ' + c.dim('github.com/' + m.repo))
  if (m.sub) say('  ' + m.sub)
  say(wrap(m.what, 2))
  say()
  field('Onde funciona', whereLong(m.env, cat))
  field('Categorias', m.cats.map((k) => cat.categorias[k] || k).join(', '))
  if (m.lvl) field('Dificuldade', `${m.lvl} de instalar`)
  field('Sistemas', ['win', 'mac', 'linux'].filter((o) => m.os[o]).map((o) => OS_NAMES[o]).join(', '))
  if (r.r) {
    const brand = r.gpu === 'nvidia' ? 'NVIDIA' : r.gpu === 'nv+apple' ? 'NVIDIA ou Mac com chip Apple' : '(NVIDIA, AMD, Intel ou Mac)'
    field('Placa ideal', `${r.r} GB ${brand}${r.cpu ? '; também roda no processador, mais devagar' : ''}`)
    field('RAM ideal', `${r.ram} GB`)
  }
  if (m.models) field('Modelos de IA', 'Baixa alguns GB na primeira vez')
  if (m.need.length) field('Precisa de', m.need.map((n) => cat.prerequisitos[n] || n).join(', ') + ' (o instalador põe)')
  if (m.deps.length) field('Vem junto', m.deps.map((d) => `${index.byId[d].name} (${d})`).join(', '))
  const usedBy = cat.itens.filter((x) => x.deps.includes(m.id))
  if (usedBy.length) field('Usado por', usedBy.map((x) => `${x.name} (${x.id})`).join(', '))
  const needsPC = (m.env.includes('app') && (r.r || r.v)) || r.from || (hasTorch(m) && showOS === os)
  const pc = needsPC ? detectHardware({ os }) : null
  if (pc && (m.env.includes('app') || r.from)) {
    const v = verdict(m, pc, index.byId)
    field('No seu PC', `${v.t}. ${v.d}${v.k === 'none' ? ` Veja com: ${CLI} pc` : ''}`)
  }
  const torch = torchFor(showOS, showOS === os ? pc : null)
  if (m.run) field('Como usar', runText(m, torch))
  if (m.note) field('Bom saber', m.note)
  if (m.env.includes('chat')) {
    field('No navegador', m.chat === 'builtin'
      ? 'Já vem pronta no Claude do navegador.'
      : `Baixe a pasta da skill em github.com/${m.repo}, compacte em .zip com o SKILL.md dentro e envie em Configurações, Capacidades, Skills.`)
  }
  say()
  const L = licenseInfo(m.gh.licenca)
  const trust = [`★ ${fmtStars(m.gh.estrelas)} estrelas`, `${m.gh.contribuidores} contribuidores`]
  if (m.gh.push) trust.push(`atualizado ${relTime(m.gh.push)}`)
  if (m.gh.criado) trust.push(`criado ${relTime(m.gh.criado)}`)
  if (m.gh.apoio) trust.push('aceita apoio')
  field('Confiança', trust.join(' · '))
  field('Licença', `${L.t}. ${L.d}`)
  if (m.house) say(c.yellow(wrap(`Projeto da casa: é do mesmo autor do ${BRAND}. Segue as mesmas regras da vitrine, inclusive o aviso de projeto novo.`, 2)))
  if (isNew(m, cat)) say(c.yellow(wrap(`Projeto novo: tem menos de ${cat.limiteEstrelas} estrelas. Confira o código antes de instalar.`, 2)))
  if (m.gh.push && daysAgo(m.gh.push) > 365) say(c.yellow('  Sem atualização há mais de um ano.'))
  if (m.gh.arquivado) say(c.yellow('  O autor arquivou este repositório.'))
  const has = showOS === os ? (cmd) => commandExists(cmd, os) : (cmd) => cmd === 'brew'
  const st = itemSteps(m, { os: showOS, base: defaultBase(), home: homedir(), torch, seen: new Set(), has })
  say()
  say('  ' + c.bold(`O que o instalador vai rodar no ${OS_NAMES[showOS]}`))
  if (st.status === 'skip') say(`    Nada: ${st.reason}.`)
  else printSteps(st.steps, '    ')
  say()
  say(`  Instalar  ${CLI} instalar ${m.id}`)
  say()
  return 0
}

function showCombos(cat, index) {
  say()
  say('  ' + c.bold(`Combos prontos (${cat.pacotes.length})`))
  for (const p of cat.pacotes) {
    say()
    say(`  ${c.bold(p.name)}  ${c.dim(p.id)}${p.house ? '  ' + c.cyan('da casa') : ''}`)
    if (p.goal) say(c.dim(wrap(p.goal, 4)))
    say(wrap(p.mods.map((id) => index.byId[id].name).join(', '), 4))
  }
  say()
  say(`  Ver um combo  ${CLI} combos <id>`)
  say(`  Instalar      ${CLI} instalar combo:<id>`)
  say()
  return 0
}

function showCombo(p, cat, index) {
  const { ids, why } = resolveDeps(p.mods, index.byId)
  say()
  say(`  ${c.bold(p.name)}  ${c.dim(p.id)}${p.house ? '  ' + c.cyan('da casa') : ''}`)
  if (p.goal) say(wrap(p.goal, 2))
  say()
  say('  ' + c.bold(`Itens (${p.mods.length})`))
  p.mods.forEach((id) => itemLines(index.byId[id], cat))
  const extra = ids.filter((id) => !p.mods.includes(id))
  if (extra.length) {
    say()
    say('  ' + c.bold(`Vem junto (${extra.length})`))
    extra.forEach((id) => say(`  ${index.byId[id].name}  ${c.dim(`${id} · porque ${index.byId[why[id]].name} precisa`)}`))
  }
  say()
  say(`  Instalar  ${CLI} instalar combo:${p.id}`)
  say(`  Simular   ${CLI} instalar combo:${p.id} --simular`)
  say(`  Código    ${encodeSetup(p.mods)}`)
  say()
  return 0
}

async function cmdCatalogo(terms, flags) {
  const res = await getCatalog(flags)
  const cat = res.catalog
  const index = indexCatalog(cat)
  if (terms.length === 1 && !flags.tipo && !flags.categoria && !flags.onde) {
    const id = terms[0].toLowerCase()
    if (index.byId[id]) return showItem(index.byId[id], cat, index, flags.sistema ? parseOS(flags.sistema) : null)
    const combo = id.replace(/^combo:/, '')
    if (index.packById[combo]) return showCombo(index.packById[combo], cat, index)
  }
  return listCatalog(terms, flags, res)
}

async function cmdCombos(args, flags) {
  const res = await getCatalog(flags)
  const index = indexCatalog(res.catalog)
  if (!args.length) return showCombos(res.catalog, index)
  const id = args[0].toLowerCase().replace(/^combo:/, '')
  if (index.packById[id]) return showCombo(index.packById[id], res.catalog, index)
  fail(`  Não achei o combo "${args[0]}".`)
  const tips = suggest(id, res.catalog).filter((s) => s.startsWith('combo:'))
  if (tips.length) say(`  Você quis dizer: ${tips.map((s) => s.slice(6)).join(', ')}?`)
  say(`  Veja todos com: ${CLI} combos`)
  return 1
}

function readPC(flags, os, needed) {
  const overrides = { gpu: flags.gpu, vram: flags.vram, ram: flags.ram }
  if (!needed && overrides.gpu == null && overrides.vram == null && overrides.ram == null) return null
  const detected = needed ? detectHardware({ os }) : { os, brand: '', vram: null, ram: null, name: '', source: '', approx: false, note: '' }
  return applyOverrides(detected, overrides)
}

async function cmdInstalar(targets, flags) {
  if (!targets.length) {
    fail('  Diga o que instalar.')
    say(`  Exemplos: ${CLI} instalar ollama   ·   ${CLI} instalar combo:canal`)
    return 1
  }
  const res = await getCatalog(flags)
  const cat = res.catalog
  const index = indexCatalog(cat)
  const { ids, unknown } = resolveTargets(targets, index)
  if (unknown.length) {
    for (const u of unknown) {
      if (u.kind === 'code') fail(`  O código ${u.target} não é válido. Confira se copiou ele inteiro.`)
      else if (u.fromCode) fail(`  O código tem "${u.target}", que não está neste catálogo. Rode com --atualizar ou tire esse item.`)
      else {
        fail(`  Não achei "${u.target}" no catálogo.`)
        const tips = suggest(u.target, cat)
        if (tips.length) say(`  Você quis dizer: ${tips.join(', ')}?`)
      }
    }
    say(`  Nada foi instalado. Veja os ids com: ${CLI} catalogo`)
    return 1
  }
  const here = currentOS()
  const os = flags.sistema ? parseOS(flags.sistema) : here
  const preview = os !== here
  if (preview && !flags.simular) throw new UsageError('--sistema só funciona junto com --simular (para ver o plano de outro sistema).')
  const list = resolveDeps(ids, index.byId).ids.map((id) => index.byId[id])
  const needsPC = !preview && list.some((m) => ((m.env.includes('app') || m.req.from) && (m.req.r || m.req.v || m.req.from)) || hasTorch(m))
  const pc = readPC(flags, os, needsPC)
  // Simulando outro sistema não dá para checar o que já está instalado lá: mostra como instalaria tudo.
  const plan = buildPlan(ids, cat, index, preview
    ? { os, pc, has: (cmd) => ['winget', 'brew', 'apt-get', 'sudo'].includes(cmd), hasPrereq: () => false }
    : {
        os, pc,
        has: (cmd) => commandExists(cmd, os),
        hasPrereq: (id) => hasPrereq(id, os),
        isRoot: typeof process.getuid === 'function' && process.getuid() === 0,
      })
  printPlan(plan, { catalogNote: 'Catálogo com ' + catalogNote(res) + (preview ? `. Simulação para ${OS_NAMES[os]}: os pré-requisitos aparecem como se faltassem.` : '') })
  const active = plan.items.filter((it) => it.status !== 'skip')
  if (!active.length) {
    say()
    say(`  Nada para instalar no ${OS_NAMES[os]}.`)
    return 0
  }
  if (flags.simular) {
    say()
    say(c.bold('  Simulação: nada foi instalado.') + c.dim(` Para instalar, rode sem --simular.`))
    return 0
  }
  if (!flags.sim) {
    say()
    const answer = await ask('  Instalar agora? [s/N] ')
    if (!isYes(answer)) {
      say('  Cancelado. Nada foi instalado.')
      return 0
    }
  }
  const summary = executePlan(plan)
  return summary.failed.length ? 1 : 0
}

async function cmdPC(flags) {
  const res = await getCatalog({})
  const cat = res.catalog
  const index = indexCatalog(cat)
  const os = currentOS()
  const pc = applyOverrides(detectHardware({ os }), { gpu: flags.gpu, vram: flags.vram, ram: flags.ram })
  say()
  say('  ' + c.bold('Seu computador'))
  field('Sistema', OS_NAMES[os])
  field('Placa de vídeo', describeGPU(pc) + (pc.source ? c.dim(` (${pc.source})`) : ''))
  field('Memória (RAM)', pc.ram != null ? `${pc.ram} GB` : 'desconhecida')
  const labels = { ...PRE_LABELS, ...cat.prerequisitos }
  field('Ferramentas', PRE_ORDER.map((id) => (hasPrereq(id, os) ? c.green('✓ ') : c.red('✗ ')) + labels[id]).join('  '))
  if (pc.note) say(c.yellow(wrap(pc.note, 2)))
  if (!pcKnown(pc)) {
    say()
    say(c.yellow(wrap(pc.brand ? 'Não sei quanta memória a sua placa tem. Informe com --vram:' : 'Não consegui identificar a placa de vídeo. Diga qual é:', 2)))
    say(`    ${CLI} pc --gpu nvidia --vram 8 --ram 16   ${c.dim('placa NVIDIA com 8 GB')}`)
    say(`    ${CLI} pc --gpu none                       ${c.dim('sem placa de vídeo')}`)
  }
  const groups = { ok: [], slow: [], no: [], none: [] }
  for (const m of cat.itens.filter((x) => x.env.includes('app')).sort(byStars)) {
    const v = verdict(m, pc, index.byId)
    ;(groups[v.k] || groups.ok).push({ m, v })
  }
  if (groups.ok.length) {
    say()
    say('  ' + c.green(c.bold(`Rodam bem (${groups.ok.length})`)))
    say(wrap(groups.ok.map((x) => x.m.name).join(', '), 4))
  }
  if (groups.slow.length) {
    say()
    say('  ' + c.yellow(c.bold(`Rodam, mas devagar ou no limite (${groups.slow.length})`)))
    groups.slow.forEach((x) => say(`    ${x.m.name} ${c.dim(x.m.id)} · ${x.v.t}`))
  }
  if (groups.no.length) {
    say()
    say('  ' + c.red(c.bold(`Não rodam bem (${groups.no.length})`)))
    groups.no.forEach((x) => say(`    ${x.m.name} ${c.dim(x.m.id)} · ${x.v.d}`))
  }
  if (groups.none.length) {
    say()
    say('  ' + c.bold(`Sem como saber ainda (${groups.none.length})`) + c.dim(' · dependem da placa de vídeo'))
    say(wrap(groups.none.map((x) => x.m.name).join(', '), 4))
  }
  say()
  say(`  Detalhes de um programa  ${CLI} catalogo <id>`)
  if (pcKnown(pc) && flags.gpu == null && flags.vram == null) say(c.dim(`  A detecção errou? Informe: ${CLI} pc --gpu nvidia --vram 8 --ram 16`))
  say()
  return 0
}

export async function run(argv) {
  let parsed
  try {
    parsed = parseArgs(argv)
  } catch (err) {
    fail('  ' + err.message)
    say(`  Veja a ajuda: ${CLI} ajuda`)
    return 1
  }
  const { positional, flags } = parsed
  const [first, ...rest] = positional
  const version = readVersion()
  if (!first) {
    if (flags.versao && !flags.ajuda) {
      say(`${BRAND} ${version}`)
      return 0
    }
    printHelp(null, { version })
    return 0
  }
  const command = COMMANDS[first.toLowerCase()]
  if (!command) {
    fail(`  Comando desconhecido: ${first}`)
    try {
      const { catalog } = loadCatalog()
      const index = indexCatalog(catalog)
      const id = first.toLowerCase()
      if (index.byId[id]) say(`  Para ver esse projeto: ${CLI} catalogo ${id}   Para instalar: ${CLI} instalar ${id}`)
      else if (index.packById[id]) say(`  Para ver esse combo: ${CLI} combos ${id}`)
    } catch {}
    say(`  Veja os comandos: ${CLI} ajuda`)
    return 1
  }
  if (command === 'ajuda' || flags.ajuda) {
    const topic = command === 'ajuda' ? COMMANDS[String(rest[0] || '').toLowerCase()] : command
    let catalog = null
    try {
      catalog = loadCatalog().catalog
    } catch {}
    printHelp(topic, { version, catalog })
    return 0
  }
  try {
    checkFlags(command, flags)
    switch (command) {
      case 'versao':
        say(`${BRAND} ${version}`)
        return 0
      case 'catalogo':
        return await cmdCatalogo(rest, flags)
      case 'combos':
        return await cmdCombos(rest, flags)
      case 'instalar':
        return await cmdInstalar(rest, flags)
      case 'pc':
        if (rest.length) throw new UsageError(`O comando pc não recebe "${rest[0]}". Use as opções --gpu, --vram e --ram.`)
        return await cmdPC(flags)
      case 'pro':
        return await runPro(rest[0], rest.slice(1), flags)
      case 'mcp':
        return await runMcp(version)
      default:
        return 1
    }
  } catch (err) {
    if (err instanceof UsageError) {
      fail('  ' + err.message)
      say(`  Veja a ajuda: ${CLI} ajuda ${command}`)
      return 1
    }
    if (err instanceof CatalogError) {
      fail(`  Problema no catálogo: ${err.message}.`)
      ;(err.details || []).slice(0, 5).forEach((d) => say(c.dim('    - ' + d)))
      return 1
    }
    if (err && err.userInput) {
      fail('  ' + err.message)
      return 1
    }
    throw err
  }
}
