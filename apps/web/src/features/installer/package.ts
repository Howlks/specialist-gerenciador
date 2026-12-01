// The installer .zip: .bat and .ps1 for Windows, .command and .sh for Mac, and the LEIA-ME.
import type { Item } from '@/lib/catalog'
import { ascii } from '@/lib/format'
import { hasKey, type Key } from '@/lib/i18n/texts'
import type { Translator } from '@/lib/i18n/translate'
import { fileNames, shq, type ScriptContext } from './common'
import { genMac } from './mac'
import { genWin } from './windows'

export function batText(T: Translator): string {
  const fn = fileNames(T)
  return ['@echo off', 'title ' + ascii(T.t('bat.title')), 'echo ' + ascii(T.t('bat.echo')), `powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0${fn.ps1}"`, 'echo.', 'pause'].join('\r\n')
}

function commandText(T: Translator): string {
  const fn = fileNames(T)
  return ['#!/bin/bash', 'cd "$(dirname "$0")"', 'bash ./' + fn.sh, 'echo', `read -n 1 -s -r -p "${shq(T.t('cmd.close'))}"`, ''].join('\n')
}

/** The sentences of the liability terms, in order. */
export function liabilitySentences(T: Translator): string[] {
  const L: string[] = []
  for (let i = 1; hasKey(`termo.${i}`); i++) L.push(T.t(`termo.${i}` as Key))
  return L
}

export function readme(list: readonly Item[], skipped: readonly Item[], c: ScriptContext): string {
  const { T } = c
  const t = T.t
  const fn = fileNames(T)
  const chat = list.filter((m) => m.env.includes('chat'))
  const L = [t('rd.title'), t('rd.made', { d: c.data }), '', t('rd.what', { n: list.length })]
  for (const m of list) L.push(`- ${T.nome(m)} · github.com/${m.repo} · ${m.env.map((e) => T.envL(e, 'nome')).join(', ')}`)
  if (skipped.length) {
    L.push('', t('rd.skipped', { n: skipped.length }))
    for (const m of skipped) L.push('- ' + T.nome(m))
  }
  L.push('', t('rd.winH'), t('rd.win1'), t('rd.win2', { f: fn.bat }), t('rd.win3'), '', t('rd.macH'), t('rd.mac1'), t('rd.mac2', { f: fn.cmd }), t('rd.mac3', { f: fn.sh }), '', t('rd.folder', { log: fn.log }), t('rd.remove'))
  if (chat.length) {
    L.push('', t('rd.chatH'))
    for (const m of chat) L.push(`- ${T.nome(m)}: ${m.chat === 'builtin' ? t('rd.chatBuiltin') : t('rd.chatZip', { r: m.repo })}`)
  }
  L.push('', t('rd.termoH'))
  liabilitySentences(T).forEach((x, ix) => L.push(`${ix + 1}. ${x}`))
  return L.join('\n')
}

export interface ZipFile {
  nome: string
  conteudo: string
  executavel?: boolean
}

/** The .zip files, with the right line endings for each system and a BOM in the Windows files. */
export function packageFiles(list: readonly Item[], skipped: readonly Item[], c: ScriptContext): ZipFile[] {
  const fn = fileNames(c.T)
  return [
    { nome: fn.bat, conteudo: batText(c.T) },
    { nome: fn.ps1, conteudo: '﻿' + genWin(list, c).replace(/\n/g, '\r\n') },
    { nome: fn.sh, conteudo: genMac(list, c) + '\n', executavel: true },
    { nome: fn.cmd, conteudo: commandText(c.T), executavel: true },
    { nome: fn.readme, conteudo: '﻿' + readme(list, skipped, c).replace(/\n/g, '\r\n') },
  ]
}
