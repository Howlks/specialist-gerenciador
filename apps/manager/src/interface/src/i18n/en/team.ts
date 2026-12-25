import type { Dict } from '../types'

export const team = {
  'priv.tag': 'Private',
  'priv.tip': 'From the private catalog of this computer, not checked by Specialist Agent.',
  'priv.note': 'This item is from the private catalog of this computer. Specialist Agent does not check private items: look at the repository before installing.',
  'priv.broken': 'The private catalog has a problem and was left out; the public one is not affected.',
  'priv.brokenHow': 'Fix the repository and run "specialist-agent private update".',
  'bk.profPrivate': (n) => `profiles.json went without ${n === 1 ? '1 reference' : `${n} references`} to private items.`,
} satisfies Dict
