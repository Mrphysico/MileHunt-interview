import React, { useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import {
  BrowserRouter,
  Routes,
  Route,
  useNavigate,
  useParams,
} from 'react-router-dom'
import {
  Video,
  VideoOff,
  UserRound,
  Keyboard,
  ArrowRight,
  Mic,
  MicOff,
  MonitorUp,
  MonitorOff,
  Link2,
  PhoneOff,
  MessageCircle,
  Send,
  X,
  UsersRound,
  UserPlus,
  Mail,
  MountainSnow,
  Sun,
  Moon,
} from 'lucide-react'
import { startCall } from './call'
import Landscape from './Landscape'
import './style.css'

function ThemeSwitch() {
  const [theme, setTheme] = useState(document.documentElement.dataset.theme)

  function selectTheme(next) {
    document.documentElement.dataset.theme = next
    setTheme(next)
    try {
      localStorage.setItem('milehunt-theme', next)
    } catch {
      // The switch still works for this visit when storage is blocked.
    }
  }

  return (
    <div className="theme-switch" role="group" aria-label="Appearance">
      {[
        ['light', 'Light', Sun],
        ['dark', 'Dark', Moon],
      ].map(([value, label, Icon]) => (
        <button
          key={value}
          type="button"
          aria-label={label + ' mode'}
          aria-pressed={theme === value}
          title={label + ' mode'}
          onClick={() => selectTheme(value)}
        >
          <Icon size={16} aria-hidden="true" />
          <span>{label}</span>
        </button>
      ))}
    </div>
  )
}

function Header() {
  return (
    <header>
      <div className="brand">
        <span>
          <MountainSnow size={26} />
        </span>
        Mile Hunt
      </div>
      <div className="row header-actions">
        <small>Test Version</small>
        <ThemeSwitch />
      </div>
    </header>
  )
}

function format(value) {
  const raw = value.toLowerCase().replace(/[^a-z0-9]/g, '')
  return raw.length > 4 ? raw.slice(0, 4) + '-' + raw.slice(4) : raw
}

function Lobby({ invite, enter }) {
  const [name, setName] = useState('')
  const [code, setCode] = useState(invite || '')
  const [error, setError] = useState('')
  function submit(event) {
    event.preventDefault()
    if (!name.trim()) return setError('Enter your name first.')
    if (event.nativeEvent.submitter?.value === 'create') {
      return enter(
        format(
          crypto
            .getRandomValues(new Uint32Array(1))[0]
            .toString(16)
            .padStart(8, '0'),
        ),
        name.trim(),
      )
    }
    if (!/^[a-z0-9]{4}-[a-z0-9]{4}$/.test(code))
      return setError('Enter an 8-character meeting code, like abcd-1234.')
    enter(code, name.trim())
  }
  return (
    <main className="lobby">
      <section>
        <h1>
          Meet in a moment<span>.</span>
        </h1>
        <p>Up to 1,000 members · 4 live presenters · No sign-up</p>
        <form onSubmit={submit}>
          <label htmlFor="name">Your name</label>
          <div className="field">
            <UserRound />
            <input
              id="name"
              autoComplete="name"
              placeholder="Enter your name"
              value={name}
              maxLength={32}
              onChange={(e) => setName(e.target.value)}
            />
          </div>
          {!invite && (
            <>
              <button className="primary" value="create">
                <Video />
                Create Meeting
              </button>
              <div className="divider">or</div>
            </>
          )}
          <label htmlFor="code">Join Meeting</label>
          <div className="row">
            <div className="field">
              <Keyboard />
              <input
                id="code"
                placeholder="Enter meeting code"
                value={code}
                maxLength={9}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault()
                    e.currentTarget.form.requestSubmit(
                      e.currentTarget.form.querySelector('.join'),
                    )
                  }
                }}
                onChange={(e) => setCode(format(e.target.value))}
              />
            </div>
            <button className="join" value="join">
              Join <ArrowRight />
            </button>
          </div>
          {error && <p role="alert">{error}</p>}
        </form>
      </section>
      <Landscape />
    </main>
  )
}

function Tile({ user }) {
  const ref = useRef()
  const mine = user.id === 'me'
  useEffect(() => {
    ref.current.srcObject = user.stream
  }, [user.stream])
  return (
    <article className="tile">
      <video
        ref={ref}
        autoPlay
        muted={mine}
        playsInline
        className={user.sharing ? 'screen' : mine ? 'mirror' : ''}
        style={{
          visibility:
            (user.camera || user.sharing) && !user.failed
              ? 'visible'
              : 'hidden',
        }}
      />
      {user.failed
        ? 'Connection failed'
        : !user.camera && !user.sharing && <b>{user.name[0].toUpperCase()}</b>}
      <div>
        {!user.mic && <MicOff size={16} />}
        {mine ? 'You' : user.name}
        {user.sharing && ' · Screen'}
      </div>
    </article>
  )
}

function Chat({ messages, close, send }) {
  const end = useRef()
  useEffect(() => {
    end.current.scrollIntoView()
  }, [messages])
  return (
    <aside>
      <div className="row">
        <strong>Meeting chat</strong>
        <button aria-label="Close chat" onClick={close}>
          <X />
        </button>
      </div>
      <div className="messages">
        {!messages.length && <p>Send a message to everyone in the room.</p>}
        {messages.map((m, i) => (
          <p key={i}>
            <strong>{m.mine ? 'You' : m.name}</strong>
            {m.text}
          </p>
        ))}
        <div ref={end} />
      </div>
      <form
        className="row"
        onSubmit={(e) => {
          e.preventDefault()
          const input = e.target.elements.message
          if (input.value.trim()) send(input.value.trim())
          input.value = ''
        }}
      >
        <input
          name="message"
          aria-label="Message"
          maxLength={1000}
          placeholder="Write a message"
        />
        <button aria-label="Send">
          <Send />
        </button>
      </form>
    </aside>
  )
}

function Room({ code, name, leave }) {
  const call = useRef()
  const invite = useRef()
  const [count, setCount] = useState(1)
  const [people, setPeople] = useState({})
  const [warnings, setWarnings] = useState({})
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')
  const [opened, setOpened] = useState(false)
  const [messages, setMessages] = useState([])
  const [seen, setSeen] = useState(0)
  useEffect(() => {
    call.current = startCall(code, name, {
      people: setPeople,
      count: setCount,
      chat: (message) => setMessages((old) => [...old.slice(-199), message]),
      warning: (kind, text) => setWarnings((old) => ({ ...old, [kind]: text })),
      notice: setNotice,
      error: setError,
    })
    const stop = call.current.stop
    window.addEventListener('pagehide', stop)
    return () => {
      window.removeEventListener('pagehide', stop)
      stop()
    }
  }, [code, name])
  useEffect(() => {
    if (opened) setSeen(messages.at(-1))
  }, [opened, messages])
  const me = people.me
  if (error || !me)
    return (
      <main className="status">
        <p role="status">{error || 'Connecting…'}</p>
        <button onClick={leave}>Back to home</button>
      </main>
    )
  async function copy() {
    try {
      await navigator.clipboard.writeText(location.href)
      setNotice('Invite link copied.')
    } catch {
      setNotice('Copy this link manually — ' + location.href)
    }
  }
  const controls = [
    ...(me.presenting
      ? [
          [
            me.mic ? 'Mute' : 'Unmute',
            me.mic ? Mic : MicOff,
            () => call.current.toggle('audio'),
          ],
          [
            me.camera ? 'Camera off' : 'Camera on',
            me.camera ? Video : VideoOff,
            () => call.current.toggle('video'),
          ],
          [
            me.sharing ? 'Stop sharing' : 'Share screen',
            me.sharing ? MonitorOff : MonitorUp,
            () => call.current.share(),
          ],
        ]
      : []),
    ['Copy invite link', Link2, copy],
    [
      'Chat' + (messages.length && messages.at(-1) !== seen ? ' •' : ''),
      MessageCircle,
      () => setOpened(!opened),
    ],
    ['Leave', PhoneOff, leave],
  ]
  const users = Object.values(people).filter(
    (p) => p.id !== 'me' || me.presenting,
  )
  return (
    <main className="room">
      <div className="info">
        <span>{code}</span>
        <span>
          <UsersRound size={17} /> {count.toLocaleString('en-US')}/1,000
        </span>
        <button onClick={() => invite.current.showModal()}>
          <UserPlus size={16} />
          Add member
        </button>
      </div>
      <dialog ref={invite} className="invite">
        <div className="row">
          <h2>Add member</h2>
          <button aria-label="Close" onClick={() => invite.current.close()}>
            <X />
          </button>
        </div>
        <p>
          Share the link or meeting code <strong>{code}</strong>. Members join
          when they open the invitation and enter their name.
        </p>
        <input
          readOnly
          aria-label="Invite link"
          value={location.href}
          onFocus={(e) => e.target.select()}
        />
        <button
          className="primary"
          onClick={() => {
            invite.current.close()
            copy()
          }}
        >
          <Link2 />
          Copy invite link
        </button>
        <form
          onSubmit={(e) => {
            e.preventDefault()
            const email = e.currentTarget.elements.email.value.trim()
            location.href =
              'mailto:' +
              encodeURIComponent(email) +
              '?subject=Join%20my%20Mile%20Hunt%20meeting&body=' +
              encodeURIComponent(
                'Join my Mile Hunt meeting at ' +
                  location.href +
                  ' or enter code ' +
                  code +
                  '.',
              )
          }}
        >
          <label htmlFor="email">Invite by email</label>
          <input
            id="email"
            name="email"
            type="email"
            required
            placeholder="member@example.com"
          />
          <button>
            <Mail />
            Open email draft
          </button>
        </form>
        {['localhost', '127.0.0.1'].includes(location.hostname) && (
          <p className="warning">
            This link only works on this computer. Other devices need a
            reachable meeting server.
          </p>
        )}
      </dialog>
      <div className="seats">
        <span>
          {me.presenting ? 'Presenting' : 'Watching'} · {users.length}/4 on
          stage
        </span>
        <button
          disabled={!me.presenting && users.length === 4}
          onClick={() => call.current.seat()}
        >
          {me.presenting
            ? 'Step down'
            : users.length === 4
              ? 'Stage full'
              : 'Join stage'}
        </button>{' '}
      </div>
      {[...new Set(Object.values(warnings))].filter(Boolean).map((text) => (
        <div className="warning" role="alert" key={text}>
          {text}
        </div>
      ))}
      {notice && (
        <div className="warning" role="status">
          {notice}
          <button aria-label="Dismiss" onClick={() => setNotice('')}>
            <X size={16} />
          </button>
        </div>
      )}
      <div className="stage">
        <div className={'grid count' + users.length}>
          {!users.length && (
            <p className="empty">
              The stage is open. Join to share audio and video.
            </p>
          )}
          {users.map((user) => (
            <Tile key={user.id} user={user} />
          ))}
        </div>
        {opened && (
          <Chat
            messages={messages}
            close={() => setOpened(false)}
            send={(text) => call.current.send(text)}
          />
        )}
      </div>
      <nav>
        {controls.map(([label, Icon, action]) => (
          <button key={label} onClick={action} title={label} aria-label={label}>
            <Icon />
            <span>{label}</span>
          </button>
        ))}
      </nav>
    </main>
  )
}

function Meeting({ session, setSession }) {
  const { code } = useParams()
  const navigate = useNavigate()

  function enter(code, name) {
    setSession({ code, name })
    navigate('/room/' + code, {
      replace: !!location.pathname.startsWith('/room/'),
    })
  }
  if (!code || session?.code !== code)
    return <Lobby invite={code} enter={enter} />
  return (
    <Room
      {...session}
      leave={() => {
        setSession(null)
        navigate('/', { replace: true })
      }}
    />
  )
}

function App() {
  const [session, setSession] = useState(null)
  const page = <Meeting session={session} setSession={setSession} />
  return (
    <BrowserRouter>
      <Header />
      <Routes>
        <Route path="/room/:code?" element={page} />
        <Route path="/" element={page} />
      </Routes>
    </BrowserRouter>
  )
}
createRoot(document.getElementById('root')).render(<App />)
