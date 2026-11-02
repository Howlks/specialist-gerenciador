// Bibliotecas do próprio site (pasta /vendor), carregadas só quando a pessoa precisa delas.
const carregando = new Map<string, Promise<void>>()

export function carregarScript(src: string): Promise<void> {
  const ja = carregando.get(src)
  if (ja) return ja
  const p = new Promise<void>((resolve, reject) => {
    const s = document.createElement('script')
    s.src = src
    s.async = true
    s.onload = () => resolve()
    s.onerror = () => {
      carregando.delete(src)
      reject(new Error(`não carregou ${src}`))
    }
    document.head.appendChild(s)
  })
  carregando.set(src, p)
  return p
}

interface QR {
  addData(d: string): void
  make(): void
  createDataURL(tamanho: number, margem: number): string
}

interface ZipPasta {
  file(nome: string, conteudo: string, op?: { unixPermissions?: string }): void
}

export interface ZipNovo {
  folder(nome: string): ZipPasta
  generateAsync(op: { type: 'blob'; platform: 'UNIX' }): Promise<Blob>
}

type ComLibs = typeof globalThis & { qrcode?: (tipo: number, nivel: string) => QR; JSZip?: new () => ZipNovo }

/** QR code em data URL (qrcode-generator 1.4.4, em /vendor/qrcode.js). */
export async function gerarQR(texto: string): Promise<string> {
  await carregarScript('/vendor/qrcode.js')
  const qrcode = (globalThis as ComLibs).qrcode
  if (!qrcode) throw new Error('qrcode indisponível')
  const q = qrcode(0, 'M')
  q.addData(texto)
  q.make()
  return q.createDataURL(5, 2)
}

/** JSZip 3.10.1, em /vendor/jszip.min.js. */
export async function novoZip(): Promise<ZipNovo> {
  await carregarScript('/vendor/jszip.min.js')
  const Zip = (globalThis as ComLibs).JSZip
  if (!Zip) throw new Error('JSZip indisponível')
  return new Zip()
}

export function baixarArquivo(blob: Blob, nome: string): void {
  const u = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = u
  a.download = nome
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(u), 4000)
}

/** Copia para a área de transferência; se o navegador não deixar, seleciona o campo para a pessoa copiar. */
export async function copiar(texto: string, campo?: HTMLElement | null): Promise<'ok' | 'selecionado' | 'falhou'> {
  try {
    await navigator.clipboard.writeText(texto)
    return 'ok'
  } catch {
    if (!campo) return 'falhou'
    const d = campo.closest('details')
    if (d) d.open = true
    if (campo instanceof HTMLInputElement || campo instanceof HTMLTextAreaElement) {
      campo.focus()
      campo.select()
    } else {
      const r = document.createRange()
      r.selectNodeContents(campo)
      const sel = getSelection()
      sel?.removeAllRanges()
      sel?.addRange(r)
    }
    return 'selecionado'
  }
}
