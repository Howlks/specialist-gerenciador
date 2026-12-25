// MCP hello to the connector, started with the line the site shows.
import { spawn } from 'node:child_process'
const p = spawn(process.argv[2], { shell: true, stdio: ['pipe', 'pipe', 'inherit'] }); let out = ''
p.stdout.on('data', (d) => { out += d; if (out.includes('"id":2')) { console.log(out.slice(0, 3000)); const m = out.split('\n').filter(Boolean).map((l) => { try { return JSON.parse(l) } catch { return { bad: l } } }); console.log('TOOLS', m.find((x) => x.id === 2)?.result?.tools?.map((t) => t.name).join(' '), 'SERVER', JSON.stringify(m.find((x) => x.id === 1)?.result?.serverInfo)); p.kill(); process.exit(0) } })
const s = (o) => p.stdin.write(JSON.stringify(o) + '\n')
s({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 't', version: '1' } } }); s({ jsonrpc: '2.0', method: 'notifications/initialized' }); s({ jsonrpc: '2.0', id: 2, method: 'tools/list' })
setTimeout(() => { console.log('NO ANSWER', out.slice(0, 500)); process.exit(1) }, 90000)
