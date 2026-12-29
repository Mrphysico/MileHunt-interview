import { io } from 'socket.io-client'
import assert from 'node:assert/strict'
const clients = []
const code = 'test-' + Date.now().toString().slice(-4)
let received = 0
async function join(i) {
  const socket = io('http://localhost:3000', {
    transports: ['websocket'],
    forceNew: true,
    reconnection: false,
  })
  clients.push(socket)
  socket.on('chat', () => received++)
  const { error, value } = await socket
    .timeout(15000)
    .emitWithAck('join', { code, name: 'Test ' + i })
  if (i === 1001) {
    assert.match(error, /Room full/)
    return
  }
  assert.ok(value, error)
  const result = await socket.timeout(15000).emitWithAck('transport', 'recv')
  assert.ok(result.value?.id, result.error)
}
try {
  for (let n = 0; n < 1000; n += 25)
    await Promise.all(Array.from({ length: 25 }, (_, i) => join(n + i + 1)))
  assert.equal(clients.filter((c) => c.connected).length, 1000)
  await join(1001)
  clients[0].emit('chat', 'Test')
  await new Promise((r) => setTimeout(r, 1500))
  assert.equal(received, 1000)
  console.log(
    '1000 joined, receive transports allocated, 1001 rejected, chat reached',
    received,
  )
} finally {
  for (const c of clients) c.close()
}
