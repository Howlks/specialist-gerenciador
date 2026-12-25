// A proxy that lets every connection through and cuts it after N bytes of answer.
import { createServer } from 'node:net'
import { connect } from 'node:net'
const N = Number(process.argv[2] ?? 200000), PORT = Number(process.argv[3] ?? 8899)
createServer((c) => { c.once('data', (d) => { const m = /^CONNECT ([^:\s]+):(\d+)/.exec(d.toString()); if (!m) return c.end('HTTP/1.1 400 no\r\n\r\n')
  let n = 0; const u = connect(Number(m[2]), m[1], () => { c.write('HTTP/1.1 200 ok\r\n\r\n'); c.on('data', (x) => u.write(x)) })
  u.on('data', (x) => { n += x.length; if (n > N) { c.destroy(); u.destroy() } else c.write(x) }); u.on('error', () => c.destroy()); u.on('close', () => c.destroy()); c.on('close', () => u.destroy()) }); c.on('error', () => {}) }).listen(PORT, '0.0.0.0', () => console.log('proxy', PORT, N))
