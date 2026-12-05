// A tiny IndexedDB layer: the orders in one object store, small facts (counter, flags) in another.
// The database lives in the visitor's browser only. memoryStore() is the fallback (and the demo store): it keeps nothing.

const NAME = 'sa-example-cubo-raio'
const ask = (r) => new Promise((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error) })

export async function openStore() {
  const req = indexedDB.open(NAME, 1)
  req.onupgradeneeded = () => {
    const db = req.result
    db.createObjectStore('orders', { keyPath: 'id' })
    db.createObjectStore('meta')
  }
  const db = await ask(req)
  const run = (mode, fn) => new Promise((ok, no) => {
    const tx = db.transaction(['orders', 'meta'], mode)
    const out = fn(tx.objectStore('orders'), tx.objectStore('meta'))
    tx.oncomplete = () => ok(typeof out === 'function' ? out() : out)
    tx.onerror = tx.onabort = () => no(tx.error)
  })
  return {
    kind: 'idb',
    load: () => run('readonly', (o, m) => {
      const a = o.getAll(), b = m.get('seq'), c = m.get('seeded'), d = m.get('pristine'), e = m.get('lang')
      return () => ({ orders: a.result || [], seq: b.result, seeded: !!c.result, pristine: !!d.result, lang: e.result })
    }),
    put: (order) => run('readwrite', (o) => { o.put(order) }),
    del: (id) => run('readwrite', (o) => { o.delete(id) }),
    setMeta: (key, value) => run('readwrite', (o, m) => { m.put(value, key) }),
    replace: (orders, seq, lang) => run('readwrite', (o, m) => {
      o.clear()
      orders.forEach((x) => o.put(x))
      m.put(seq, 'seq')
      m.put(true, 'seeded')
      m.put(true, 'pristine')
      m.put(lang, 'lang')
    }),
  }
}

export function memoryStore(kind = 'memory') {
  const done = () => Promise.resolve()
  return { kind, load: () => Promise.resolve({ orders: [], seq: 0, seeded: false }), put: done, del: done, setMeta: done, replace: done }
}
