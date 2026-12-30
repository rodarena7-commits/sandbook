import { useState, useEffect } from 'react'
import { doc, onSnapshot } from 'firebase/firestore'
import { db } from '../../firebase'
import { useAuth } from '../../contexts/AuthContext'

// Lucecita de presencia:
//   verde    = está en la app ahora
//   amarilla = entró hoy y ya salió
//   roja     = hoy no entró
const ONLINE_MS = 3 * 60 * 1000

export function presenceOf(u, now = Date.now()) {
  const ms = u?.lastSeen?.toMillis ? u.lastSeen.toMillis() : (u?.lastSeen?.seconds || 0) * 1000
  if (ms && u.isOnline !== false && now - ms < ONLINE_MS) return 'green'
  if (ms && new Date(ms).toDateString() === new Date(now).toDateString()) return 'yellow'
  return 'red'
}

const STYLES = {
  green:  { cls: 'bg-green-400', glow: '#4ade80', label: 'En la app ahora' },
  yellow: { cls: 'bg-yellow-400', glow: '#facc15', label: 'Entró hoy' },
  red:    { cls: 'bg-red-500', glow: '#ef4444', label: 'Hoy no entró' },
}

// Un solo reloj para todas las lucecitas: el estado cambia aunque no lleguen datos nuevos
const listeners = new Set()
let timer = null
function onTick(fn) {
  listeners.add(fn)
  if (!timer) timer = setInterval(() => listeners.forEach(f => f()), 60 * 1000)
  return () => {
    listeners.delete(fn)
    if (!listeners.size) { clearInterval(timer); timer = null }
  }
}

// Con `user` usa los datos que ya se tienen; con sólo `uid` los consulta
export default function PresenceDot({ user, uid, size = 'w-3 h-3' }) {
  const { user: me } = useAuth()
  const id = uid || user?.uid
  const [fetched, setFetched] = useState(null)
  const [, setTick] = useState(0)

  useEffect(() => onTick(() => setTick(n => n + 1)), [])
  useEffect(() => {
    if (user || !uid) return
    setFetched(null)
    return onSnapshot(doc(db, 'users', uid), s => setFetched(s.data() || {}), () => {})
  }, [uid, !!user])

  const data = user || fetched
  if (!data && id !== me?.uid) return null
  const s = STYLES[id && id === me?.uid ? 'green' : presenceOf(data)]
  return (
    <span title={s.label} role="img" aria-label={s.label}
      className={`absolute bottom-0 right-0 z-10 ${size} ${s.cls} border-2 border-white rounded-full`}
      style={{ boxShadow: `0 0 6px ${s.glow}` }} />
  )
}
