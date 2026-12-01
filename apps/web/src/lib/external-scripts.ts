// The site's own libraries (/vendor folder), loaded only when the user needs them.
const loading = new Map<string, Promise<void>>()

function loadScript(src: string): Promise<void> {
  const pending = loading.get(src)
  if (pending) return pending
  const p = new Promise<void>((resolve, reject) => {
    const s = document.createElement('script')
    s.src = src
    s.async = true
    s.onload = () => resolve()
    s.onerror = () => {
      loading.delete(src)
      reject(new Error(`não carregou ${src}`))
    }
    document.head.appendChild(s)
  })
  loading.set(src, p)
  return p
}

interface QR {
  addData(d: string): void
  make(): void
  createDataURL(size: number, margin: number): string
}

interface ZipFolder {
  file(name: string, content: string, op?: { unixPermissions?: string }): void
}

export interface NewZip {
  folder(name: string): ZipFolder
  generateAsync(op: { type: 'blob'; platform: 'UNIX' }): Promise<Blob>
}

type WithLibs = typeof globalThis & { qrcode?: (type: number, level: string) => QR; JSZip?: new () => NewZip }

/** QR code as a data URL (qrcode-generator 1.4.4, at /vendor/qrcode.js). */
export async function makeQR(text: string): Promise<string> {
  await loadScript('/vendor/qrcode.js')
  const qrcode = (globalThis as WithLibs).qrcode
  if (!qrcode) throw new Error('qrcode indisponível')
  const q = qrcode(0, 'M')
  q.addData(text)
  q.make()
  return q.createDataURL(5, 2)
}

/** JSZip 3.10.1, at /vendor/jszip.min.js. */
export async function newZip(): Promise<NewZip> {
  await loadScript('/vendor/jszip.min.js')
  const Zip = (globalThis as WithLibs).JSZip
  if (!Zip) throw new Error('JSZip indisponível')
  return new Zip()
}

export function downloadFile(blob: Blob, name: string): void {
  const u = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = u
  a.download = name
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(u), 4000)
}

/** Copies to the clipboard; if the browser does not allow it, selects the field for the user to copy. */
export async function copy(text: string, field?: HTMLElement | null): Promise<'ok' | 'selecionado' | 'falhou'> {
  try {
    await navigator.clipboard.writeText(text)
    return 'ok'
  } catch {
    if (!field) return 'falhou'
    const d = field.closest('details')
    if (d) d.open = true
    if (field instanceof HTMLInputElement || field instanceof HTMLTextAreaElement) {
      field.focus()
      field.select()
    } else {
      const r = document.createRange()
      r.selectNodeContents(field)
      const sel = getSelection()
      sel?.removeAllRanges()
      sel?.addRange(r)
    }
    return 'selecionado'
  }
}
