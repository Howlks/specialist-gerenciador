// Site dictionary: "key": ["português", "english"]. Keys ending in ".1" are the singular.
// {nome} is replaced on the fly: t("ex.count", { n: 5 }). Script texts (sw.*, bat.*, cmd.*) only in ASCII English.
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
