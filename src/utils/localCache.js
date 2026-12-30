import { Timestamp } from 'firebase/firestore'

// Guardado en el aparato (IndexedDB) para no volver a pedir a la base lo que ya se cargó.
// Si el navegador no lo permite, todo sigue andando como sin caché.
const DB = 'sandbook-cache'
const STORE = 'kv'

function open() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1)
    req.onupgradeneeded = () => req.result.createObjectStore(STORE)
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
}

async function run(mode, action) {
  const db = await open()
  try {
    return await new Promise((resolve, reject) => {
      const req = action(db.transaction(STORE, mode).objectStore(STORE))
      req.onsuccess = () => resolve(req.result)
      req.onerror = () => reject(req.error)
    })
  } finally {
    db.close()
  }
}

// Las fechas de Firestore se guardan como objetos simples: se vuelven a armar al leer
function revive(value) {
  if (Array.isArray(value)) return value.map(revive)
  if (!value || typeof value !== 'object') return value
  if (typeof value.seconds === 'number' && typeof value.nanoseconds === 'number') {
    return new Timestamp(value.seconds, value.nanoseconds)
  }
  return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, revive(v)]))
}

export async function cacheGet(key) {
  try { return revive(await run('readonly', s => s.get(key))) || null }
  catch { return null }
}

export async function cacheSet(key, value) {
  try { await run('readwrite', s => s.put(JSON.parse(JSON.stringify(value)), key)) }
  catch {}
}
