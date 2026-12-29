// Each viewer initiates one receive-only connection per presenter. This lets
// people join or leave the stage without renegotiating the other streams.
export function directMedia(socket, render, notice) {
  const inbound = new Map()
  const outbound = new Map()
  let presenting = false
  let local = {}

  function updateTracks(peer) {
    if (!peer.senders) return
    for (const sender of peer.senders) {
      const next = local[sender.kind] || null
      if (sender.rtp.track !== next) {
        sender.rtp.replaceTrack(next).catch(peer.failed)
      }
    }
  }

  function create(id, receiving) {
    const map = receiving ? inbound : outbound
    const presenter = receiving ? id : socket.id
    const pc = new RTCPeerConnection({
      iceServers: [{ urls: 'stun:stun.l.google.com:19302' }],
    })
    function signal(data) {
      if (map.get(id)?.pc === pc)
        socket.emit('signal', { to: id, presenter, ...data })
    }
    function failed() {
      if (map.get(id)?.pc === pc) {
        notice(
          'A direct media connection failed. Try another network or rejoin.',
        )
      }
    }
    const peer = { pc, tracks: [], failed, queue: Promise.resolve() }
    map.set(id, peer)
    pc.onicecandidate = ({ candidate }) => {
      if (candidate) signal({ candidate })
    }
    pc.onconnectionstatechange = () => {
      if (pc.connectionState === 'failed') failed()
    }

    async function describe() {
      await pc.setLocalDescription()
      signal({ description: pc.localDescription })
    }
    if (receiving) {
      pc.ontrack = ({ track }) => {
        peer.tracks.push(track)
        render()
      }
      for (const kind of ['audio', 'video'])
        pc.addTransceiver(kind, { direction: 'recvonly' })
      peer.queue = describe().catch(failed)
    }
    peer.accept = async ({ description, candidate }) => {
      if (candidate) return pc.addIceCandidate(candidate)
      await pc.setRemoteDescription(description)
      if (!receiving) {
        peer.senders = pc.getTransceivers().map((slot) => {
          slot.direction = 'sendonly'
          return { kind: slot.receiver.track.kind, rtp: slot.sender }
        })
        updateTracks(peer)
        await describe()
      }
    }
    return peer
  }

  function remove(map, id) {
    const peer = map.get(id)
    map.delete(id)
    peer?.pc.close()
  }

  socket.on('signal', (packet) => {
    const { from, presenter, description } = packet
    const receiving = presenter === from
    let peer = (receiving ? inbound : outbound).get(from)
    if (!receiving && presenting && !peer && description?.type === 'offer') {
      peer = create(from, false)
    }
    if (peer)
      peer.queue = peer.queue.then(() => peer.accept(packet)).catch(peer.failed)
  })
  socket.on('viewerLeft', (id) => remove(outbound, id))
  return {
    tracks: (id) => inbound.get(id)?.tracks || [],
    publish(audio, video) {
      local = { audio, video }
      for (const peer of outbound.values()) updateTracks(peer)
    },
    sync(stage) {
      presenting = stage.some((p) => p.id === socket.id)
      if (!presenting) {
        local = {}
        for (const id of outbound.keys()) remove(outbound, id)
      }
      const ids = new Set(stage.map((p) => p.id))
      ids.delete(socket.id)
      for (const id of inbound.keys()) if (!ids.has(id)) remove(inbound, id)
      for (const id of ids) if (!inbound.has(id)) create(id, true)
    },
  }
}
