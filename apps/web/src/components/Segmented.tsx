import s from './Segmented.module.css'

interface Option<T extends string> {
  valor: T
  rotulo: string
}

export function Segmented<T extends string>({ opcoes, valor, aoMudar, rotulo }: { opcoes: Option<T>[]; valor: T; aoMudar: (v: T) => void; rotulo: string }) {
  return (
    <div className={s.seg} role="group" aria-label={rotulo}>
      {opcoes.map((o) => (
        <button key={o.valor} type="button" aria-pressed={o.valor === valor} onClick={() => aoMudar(o.valor)}>
          {o.rotulo}
        </button>
      ))}
    </div>
  )
}
