import { collection, doc, getDoc, getDocs, onSnapshot, query, where, limit, Timestamp } from 'firebase/firestore'
import { db, auth } from '../firebase'
import { cacheGet, cacheSet } from './localCache'
import { ADMIN_EMAIL } from './welcome'

// Lista de usuarios compartida por toda la app. La lista completa se pide como mucho
// cada 12 horas; después sólo se leen los que entraron desde la última vez.
const FULL_EVERY_MS = 12 * 60 * 60 * 1000
const MARGIN_MS = 2 * 60 * 1000

const byId = new Map()
const listeners = new Set()
let owner = null
let stop = null
let fullAt = 0
let ready = false
let saveTimer = null

const millis = t => t?.toMillis ? t.toMillis() : (t?.seconds || 0) * 1000
export const cachedUser = uid => byId.get(uid) || null
const notify = () => listeners.forEach(fn => fn([...byId.values()], ready))

function save() {
  clearTimeout(saveTimer)
  const key = `users:${owner}`
  saveTimer = setTimeout(() => {
    // El correo de los demás sólo se guarda en el aparato del administrador
    const isAdmin = auth.currentUser?.email === ADMIN_EMAIL
    const users = [...byId.values()].map(u => isAdmin ? u : { ...u, email: undefined })
    cacheSet(key, { fullAt, users })
  }, 3000)
}

async function start(uid) {
  const cached = await cacheGet(`users:${uid}`)
  if (owner !== uid) return

  if (cached && Date.now() - cached.fullAt < FULL_EVERY_MS) {
    fullAt = cached.fullAt
    cached.users.forEach(u => byId.set(u.uid, u))
  } else {
    try {
      const snap = await getDocs(query(collection(db, 'users'), limit(1000)))
      if (owner !== uid) return
      byId.clear()
      snap.docs.forEach(d => byId.set(d.id, { uid: d.id, ...d.data() }))
      fullAt = Date.now()
      save()
    } catch {
      // Sin conexión o sin cupo: se muestra lo último guardado
      cached?.users.forEach(u => byId.set(u.uid, u))
    }
  }
  ready = true
  notify()

  let since = 0
  byId.forEach(u => { since = Math.max(since, millis(u.lastSeen)) })
  if (!since) return
  stop = onSnapshot(
    query(collection(db, 'users'), where('lastSeen', '>', Timestamp.fromMillis(since - MARGIN_MS)), limit(1000)),
    snap => {
      snap.docChanges().forEach(change => {
        // 'removed' acá no quiere decir borrado: sólo que salió del filtro
        if (change.type !== 'removed') byId.set(change.doc.id, { uid: change.doc.id, ...change.doc.data() })
      })
      notify()
      save()
    },
    () => {}
  )
}

export function watchUsers(uid, fn) {
  if (owner !== uid) {
    stop?.()
    stop = null
    byId.clear()
    ready = false
    owner = uid
    start(uid)
  }
  listeners.add(fn)
  if (ready) fn([...byId.values()], ready)
  return () => listeners.delete(fn)
}

// Vuelve a leer un solo usuario (por ejemplo, después de seguirlo, para ver sus seguidores)
export async function refreshUser(uid) {
  if (!byId.has(uid)) return
  try {
    const d = await getDoc(doc(db, 'users', uid))
    if (!d.exists()) return
    byId.set(uid, { uid, ...d.data() })
    notify()
    save()
  } catch {}
}
