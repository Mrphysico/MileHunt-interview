import express from 'express'
import { createServer } from 'node:http'
import { Server } from 'socket.io'
import { fileURLToPath } from 'node:url'
import { availableParallelism } from 'node:os'

// Single-port hosts can handle signaling while browsers exchange WebRTC directly.
const direct =
  process.argv.includes('--direct') || process.env.RENDER === 'true'
const LIMIT = 1000
const SEATS = 4
const app = express()
const server = createServer(app)
const io = new Server(server, { maxHttpBufferSize: 65536 })
const dist = fileURLToPath(new URL('../client/dist/', import.meta.url))
app.get('/healthz', (_, res) =>
  res.json({ ok: true, media: direct ? 'direct' : 'mediasoup' }),
)
app.use(express.static(dist))
app.get('/room/:code', (_, res) => res.sendFile(dist + 'index.html'))

// One source router. Each receiving worker needs only one copy of each track.
const routers = []
const mediaCodecs = [
  { kind: 'audio', mimeType: 'audio/opus', clockRate: 48000, channels: 2 },
  { kind: 'video', mimeType: 'video/VP8', clockRate: 90000 },
]
const workerCount = direct
  ? 0
  : Math.max(
      1,
      Math.min(availableParallelism(), Number(process.env.MEDIA_WORKERS) || 4),
    )
for (let i = 0; i < workerCount; i++) {
  const { createWorker } = await import('mediasoup')
  const worker = await createWorker()
  worker.on('died', () => process.exit(1))
  routers.push(await worker.createRouter({ mediaCodecs }))
}
const source = routers[0]
let next = 0
const rooms = new Map()
const ip = process.env.MEDIA_IP || '127.0.0.1'
const listenInfos = ['udp', 'tcp'].map((protocol) => ({
  protocol,
  ip,
  announcedAddress: process.env.MEDIA_PUBLIC_IP || undefined,
}))

function snapshot(room) {
  return [...room.stage.values()].map((p) => ({
    ...p.user,
    tracks: [...p.tracks.values()].map(({ id, kind }) => ({ id, kind })),
  }))
}
io.on('connection', (socket) => {
  let room, code, receiver
  const user = { id: socket.id, mic: false, camera: false, sharing: false }
  const tracks = new Map(),
    transports = new Map(),
    consumers = new Map()
  const onStage = () => room.stage.has(socket.id)
  const announce = () => io.to(code).emit('stage', snapshot(room))
  function count() {
    if (room.timer) return
    room.timer = setTimeout(() => {
      room.timer = null
      io.to(code).emit('count', room.size)
    }, 120)
  }
  function stepDown() {
    if (!room.stage.delete(socket.id)) return
    for (const p of tracks.values()) p.close()
    tracks.clear()
    transports.get('send')?.close()
    transports.delete('send')
    Object.assign(user, { mic: false, camera: false, sharing: false })
    announce()
  }
  const actions = {
    join(data) {
      if (
        room ||
        typeof data?.code !== 'string' ||
        !/^[a-z0-9]{4}-[a-z0-9]{4}$/.test(data.code) ||
        typeof data.name !== 'string' ||
        !data.name.trim() ||
        data.name.length > 32
      )
        throw Error('Enter a valid name and code.')
      code = data.code
      const current = rooms.get(code) || { size: 0, stage: new Map() }
      if (current.size >= LIMIT)
        throw Error('Room full. This meeting has reached 1,000 members.')
      room = current
      rooms.set(code, room)
      user.name = data.name.trim()
      if (!direct) receiver = routers[next++ % routers.length]
      socket.join(code)
      room.size++
      if (room.stage.size < SEATS) {
        room.stage.set(socket.id, { user, tracks })
        socket.to(code).emit('stage', snapshot(room))
      }
      count()
      return {
        size: room.size,
        stage: snapshot(room),
        direct,
        capabilities: source?.rtpCapabilities,
      }
    },
    seat(want) {
      if (!want) return stepDown()
      if (onStage()) return
      if (room.stage.size >= SEATS)
        throw Error(
          'All four presenter seats are taken. Try again when a seat opens.',
        )
      room.stage.set(socket.id, { user, tracks })
      announce()
    },
    async transport(direction) {
      if (
        !['send', 'recv'].includes(direction) ||
        transports.has(direction) ||
        (direction === 'send' && !onStage())
      )
        throw Error('Transport unavailable.')
      const router = direction === 'send' ? source : receiver
      const t = await router.createWebRtcTransport({ listenInfos })
      if (!socket.connected) {
        t.close()
        return
      }
      transports.set(direction, t)
      const { id, iceParameters, iceCandidates, dtlsParameters } = t
      return { id, iceParameters, iceCandidates, dtlsParameters }
    },
    link({ direction, dtlsParameters }) {
      return transports.get(direction).connect({ dtlsParameters })
    },
    async publish({ kind, rtpParameters }) {
      if (!onStage() || tracks.has(kind))
        throw Error('Presenter seat required.')
      const p = await transports.get('send').produce({ kind, rtpParameters })
      if (!socket.connected || !onStage()) {
        p.close()
        return
      }
      p.appData.copies = new Map()
      tracks.set(kind, p)
      announce()
      return p.id
    },
    async subscribe({ id, rtpCapabilities }) {
      const p = [...room.stage.values()]
        .flatMap((s) => [...s.tracks.values()])
        .find((p) => p.id === id)
      if (!p || consumers.has(id)) throw Error('Track unavailable.')
      if (receiver !== source) {
        const copies = p.appData.copies
        if (!copies.has(receiver))
          copies.set(
            receiver,
            source
              .pipeToRouter({ producerId: id, router: receiver })
              .catch((e) => {
                copies.delete(receiver)
                throw e
              }),
          )
        await copies.get(receiver)
      }
      const c = await transports
        .get('recv')
        .consume({ producerId: id, rtpCapabilities, paused: true })
      if (p.closed || !socket.connected) {
        c.close()
        throw Error('Track ended.')
      }
      consumers.set(id, c)
      c.on('producerclose', () => consumers.delete(id))
      return {
        id: c.id,
        producerId: id,
        kind: c.kind,
        rtpParameters: c.rtpParameters,
      }
    },
    resume(id) {
      return consumers.get(id)?.resume()
    },
  }
  // Serialize requests from one client so double clicks cannot allocate extra slots.
  let queue = Promise.resolve()
  for (const [event, run] of Object.entries(actions)) {
    if (direct && !['join', 'seat'].includes(event)) continue
    socket.on(event, (data, ack) => {
      if (typeof ack !== 'function') return
      queue = queue
        .then(async () => {
          if (!socket.connected) return
          if (!room && event !== 'join') throw Error('Join first.')
          ack({ value: await run(data) })
        })
        .catch((e) => {
          ack({
            error: ['join', 'seat'].includes(event)
              ? e.message
              : 'Media connection failed. Try rejoining.',
          })
        })
    })
  }
  if (direct) {
    socket.on('signal', (data) => {
      if (
        !room ||
        !data ||
        typeof data.to !== 'string' ||
        data.to === socket.id
      )
        return
      const { to, presenter, description, candidate } = data
      // Only a current presenter and a member of their own room may negotiate.
      if (!io.sockets.adapter.rooms.get(code)?.has(to)) return
      if (presenter !== to && presenter !== socket.id) return
      if (!room.stage.has(presenter)) return
      if (
        description &&
        description.type !== (presenter === to ? 'offer' : 'answer')
      )
        return
      io.to(to).emit('signal', {
        from: socket.id,
        presenter,
        description,
        candidate,
      })
    })
  }
  socket.on('state', (state) => {
    if (!room || !onStage()) return
    for (const key of ['mic', 'camera', 'sharing'])
      user[key] = state?.[key] === true
    announce()
  })
  socket.on('chat', (text) => {
    if (room && typeof text === 'string' && text.trim())
      io.to(code).emit('chat', {
        id: user.id,
        name: user.name,
        text: text.trim().slice(0, 1000),
      })
  })
  socket.on('disconnect', () => {
    if (!room) return
    stepDown()
    if (direct) {
      for (const id of room.stage.keys())
        io.to(id).emit('viewerLeft', socket.id)
    }
    for (const t of transports.values()) t.close()
    if (--room.size) count()
    else {
      clearTimeout(room.timer)
      rooms.delete(code)
    }
  })
})
const port = process.env.PORT || 3000
server.listen(port, direct ? '0.0.0.0' : undefined, () =>
  console.log('Mile Hunt running at http://localhost:' + port),
)
