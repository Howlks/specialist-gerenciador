// Dicionário do site: "chave": ["português", "english"]. Chaves terminadas em ".1" são o singular.
// {nome} é trocado na hora: t("ex.count", { n: 5 }). Textos dos scripts (sw.*, bat.*, cmd.*) só com ASCII em inglês.
import { achar } from './achar'
import { apoio } from './apoio'
import { app } from './app'
import { comum } from './comum'
import { conta } from './conta'
import { explorar } from './explorar'
import { gaveta } from './gaveta'
import { inicio } from './inicio'
import { packs } from './packs'
import { pc } from './pc'
import { scripts } from './scripts'
import { seguranca } from './seguranca'
import { setup } from './setup'
import { umclique } from './umclique'

export const TEXTOS = {
  ...comum,
  ...inicio,
  ...achar,
  ...pc,
  ...explorar,
  ...packs,
  ...setup,
  ...gaveta,
  ...app,
  ...apoio,
  ...scripts,
  ...seguranca,
  ...conta,
  ...umclique,
}

export type Chave = keyof typeof TEXTOS
export const temChave = (k: string): k is Chave => Object.prototype.hasOwnProperty.call(TEXTOS, k)
