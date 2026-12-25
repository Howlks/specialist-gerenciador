import type { Dict } from '../types'

/** The private catalog and the team policy (core/private-catalog.md R17, core/team-policy.md R14). */
export const team = {
  'priv.tag': 'Privado',
  'priv.tip': 'Do catálogo privado deste computador, sem verificação do Specialist Agent.',
  'priv.note': 'Este item é do catálogo privado deste computador. O Specialist Agent não verifica itens privados: confira o repositório antes de instalar.',
  'priv.broken': 'O catálogo privado está com problema e ficou de fora; o público segue normal.',
  'priv.brokenHow': 'Corrija o repositório e rode "specialist-agent private update".',
  'bk.profPrivate': (n) => `profiles.json foi sem ${n === 1 ? '1 referência' : `${n} referências`} a itens privados.`,
} satisfies Dict
