import { useState, useCallback } from 'react'
import {
  collection, getDocs,
  query, orderBy, limit,
} from 'firebase/firestore'
import { db } from '../firebase'

const MAX_READERS = 100
const MAX_ITEMS   = 60

// Momento de la actividad: cuando agregó el libro o cuando le puso me gusta (lo más nuevo)
function activityAt(book) {
  const added = book.addedAt || ''
  const liked = (book.myReaction === 'like' && book.myReactionAt) || ''
  return liked > added ? liked : added
}

// Texto de la acción en el idioma de quien lee (t de useAuth)
export function feedAction(book, t) {
  if (book.myReaction === 'like' && (book.myReactionAt || '') > (book.addedAt || '')) return t('feed_liked')
  if (book.status === 'reading') return t('feed_reading')
  if (book.status === 'read')    return book.rating > 0 ? t('feed_finished_rated', { n: book.rating }) : t('feed_finished')
  if (book.status === 'pending') return t('feed_wants')
  return t('feed_added')
}

// Actividad de todos los lectores con biblioteca pública, se los siga o no
export function useFeed() {
  const [items, setItems]   = useState([])
  const [loading, setLoading] = useState(false)
  const [loaded, setLoaded]   = useState(false)

  const load = useCallback(async () => {
    setLoading(true)

    try {
      const usersSnap = await getDocs(query(collection(db, 'users'), limit(200)))
      const readers = usersSnap.docs
        .map(d => ({ uid: d.id, ...d.data() }))
        .filter(u => u.showLibrary !== false)
        .sort((a, b) => (b.lastSeen?.seconds || 0) - (a.lastSeen?.seconds || 0))
        .slice(0, MAX_READERS)

      const all = []

      await Promise.all(readers.map(async profile => {
        const myBooks = collection(db, 'users', profile.uid, 'myBooks')
        try {
          const snaps = await Promise.all([
            getDocs(query(myBooks, orderBy('addedAt', 'desc'), limit(5))),
            getDocs(query(myBooks, orderBy('myReactionAt', 'desc'), limit(3))),
          ])
          const books = new Map()
          snaps.forEach(s => s.docs.forEach(d => books.set(d.id, { id: d.id, ...d.data() })))
          books.forEach(book => all.push({
            key: `${profile.uid}-${book.id}`,
            user: profile,
            book,
            at: activityAt(book),
          }))
        } catch {
          // Si un lector falla, se muestran los demás
        }
      }))

      all.sort((a, b) => b.at.localeCompare(a.at))
      setItems(all.slice(0, MAX_ITEMS))
    } catch (e) {
      setItems([])
    } finally {
      setLoading(false)
      setLoaded(true)
    }
  }, [])

  return { items, loading, loaded, load }
}
