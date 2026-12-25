// Site dictionary: "key": ["português", "english"]. Keys ending in ".1" are the singular.
// {name} is replaced on the fly: t("ex.count", { n: 5 }). Script texts (sw.*, bat.*, cmd.*) only in ASCII English.
import { findPacks } from './find'
import { support } from './support'
import { app } from './app'
import { common } from './common'
import { account } from './account'
import { drive } from './drive'
import { explore } from './explore'
import { drawer } from './drawer'
import { help } from './help'
import { home } from './home'
import { examples } from './examples'
import { packs } from './packs'
import { community } from './community'
import { profiles } from './profiles'
import { pc } from './pc'
import { scripts } from './scripts'
import { security } from './security'
import { setup } from './setup'
import { oneClick } from './one-click'
import { newsletter } from './newsletter'
import { ecosystem } from './ecosystem'
import { share } from './share'
import { news } from './news'
import { compare } from './compare'
import { createSkill } from './create-skill'
import { calculator } from './calculator'
import { installWithAI } from './install-with-ai'
import { recommended } from './recommended'

export const TEXTS = {
  ...common,
  ...home,
  ...help,
  ...examples,
  ...findPacks,
  ...pc,
  ...explore,
  ...packs,
  ...community,
  ...profiles,
  ...setup,
  ...drawer,
  ...app,
  ...support,
  ...scripts,
  ...security,
  ...account,
  ...drive,
  ...oneClick,
  ...newsletter,
  ...ecosystem,
  ...news,
  ...share,
  ...compare,
  ...createSkill,
  ...calculator,
  ...installWithAI,
  ...recommended,
}

export type Key = keyof typeof TEXTS
export const hasKey = (k: string): k is Key => Object.prototype.hasOwnProperty.call(TEXTS, k)
