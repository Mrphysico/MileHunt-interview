import { io } from 'socket.io-client'
import { directMedia } from './direct'

export function startCall(code, name, ui) {
  const socket = io({ reconnection: false })
  let device, direct
  const streams = new Map(),
    devices = {},
    requesting = new Set(),
    consumers = new Map()
  let generation = 0,
    stopped = false,
    presenting = false,
    screen,
    recv,
    send,
    stage = [],
    ready = false
  let outgoing = {},
    publishing = Promise.resolve()
  const video = () => screen || devices.video
  async function request(event, data) {
    const result = await socket.timeout(20000).emitWithAck(event, data)
    if (result.error) throw Error(result.error)
    return result.value
  }
  async function transport(direction) {
    const options = await request('transport', direction)
    if (stopped) throw Error('Meeting ended.')
    const t =
      direction === 'send'
        ? device.createSendTransport(options)
        : device.createRecvTransport(options)
    t.on('connect', ({ dtlsParameters }, ok, fail) =>
      request('link', { direction, dtlsParameters }).then(ok, fail),
    )
    t.on('produce', ({ kind, rtpParameters }, ok, fail) =>
      request('publish', { kind, rtpParameters }).then(
        (id) => ok({ id }),
        fail,
      ),
    )
    t.on('connectionstatechange', (state) => {
      if (state === 'failed')
        ui.notice('Media disconnected. Check the network and rejoin.')
    })
    return t
  }
  function render() {
    if (stopped) return
    const people = {}
    for (const id of streams.keys())
      if (!stage.some((u) => u.id === id)) streams.delete(id)
    for (const p of stage) {
      if (p.id === socket.id) continue
      const tracks = direct
        ? direct.tracks(p.id)
        : p.tracks.map((t) => consumers.get(t.id)?.track).filter(Boolean)
      const previous = streams.get(p.id)
      p.stream =
        previous &&
        previous.getTracks().length === tracks.length &&
        tracks.every((t) => previous.getTracks().includes(t))
          ? previous
          : new MediaStream(tracks)
      streams.set(p.id, p.stream)
      people[p.id] = p
    }
    people.me = {
      id: 'me',
      name,
      presenting,
      mic: !!devices.audio?.enabled,
      camera: !!devices.video?.enabled,
      sharing: !!screen,
      stream: new MediaStream(video() ? [video()] : []),
    }
    ui.people(people)
  }
  function refresh() {
    if (stopped || !presenting) return
    render()
    socket.emit('state', {
      mic: !!devices.audio?.enabled,
      camera: !!devices.video?.enabled,
      sharing: !!screen,
    })
    if (direct) return direct.publish(devices.audio, video())
    const epoch = generation
    publishing = publishing
      .then(async () => {
        for (const kind of ['audio', 'video']) {
          if (stopped || epoch !== generation) return
          const track = kind === 'audio' ? devices.audio : video()
          const producer = outgoing[kind]
          if (producer) {
            if (producer.track !== track)
              await producer.replaceTrack({ track: track || null })
            if (track?.enabled) producer.resume()
            else producer.pause()
          } else if (track) {
            const options =
              kind === 'video' ? { encodings: [{ maxBitrate: 750000 }] } : {}
            const t = await send
            if (epoch !== generation || stopped) return
            const p = await t.produce({
              track,
              stopTracks: false,
              disableTrackOnPause: false,
              zeroRtpOnPause: true,
              ...options,
            })
            if (epoch === generation) outgoing[kind] = p
            else p.close()
          }
        }
      })
      .catch((e) => {
        console.error(e.stack)
        if (!stopped && epoch === generation)
          ui.notice('Could not publish media. Try rejoining.')
      })
  }
  async function enable(kind) {
    const epoch = generation
    const label = kind === 'video' ? 'Camera' : 'Microphone'
    if (!navigator.mediaDevices?.getUserMedia) {
      ui.warning(kind, 'Camera and microphone require localhost or HTTPS.')
      return
    }
    if (requesting.has(kind)) return
    requesting.add(kind)
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        [kind]:
          kind === 'video'
            ? {
                width: { ideal: 640 },
                height: { ideal: 360 },
                frameRate: { ideal: 20 },
              }
            : true,
      })
      const track = stream.getTracks()[0]
      if (stopped || !presenting || epoch !== generation) return track.stop()
      devices[kind] = track
      track.onended = () => {
        delete devices[kind]
        ui.warning(kind, label + ' disconnected. Press its button to retry.')
        refresh()
      }
      ui.warning(kind, '')
      refresh()
    } catch (error) {
      if (!stopped)
        ui.warning(
          kind,
          label +
            (error.name === 'NotAllowedError'
              ? ' permission blocked. Allow access in site settings and press its button to retry.'
              : ' unavailable. Check the device and press its button to retry.'),
        )
    } finally {
      requesting.delete(kind)
    }
  }

  function release() {
    generation++
    presenting = false
    for (const track of [...Object.values(devices), screen]) track?.stop()
    screen = null
    delete devices.video
    delete devices.audio
    send?.then((t) => t.close()).catch(() => {})
    send = null
    outgoing = {}
    ui.warning('video', '')
    ui.warning('audio', '')
  }
  function stop() {
    if (stopped) return
    stopped = true
    release()
    direct?.sync([])
    recv?.close()
    socket.disconnect()
  }
  function fail(error) {
    if (stopped) return
    stop()
    ui.error(error.message)
  }
  async function subscribe(id) {
    const entry = {}
    consumers.set(id, entry)
    try {
      const options = await request('subscribe', {
        id,
        rtpCapabilities: device.recvRtpCapabilities,
      })
      if (!consumers.has(id) || stopped) return
      const c = await recv.consume(options)
      if (!consumers.has(id) || stopped) return c.close()
      consumers.set(id, c)
      render()
      await request('resume', id)
    } catch {
      if (consumers.has(id) && !stopped)
        ui.notice('A media stream could not connect. Try rejoining.')
    }
  }
  function sync() {
    if (!ready || stopped) return
    const mine = stage.some((p) => p.id === socket.id)
    if (mine && !presenting) {
      presenting = true
      if (!direct) {
        send = transport('send')
        send.catch(fail)
      }
      enable('audio')
      enable('video')
    } else if (!mine && presenting) release()
    if (direct) {
      direct.sync(stage)
      render()
      return
    }
    const ids = new Set(
      stage
        .filter((p) => p.id !== socket.id)
        .flatMap((p) => p.tracks.map((t) => t.id)),
    )
    for (const [id, c] of consumers)
      if (!ids.has(id)) {
        c.close?.()
        consumers.delete(id)
      }
    for (const id of ids) if (!consumers.has(id)) subscribe(id)
    render()
  }
  socket.on('connect', async () => {
    try {
      const result = await request('join', { code, name })
      stage = result.stage
      ui.count(result.size)
      if (result.direct) {
        direct = directMedia(socket, render, ui.notice)
      } else {
        const { Device } = await import('mediasoup-client')
        device = new Device()
        await device.load({ routerRtpCapabilities: result.capabilities })
        if (stopped) return
        recv = await transport('recv')
      }
      ready = true
      sync()
    } catch (e) {
      fail(e)
    }
  })
  socket.on('stage', (users) => {
    stage = users
    sync()
  })
  socket.on('count', ui.count)
  socket.on('connect_error', () =>
    fail(Error('Cannot reach the meeting server.')),
  )
  socket.on('disconnect', () => fail(Error('Connection lost. Please rejoin.')))
  socket.on('chat', (message) =>
    ui.chat({ ...message, mine: message.id === socket.id }),
  )
  function endShare() {
    screen?.stop()
    screen = null
    refresh()
  }
  return {
    stop,
    seat: () => request('seat', !presenting).catch((e) => ui.notice(e.message)),
    send: (text) => socket.emit('chat', text),
    toggle(kind) {
      if (!devices[kind]) return enable(kind)
      devices[kind].enabled = !devices[kind].enabled
      refresh()
    },
    async share() {
      const epoch = generation
      if (screen) return endShare()
      if (!navigator.mediaDevices?.getDisplayMedia)
        return ui.notice(
          'Screen sharing requires a supported desktop browser and localhost or HTTPS.',
        )
      try {
        const stream = await navigator.mediaDevices.getDisplayMedia({
          video: true,
        })
        const track = stream.getVideoTracks()[0]
        if (stopped || screen || !presenting || epoch !== generation)
          return track.stop()
        screen = track
        screen.onended = endShare
        refresh()
      } catch {
        ui.notice('Screen sharing was cancelled or blocked.')
      }
    },
  }
}
