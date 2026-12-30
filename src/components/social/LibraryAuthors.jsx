import { useState, useEffect, useRef } from 'react'
import { Heart, FileText } from 'lucide-react'
import { useAuth } from '../../contexts/AuthContext'
import { getGlobalAuthorPhoto } from '../../hooks/useGlobalMedia'
import { AuthorDetailSheet } from '../../pages/ProfilePage'

const normalize = s => (s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim()

// Autores de los libros de la biblioteca, sin repetir; primero los que más libros tienen
function authorsFromBooks(books) {
  const map = new Map()
  books.forEach(book => (book.authors || []).forEach(name => {
    const key = normalize(name)
    if (!key) return
    if (!map.has(key)) map.set(key, { key, name, count: 0 })
    map.get(key).count++
  }))
  return [...map.values()].sort((a, b) => b.count - a.count || a.name.localeCompare(b.name))
}

// La misma foto que aparece al abrir un libro (Open Library). Se piden de a pocas para no
// saturar el sitio, y lo encontrado queda guardado en el aparato
const STORE = 'sb_author_olid'
const saved = (() => { try { return JSON.parse(localStorage.getItem(STORE)) || {} } catch { return {} } })()
let running = 0
const waiting = []
async function inTurn(task) {
  if (running >= 3) await new Promise(resolve => waiting.push(resolve))
  else running++
  try { return await task() }
  finally { const next = waiting.shift(); if (next) next(); else running-- }
}

function olResult(olid) {
  return { olid, photoUrl: olid ? `https://covers.openlibrary.org/a/olid/${olid}-M.jpg?default=false` : null }
}

const found = new Map()
async function openLibraryAuthor(name) {
  if (name in saved) return olResult(saved[name])
  if (!found.has(name)) {
    found.set(name, inTurn(async () => {
      try {
        const r = await fetch(`https://openlibrary.org/search/authors.json?q=${encodeURIComponent(name)}&limit=1`,
          AbortSignal.timeout ? { signal: AbortSignal.timeout(8000) } : {})
        if (!r.ok) throw new Error(r.status)
        const d = await r.json()
        saved[name] = d.docs?.[0]?.key?.replace('/authors/', '') || null
        try { localStorage.setItem(STORE, JSON.stringify(saved)) } catch {}
        return olResult(saved[name])
      } catch {
        found.delete(name)
        return {}
      }
    }))
  }
  return found.get(name)
}

// Si Open Library no tiene foto, se usa la de Wikipedia, sólo cuando el artículo
// describe a alguien que escribe o predica (para no poner la foto de otra cosa)
const WRITER = /escrit|autor|author|writer|novel|poet|teólog|theolog|pastor|predicador|preacher|evangel|ilustr|illustrator|filósof|philosoph|periodista|journalist/i
const wiki = new Map()
async function wikipediaPhoto(name) {
  if (!wiki.has(name)) {
    wiki.set(name, (async () => {
      for (const lang of ['es', 'en']) {
        try {
          const r = await fetch(`https://${lang}.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(name.replace(/ /g, '_'))}?redirect=true`)
          if (!r.ok) continue
          const d = await r.json()
          if (d.type === 'standard' && d.thumbnail?.source && WRITER.test(d.description || '')) return d.thumbnail.source
        } catch {}
      }
      return null
    })())
  }
  return wiki.get(name)
}

function AuthorTile({ author, favorite, uid, savedIds, onAddBook, onToggleFav, onViewPosts }) {
  const { t } = useAuth()
  const ref = useRef(null)
  const [visible, setVisible] = useState(false)
  const [info, setInfo]       = useState({ olid: favorite?.olid || null, photoUrl: null })
  const [failed, setFailed]   = useState(false)
  const [open, setOpen]       = useState(false)

  // La foto se busca recién cuando la tarjeta aparece en pantalla
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const obs = new IntersectionObserver(entries => {
      if (entries.some(e => e.isIntersecting)) { setVisible(true); obs.disconnect() }
    }, { rootMargin: '200px' })
    obs.observe(el)
    return () => obs.disconnect()
  }, [])

  useEffect(() => {
    if (!visible) return
    let cancelled = false
    async function load() {
      const own = await getGlobalAuthorPhoto(author.name) || favorite?.photoUrl
      if (own && !cancelled) { setInfo(i => ({ ...i, photoUrl: own })); setFailed(false) }
      const ol = await openLibraryAuthor(author.name)
      if (!cancelled) {
        setInfo({ olid: ol.olid || favorite?.olid || null, photoUrl: own || ol.photoUrl || null })
        setLoaded(true)
      }
    }
    load()
    return () => { cancelled = true }
  }, [visible, author.name])

  // Sin foto, o la de Open Library no existe: probar Wikipedia una vez
  const [loaded, setLoaded] = useState(false)
  const triedWiki = useRef(false)
  async function tryWikipedia() {
    if (triedWiki.current) { setFailed(true); return }
    triedWiki.current = true
    const url = await wikipediaPhoto(author.name)
    if (url) { setInfo(i => ({ ...i, photoUrl: url })); setFailed(false) }
    else setFailed(true)
  }
  useEffect(() => { if (loaded && !info.photoUrl) tryWikipedia() }, [loaded, info.photoUrl])

  const photo  = !failed && info.photoUrl
  const detail = { name: author.name, olid: info.olid, photoUrl: photo || null, id: favorite?.id }
  const isFav  = !!favorite

  return (
    <div ref={ref} className="flex flex-col items-center text-center bg-white rounded-2xl p-2 shadow-sm border border-slate-100 min-w-0">
      <button onClick={() => setOpen(true)} className="w-full flex flex-col items-center">
        <div className="relative w-14 h-14 rounded-full bg-amber-100 border-2 border-amber-200 overflow-hidden flex items-center justify-center font-bold text-amber-600 text-lg">
          {author.name.split(' ').map(w => w[0]).join('').slice(0, 2).toUpperCase()}
          {photo && <img src={photo} alt={author.name} referrerPolicy="no-referrer" onError={tryWikipedia}
            className="absolute inset-0 w-full h-full object-cover text-transparent" />}
        </div>
        <p className="w-full mt-1.5 text-xs font-semibold text-slate-800 line-clamp-2 leading-tight min-h-[2rem]">{author.name}</p>
        <p className="text-[10px] text-slate-400">{author.count} {t('lib_books_count')}</p>
      </button>
      <button onClick={() => onToggleFav(detail, isFav)} aria-label={author.name}
        className={`w-full mt-1.5 py-1.5 rounded-full flex items-center justify-center ${isFav ? 'bg-red-100' : 'bg-slate-100'}`}>
        <Heart size={14} className={isFav ? 'fill-red-500 text-red-500' : 'text-slate-500'} />
      </button>
      <button onClick={() => onViewPosts(author)} aria-label={t('ac_view_posts', { name: author.name })}
        className="w-full mt-1 py-1.5 rounded-full bg-slate-100 text-slate-600 flex items-center justify-center">
        <FileText size={14} />
      </button>

      {open && (
        <div className="text-left">
          <AuthorDetailSheet author={detail} uid={uid} savedIds={savedIds} onAddBook={onAddBook}
            onPhotoSaved={(_, url) => { setInfo(i => ({ ...i, photoUrl: url })); setFailed(false) }}
            onClose={() => setOpen(false)} />
        </div>
      )}
    </div>
  )
}

export default function LibraryAuthors({ books, filter = '', favorites, uid, addBook, onToggleFav, onViewPosts }) {
  const all = authorsFromBooks(books || [])
  const q = normalize(filter)
  const list = q ? all.filter(a => a.key.includes(q)) : all
  const savedIds = new Set((books || []).map(b => b.bookId))
  const favByName = new Map(favorites.map(f => [normalize(f.name), f]))

  return (
    <div className="grid grid-cols-[repeat(auto-fill,minmax(96px,1fr))] gap-2">
      {list.map(author => (
        <AuthorTile key={author.key} author={author} favorite={favByName.get(author.key)}
          uid={uid} savedIds={savedIds} onToggleFav={onToggleFav} onViewPosts={onViewPosts}
          onAddBook={b => addBook(uid, b.bookId, {
            title: b.title, authors: b.authors?.length ? b.authors : [author.name],
            thumbnail: b.thumbnail || null, description: b.description || '',
            pageCount: b.pageCount || 0, publishedDate: b.publishedDate || '',
            categories: b.categories || [],
            status: 'library', isFavorite: false, inLibrary: true,
          })} />
      ))}
    </div>
  )
}
