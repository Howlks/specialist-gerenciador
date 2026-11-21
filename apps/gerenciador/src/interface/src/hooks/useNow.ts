import { useEffect, useState } from 'react'

/** Hora atual que avança sozinha: textos como "há 2 minutos" mudam com a tela aberta. */
export function useNow(intervalMs = 30_000): number {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const iv = setInterval(() => setNow(Date.now()), intervalMs)
    return () => clearInterval(iv)
  }, [intervalMs])
  return now
}
