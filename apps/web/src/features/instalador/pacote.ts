// O .zip do instalador: .bat e .ps1 para Windows, .command e .sh para Mac, e o LEIA-ME.
import type { Item } from '@/lib/catalogo'
import { ascii } from '@/lib/formato'
import { temChave, type Chave } from '@/lib/i18n/textos'
import type { Tradutor } from '@/lib/i18n/traduzir'
import { nomesArquivos, shq, type ContextoScript } from './comum'
import { genMac } from './mac'
import { genWin } from './windows'

export function textoBat(T: Tradutor): string {
  const fn = nomesArquivos(T)
  return ['@echo off', 'title ' + ascii(T.t('bat.title')), 'echo ' + ascii(T.t('bat.echo')), `powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0${fn.ps1}"`, 'echo.', 'pause'].join('\r\n')
}

export function textoCommand(T: Tradutor): string {
  const fn = nomesArquivos(T)
  return ['#!/bin/bash', 'cd "$(dirname "$0")"', 'bash ./' + fn.sh, 'echo', `read -n 1 -s -r -p "${shq(T.t('cmd.close'))}"`, ''].join('\n')
}

/** As frases do termo de responsabilidade, na ordem. */
export function frasesTermo(T: Tradutor): string[] {
  const L: string[] = []
  for (let i = 1; temChave(`termo.${i}`); i++) L.push(T.t(`termo.${i}` as Chave))
  return L
}

export function leiaMe(lista: readonly Item[], pulados: readonly Item[], c: ContextoScript): string {
  const { T } = c
  const t = T.t
  const fn = nomesArquivos(T)
  const chat = lista.filter((m) => m.env.includes('chat'))
  const L = [t('rd.title'), t('rd.made', { d: c.data }), '', t('rd.what', { n: lista.length })]
  for (const m of lista) L.push(`- ${T.nome(m)} · github.com/${m.repo} · ${m.env.map((e) => T.envL(e, 'nome')).join(', ')}`)
  if (pulados.length) {
    L.push('', t('rd.skipped', { n: pulados.length }))
    for (const m of pulados) L.push('- ' + T.nome(m))
  }
  L.push('', t('rd.winH'), t('rd.win1'), t('rd.win2', { f: fn.bat }), t('rd.win3'), '', t('rd.macH'), t('rd.mac1'), t('rd.mac2', { f: fn.cmd }), t('rd.mac3', { f: fn.sh }), '', t('rd.folder', { log: fn.log }), t('rd.remove'))
  if (chat.length) {
    L.push('', t('rd.chatH'))
    for (const m of chat) L.push(`- ${T.nome(m)}: ${m.chat === 'builtin' ? t('rd.chatBuiltin') : t('rd.chatZip', { r: m.repo })}`)
  }
  L.push('', t('rd.termoH'))
  frasesTermo(T).forEach((x, ix) => L.push(`${ix + 1}. ${x}`))
  return L.join('\n')
}

export interface ArquivoZip {
  nome: string
  conteudo: string
  executavel?: boolean
}

/** Os arquivos do .zip, com as quebras de linha certas para cada sistema e BOM nos arquivos do Windows. */
export function arquivosDoPacote(lista: readonly Item[], pulados: readonly Item[], c: ContextoScript): ArquivoZip[] {
  const fn = nomesArquivos(c.T)
  return [
    { nome: fn.bat, conteudo: textoBat(c.T) },
    { nome: fn.ps1, conteudo: '﻿' + genWin(lista, c).replace(/\n/g, '\r\n') },
    { nome: fn.sh, conteudo: genMac(lista, c) + '\n', executavel: true },
    { nome: fn.cmd, conteudo: textoCommand(c.T), executavel: true },
    { nome: fn.readme, conteudo: '﻿' + leiaMe(lista, pulados, c).replace(/\n/g, '\r\n') },
  ]
}
