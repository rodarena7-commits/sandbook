import { useState, useMemo, useEffect } from 'react'
import { doc, updateDoc, getDoc } from 'firebase/firestore'
import { BookOpen, Star, LogOut, Pencil, Check, X, Bell, BellOff, Camera, Settings, Loader2, ChevronRight, ArrowLeft, Upload, CalendarDays, Share2, Plus } from 'lucide-react'
import { db } from '../firebase'
import { useAuth } from '../contexts/AuthContext'
import { useBooks } from '../hooks/useBooks'
import { useNotifications } from '../hooks/useNotifications'
import { searchBooks } from '../hooks/useGoogleBooks'
import ImagePickerSheet from '../components/ui/ImagePickerSheet'
import AvatarActions from '../components/status/AvatarActions'
import CountryFlag from '../components/ui/CountryFlag'
import BookDetailSheet from '../components/books/BookDetailSheet'
import StatusRing from '../components/status/StatusRing'
import { savePhotoWithHistory } from '../hooks/usePhotoHistory'
import { timeAgo as timeAgoText } from '../utils/timeAgo'
import SettingsSheet from '../components/profile/SettingsSheet'
import { respondToLoan } from '../hooks/useLoanRequests'
import { cleanThumbnail } from '../utils/cleanThumbnail'
import ReadingPlanView from '../components/books/ReadingPlanView'
import RelaxPlanView from '../components/books/RelaxPlanView'
import TimePlanView from '../components/books/TimePlanView'
import { formatDuration } from '../contexts/ReadingTimerContext'
import BiblePlanView from '../components/books/BiblePlanView'
import CreatePlanSheet from '../components/books/CreatePlanSheet'
import { createReadingPlan, createRelaxPlan, createTimePlan } from '../hooks/useReadingPlan'
import { isBibleBook, initBiblePlan } from '../hooks/useBibleProgress'
import { useFavoriteAuthors } from '../hooks/useFavoriteAuthors'
import { getGlobalAuthorPhoto, saveGlobalAuthorPhoto } from '../hooks/useGlobalMedia'
import UserProfileScreen from '../components/social/UserProfileScreen'
import { useUsers } from '../hooks/useUsers'


// ── Sheet de detalle de autor: bio + carrusel de libros ───────────────
export function AuthorDetailSheet({ author, uid, savedIds, onAddBook, onPhotoSaved, onClose }) {
  const { t } = useAuth()
  const [photo,       setPhoto]       = useState(author.photoUrl || null)
  const [bio,         setBio]         = useState(null)
  const [books,       setBooks]       = useState([])
  const [booksError,  setBooksError]  = useState(false)
  const [adding,      setAdding]      = useState(null)
  const [loading,     setLoading]     = useState(true)
  const [showPicker,  setShowPicker]  = useState(false)

  useEffect(() => {
    getGlobalAuthorPhoto(author.name).then(url => { if (url) setPhoto(url) })

    async function loadBio() {
      // Bio desde OpenLibrary
      if (author.olid) {
        try {
          const res  = await fetch(`https://openlibrary.org/authors/${author.olid}.json`,
            AbortSignal.timeout ? { signal: AbortSignal.timeout(8000) } : {})
          const data = await res.json()
          const raw  = typeof data.bio === 'string' ? data.bio
                     : typeof data.bio?.value === 'string' ? data.bio.value : ''
          setBio(raw.replace(/\n+/g, ' ').slice(0, 500) || null)
          // Foto de OpenLibrary si no hay una guardada
          if (!photo) {
            const coverUrl = `https://covers.openlibrary.org/a/olid/${author.olid}-M.jpg`
            const img = new Image()
            img.onload = () => setPhoto(coverUrl)
            img.src = coverUrl
          }
        } catch {}
      }
    }
    async function load() {
      // Libros: Google Books con reintento y, si falla, Open Library
      try {
        const found = await searchBooks(author.name, 'author')
        // Sin repetir el mismo título (ediciones distintas)
        const seen = new Set()
        setBooks(found.filter(b => {
          const k = (b.title || '').toLowerCase().trim()
          if (!k || seen.has(k)) return false
          seen.add(k)
          return true
        }))
      } catch {
        setBooksError(true)
      }
      setLoading(false)
    }
    loadBio()
    load()
  }, [author.olid, author.name])

  async function handleAdd(b) {
    if (!onAddBook || adding) return
    setAdding(b.bookId)
    try { await onAddBook(b) } finally { setAdding(null) }
  }

  async function handlePhotoSave(url) {
    setPhoto(url)
    if (uid) await saveGlobalAuthorPhoto(author.name, url, uid)
    onPhotoSaved?.(author.id, url)
    setShowPicker(false)
  }

  return (
    <>
      <div className="fixed inset-0 z-[80] flex items-end">
        <div className="absolute inset-0 bg-black/50" onClick={onClose} />
        <div className="relative w-full bg-white rounded-t-3xl shadow-2xl max-h-[85vh] flex flex-col">

          {/* Header */}
          <div className="flex items-center gap-4 p-5 border-b border-slate-100 flex-shrink-0">
            <div className="relative group flex-shrink-0">
              {photo ? (
                <img src={photo} alt={author.name}
                  className="w-16 h-16 rounded-2xl object-cover shadow-sm border border-slate-100"
                  onError={() => setPhoto(null)} />
              ) : (
                <div className="w-16 h-16 rounded-2xl bg-slate-100 flex items-center justify-center">
                  <BookOpen size={22} className="text-slate-300" />
                </div>
              )}
              <button onClick={() => setShowPicker(true)}
                className="absolute -bottom-1 -right-1 w-6 h-6 bg-amber-500 rounded-full flex items-center justify-center shadow-sm border-2 border-white">
                <Upload size={9} className="text-white" />
              </button>
            </div>
            <div className="flex-1 min-w-0">
              <h3 className="font-bold text-slate-800 text-base leading-tight">{author.name}</h3>
              {author.topWork && <p className="text-xs text-slate-400 italic mt-0.5 truncate">"{author.topWork}"</p>}
              {author.workCount > 0 && <p className="text-[10px] text-slate-400 mt-0.5">{t('detail_works', { n: author.workCount })}</p>}
            </div>
            <button onClick={onClose}
              className="w-8 h-8 flex items-center justify-center rounded-full bg-slate-100 text-slate-500 flex-shrink-0">
              <X size={16} />
            </button>
          </div>

          {/* Contenido */}
          <div className="flex-1 overflow-y-auto p-5">
            {loading ? (
              <div className="flex justify-center py-10">
                <Loader2 size={22} className="animate-spin text-slate-200" />
              </div>
            ) : (
              <>
                {bio && (
                  <div className="mb-5">
                    <p className="text-[10px] font-semibold text-slate-400 uppercase tracking-wide mb-2">{t('prof_biography')}</p>
                    <p className="text-sm text-slate-600 leading-relaxed">{bio}</p>
                  </div>
                )}
                {books.length > 0 && (
                  <div>
                    <p className="text-[10px] font-semibold text-slate-400 uppercase tracking-wide mb-3">
                      {t('prof_books_by', { name: author.name, n: books.length })}
                    </p>
                    {/* La misma grilla que la biblioteca */}
                    <div className="grid grid-cols-3 lg:grid-cols-8 gap-3">
                      {books.map(b => {
                        const saved = savedIds?.has(b.bookId)
                        return (
                          <div key={b.bookId} className="flex flex-col">
                            {b.thumbnail ? (
                              <img src={b.thumbnail} alt={b.title} referrerPolicy="no-referrer"
                                className="w-full aspect-[2/3] object-cover rounded-xl shadow-sm" />
                            ) : (
                              <div className="w-full aspect-[2/3] bg-slate-100 rounded-xl flex items-center justify-center">
                                <BookOpen size={16} className="text-slate-300" />
                              </div>
                            )}
                            <p className="text-[10px] text-slate-600 font-medium mt-1.5 line-clamp-2 leading-tight">{b.title}</p>
                            {b.publishedDate && (
                              <p className="text-[9px] text-slate-300">{b.publishedDate.slice(0, 4)}</p>
                            )}
                            {onAddBook && (
                              <button
                                onClick={() => handleAdd(b)}
                                disabled={saved || adding === b.bookId}
                                className={`mt-1.5 py-1 rounded-lg text-[10px] font-semibold flex items-center justify-center gap-1 transition-all ${
                                  saved ? 'bg-green-50 text-green-600' : 'bg-amber-50 text-amber-600 active:scale-95'
                                }`}
                              >
                                {saved ? <><Check size={10} /> {t('prof_in_library')}</>
                                  : adding === b.bookId ? <Loader2 size={10} className="animate-spin" />
                                  : <><Plus size={10} /> {t('common_add')}</>}
                              </button>
                            )}
                          </div>
                        )
                      })}
                    </div>
                  </div>
                )}
                {booksError && (
                  <p className="text-xs text-slate-400 text-center py-4">{t('prof_books_error')}</p>
                )}
                {!bio && books.length === 0 && !booksError && (
                  <p className="text-xs text-slate-400 text-center py-8">{t('prof_no_info')}</p>
                )}
              </>
            )}
          </div>
        </div>
      </div>

      {showPicker && (
        <>
          <div className="fixed inset-0 bg-black/40 z-[85]" onClick={() => setShowPicker(false)} />
          <div className="fixed inset-0 z-[86] flex items-end">
            <ImagePickerSheet
              title={t('detail_author_photo', { name: author.name })}
              onSave={handlePhotoSave}
              onClose={() => setShowPicker(false)}
            />
          </div>
        </>
      )}
    </>
  )
}

// ── Avatar de autor favorito — toca para abrir detalle ────────────────
function FavAuthorAvatar({ author, uid, savedIds, onAddBook, onPhotoSaved }) {
  const { t } = useAuth()
  const [photo,      setPhoto]      = useState(author.photoUrl || null)
  const [showDetail, setShowDetail] = useState(false)

  useEffect(() => {
    getGlobalAuthorPhoto(author.name).then(url => { if (url) setPhoto(url) })
  }, [author.name])

  return (
    <>
      <button
        onClick={() => setShowDetail(true)}
        className="flex flex-col items-center w-16 active:scale-95 transition-all"
      >
        {photo ? (
          <img
            src={photo}
            alt={author.name}
            className="w-14 h-14 rounded-full object-cover border-2 border-amber-200 shadow-sm"
            onError={() => setPhoto(null)}
          />
        ) : (
          <div className="w-14 h-14 rounded-full bg-slate-100 border-2 border-amber-200 flex flex-col items-center justify-center gap-0.5">
            <BookOpen size={14} className="text-slate-300"/>
            <span className="text-[7px] text-slate-400">{t('prof_add_photo_small')}</span>
          </div>
        )}
        <p className="text-[9px] text-slate-600 text-center leading-tight mt-1.5 line-clamp-2">{author.name}</p>
      </button>

      {showDetail && (
        <AuthorDetailSheet
          author={author}
          uid={uid}
          savedIds={savedIds}
          onAddBook={onAddBook}
          onPhotoSaved={(id, url) => { setPhoto(url); onPhotoSaved?.(id, url) }}
          onClose={() => setShowDetail(false)}
        />
      )}
    </>
  )
}

// ── User List Screen (full screen) ────────────────────────
function UserListScreen({ title, uids, myFollowing = [], myUid, myProfile, setMyProfile, onClose }) {
  const { t } = useAuth()
  const [users, setUsers]       = useState(null)
  const [selected, setSelected] = useState(null)
  const mutualSet = new Set(myFollowing)

  const { getUserBooks, followUser, unfollowUser } = useUsers(myUid, myProfile, setMyProfile)

  useMemo(async () => {
    const profiles = await Promise.all(
      uids.map(async uid => {
        const snap = await getDoc(doc(db, 'users', uid))
        return snap.exists() ? { uid, ...snap.data() } : null
      })
    )
    setUsers(profiles.filter(Boolean))
  }, [uids.join(',')])

  function Av({ photoURL, displayName, size = 11 }) {
    const init = (displayName||'?').split(' ').map(w=>w[0]).join('').slice(0,2).toUpperCase()
    if (photoURL) return <img src={photoURL} alt="" referrerPolicy="no-referrer" className={`w-${size} h-${size} rounded-full object-cover border-2 border-amber-200 flex-shrink-0`} />
    return <div className={`w-${size} h-${size} rounded-full bg-amber-100 border-2 border-amber-200 flex items-center justify-center font-bold text-amber-600 text-sm flex-shrink-0`}>{init}</div>
  }

  // Abre el perfil completo con UserProfileScreen
  if (selected) {
    return (
      <UserProfileScreen
        targetUser={selected}
        isFollowing={(myProfile?.following || []).includes(selected.uid)}
        onFollow={async uid => { await followUser(uid) }}
        onUnfollow={async uid => { await unfollowUser(uid); setSelected(null) }}
        onMessage={null}
        onBack={() => setSelected(null)}
        getUserBooks={getUserBooks}
      />
    )
  }

  return (
    <div className="fixed inset-0 z-[61] bg-slate-50 flex flex-col w-full max-w-5xl mx-auto">
      {/* Header */}
      <div className="bg-white shadow-sm flex items-center gap-3 px-4 pt-12 pb-4 flex-shrink-0">
        <button onClick={onClose} className="flex items-center gap-2 text-slate-500 hover:text-amber-500 transition-colors">
          <ArrowLeft size={18} />
        </button>
        <h1 className="text-lg font-bold text-slate-800">{title}</h1>
        {users && <span className="text-sm text-slate-400 ml-auto">({users.length})</span>}
      </div>

      <div className="overflow-y-auto flex-1 px-4 py-4 flex flex-col gap-2">
        {users === null && (
          <div className="flex justify-center py-16"><Loader2 size={28} className="animate-spin text-amber-400" /></div>
        )}
        {users?.length === 0 && (
          <div className="flex flex-col items-center justify-center py-24 text-slate-400">
            <p className="text-4xl mb-3">👥</p>
            <p className="font-semibold text-slate-500 text-sm">{t('prof_nobody')}</p>
          </div>
        )}
        {users?.map(u => (
          <button key={u.uid} onClick={() => setSelected(u)}
            className="flex items-center gap-3 bg-white rounded-2xl px-4 py-3 shadow-sm border border-slate-100 text-left active:bg-slate-50 transition-all">
            <Av photoURL={u.photoURL} displayName={u.displayName} size={12} />
            <div className="flex-1 min-w-0">
              <p className="text-sm font-semibold text-slate-800 line-clamp-1">{u.displayName || 'Lector'}</p>
              <div className="flex gap-2 text-[10px] text-slate-400 mt-0.5">
                <span>{t('prof_n_followers', { n: (u.followers||[]).length })}</span>
                {mutualSet.has(u.uid) && <span className="text-amber-500 font-medium">{t('prof_mutual_tag')}</span>}
              </div>
              {u.bio && <p className="text-[10px] text-slate-400 italic line-clamp-1 mt-0.5">"{u.bio}"</p>}
            </div>
            <ChevronRight size={15} className="text-slate-300 flex-shrink-0" />
          </button>
        ))}
      </div>
    </div>
  )
}

// ── Bio Editor ─────────────────────────────────────────────
function BioEditor({ bio, uid, onSave }) {
  const { t } = useAuth()
  const [editing, setEditing] = useState(false)
  const [value, setValue] = useState(bio || '')
  const [saving, setSaving] = useState(false)

  async function save() {
    setSaving(true)
    await updateDoc(doc(db, 'users', uid), { bio: value.trim() })
    onSave(value.trim())
    setSaving(false)
    setEditing(false)
  }

  if (editing) {
    return (
      <div className="w-full">
        <textarea autoFocus value={value} onChange={e => setValue(e.target.value)}
          maxLength={150} rows={3}
          className="w-full px-3 py-2 text-sm text-slate-700 bg-slate-100 rounded-2xl outline-none focus:ring-2 focus:ring-amber-400 resize-none"
          placeholder={t('prof_bio_placeholder')} />
        <div className="flex items-center justify-between mt-1.5 px-1">
          <span className="text-[10px] text-slate-300">{value.length}/150</span>
          <div className="flex gap-2">
            <button onClick={() => { setValue(bio || ''); setEditing(false) }} className="p-1.5 rounded-full text-slate-400"><X size={14} /></button>
            <button onClick={save} disabled={saving} className="p-1.5 rounded-full bg-amber-500 text-white disabled:opacity-50"><Check size={14} /></button>
          </div>
        </div>
      </div>
    )
  }

  return (
    <button onClick={() => setEditing(true)} className="w-full text-left group flex items-start gap-2">
      <p className={`text-sm flex-1 leading-relaxed ${bio ? 'text-slate-600' : 'text-slate-300 italic'}`}>
        {bio || t('prof_add_bio')}
      </p>
      <Pencil size={12} className="text-slate-300 group-hover:text-amber-400 flex-shrink-0 mt-0.5 transition-colors" />
    </button>
  )
}

// ── Notification Item ──────────────────────────────────────
function NotificationItem({ notif, uid, onRead }) {
  const { t, language } = useAuth()
  const timeAgo = ts => timeAgoText(ts, t, language)
  const icon = notif.type === 'recommendation' ? '📖'
    : notif.type === 'loan_request' ? '📚'
    : notif.type === 'new_follower' ? '👤' : '🔔'

  if (notif.type === 'loan_request') {
    return (
      <div className={`flex gap-3 items-start px-3 py-3 rounded-2xl ${notif.read ? 'bg-slate-50' : 'bg-amber-50 border border-amber-100'}`}>
        <span className="text-xl flex-shrink-0">📚</span>
        <div className="flex-1 min-w-0">
          <p className="text-xs text-slate-700 leading-relaxed mb-2">
            {t('notif_loan', { name: notif.fromName, book: notif.bookTitle })}
            {notif.message && <span className="text-slate-500"> — "{notif.message}"</span>}
          </p>
          <div className="flex gap-2">
            <button onClick={async () => { await respondToLoan(uid, notif.loanRequestId, true); onRead(notif.id) }}
              className="px-3 py-1.5 bg-green-500 text-white rounded-full text-[10px] font-semibold active:scale-95">
              {t('notif_accept')}
            </button>
            <button onClick={async () => { await respondToLoan(uid, notif.loanRequestId, false); onRead(notif.id) }}
              className="px-3 py-1.5 bg-slate-200 text-slate-600 rounded-full text-[10px] font-semibold active:scale-95">
              {t('notif_reject')}
            </button>
          </div>
          <p className="text-[10px] text-slate-400 mt-1.5">{timeAgo(notif.createdAt)}</p>
        </div>
        {!notif.read && <div className="w-2 h-2 rounded-full bg-amber-500 flex-shrink-0 mt-1" />}
      </div>
    )
  }

  return (
    <button onClick={() => !notif.read && onRead(notif.id)}
      className={`w-full flex gap-3 items-start text-left px-3 py-3 rounded-2xl transition-all ${notif.read ? 'bg-slate-50' : 'bg-amber-50 border border-amber-100'}`}>
      <span className="text-xl flex-shrink-0">{icon}</span>
      <div className="flex-1 min-w-0">
        <p className="text-xs text-slate-700 leading-relaxed">
          {t(notif.type === 'recommendation' ? 'notif_recommended' : 'notif_follows', { name: notif.fromName })}{' '}
          {notif.message && <span className="text-slate-600">"{notif.message}"</span>}
        </p>
        <p className="text-[10px] text-slate-400 mt-0.5">{timeAgo(notif.createdAt)}</p>
      </div>
      {!notif.read && <div className="w-2 h-2 rounded-full bg-amber-500 flex-shrink-0 mt-1" />}
    </button>
  )
}

// ── Book Row ───────────────────────────────────────────────
function BookRow({ book, onOpen }) {
  return (
    <button type="button" onClick={() => onOpen(book)}
      className="w-full text-left flex gap-3 items-center bg-slate-50 rounded-2xl px-3 py-2.5 active:scale-[0.98] transition-all">
      {cleanThumbnail(book.customThumbnail || book.thumbnail) ? (
        <img src={cleanThumbnail(book.customThumbnail || book.thumbnail)} alt="" className="w-9 h-12 object-cover rounded-lg shadow-sm flex-shrink-0" />
      ) : (
        <div className="w-9 h-12 bg-slate-200 rounded-lg flex items-center justify-center flex-shrink-0">
          <BookOpen size={14} className="text-slate-400" />
        </div>
      )}
      <div className="flex-1 min-w-0">
        <p className="text-xs font-semibold text-slate-800 line-clamp-1">{book.title}</p>
        {book.authors?.length > 0 && <p className="text-[10px] text-slate-400 line-clamp-1">{book.authors[0]}</p>}
        {book.rating > 0 && (
          <div className="flex gap-0.5 mt-1">
            {[1,2,3,4,5].map(n => (
              <Star key={n} size={8} className={n <= book.rating ? 'fill-amber-400 text-amber-400' : 'text-slate-200'} />
            ))}
          </div>
        )}
      </div>
      <ChevronRight size={16} className="text-slate-300 flex-shrink-0" />
    </button>
  )
}

// ── Plan Screen ────────────────────────────────────────────
function PlanScreen({ books, uid, updateStatus, onClose }) {
  const { t } = useAuth()
  const planBooks    = books.filter(b => b.readingPlan || b.relaxPlan || b.biblePlan || b.timePlan)
  const nonPlanBooks = books.filter(b => !b.readingPlan && !b.relaxPlan && !b.biblePlan && !b.timePlan && b.status !== 'read')

  const [viewPlanBook,  setViewPlanBook]  = useState(null)
  const [viewRelaxBook, setViewRelaxBook] = useState(null)
  const [viewBibleBook, setViewBibleBook] = useState(null)
  const [viewTimeBook,  setViewTimeBook]  = useState(null)
  const [showPicker,    setShowPicker]    = useState(false)
  const [createBook,    setCreateBook]    = useState(null)

  if (viewPlanBook) return (
    <ReadingPlanView
      book={books.find(b => b.bookId === viewPlanBook.bookId) || viewPlanBook}
      uid={uid}
      onClose={() => setViewPlanBook(null)}
      onDelete={() => setViewPlanBook(null)}
      onFinish={() => { updateStatus(uid, viewPlanBook.bookId, 'read'); setViewPlanBook(null) }}
    />
  )

  if (viewRelaxBook) return (
    <RelaxPlanView
      book={books.find(b => b.bookId === viewRelaxBook.bookId) || viewRelaxBook}
      uid={uid}
      isBible={isBibleBook(viewRelaxBook)}
      onClose={() => setViewRelaxBook(null)}
      onDelete={() => setViewRelaxBook(null)}
      onFinish={() => { updateStatus(uid, viewRelaxBook.bookId, 'read'); setViewRelaxBook(null) }}
    />
  )

  if (viewTimeBook) return (
    <TimePlanView
      book={books.find(b => b.bookId === viewTimeBook.bookId) || viewTimeBook}
      uid={uid}
      onClose={() => setViewTimeBook(null)}
      onDelete={() => setViewTimeBook(null)}
    />
  )

  if (viewBibleBook) return (
    <BiblePlanView
      book={books.find(b => b.bookId === viewBibleBook.bookId) || viewBibleBook}
      uid={uid}
      onClose={() => setViewBibleBook(null)}
      onDelete={() => setViewBibleBook(null)}
    />
  )

  return (
    <div className="fixed inset-0 z-[60] bg-slate-50 flex flex-col w-full max-w-5xl mx-auto">
      {/* Header */}
      <div className="bg-white shadow-sm flex items-center gap-3 px-4 pt-12 pb-3 flex-shrink-0">
        <button onClick={onClose} className="w-8 h-8 flex items-center justify-center rounded-full bg-slate-100 text-slate-500 flex-shrink-0">
          <ArrowLeft size={16} />
        </button>
        <h1 className="flex-1 text-base font-bold text-slate-800">{t('plans_my')}</h1>
        <button
          onClick={() => setShowPicker(true)}
          className="w-8 h-8 flex items-center justify-center rounded-full bg-amber-500 text-white shadow-sm active:scale-95 transition-all"
        >
          <Plus size={16} />
        </button>
      </div>

      {/* Plan books list */}
      <div className="overflow-y-auto flex-1 px-4 py-4 flex flex-col gap-3">
        {planBooks.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-20 text-slate-400">
            <CalendarDays size={40} className="mb-3 text-slate-200" />
            <p className="font-semibold text-slate-500 text-sm">{t('plans_none')}</p>
            <p className="text-xs mt-1">{t('plans_none_desc')}</p>
          </div>
        ) : (
          planBooks.map(book => {
            const cover = cleanThumbnail(book.customThumbnail || book.thumbnail)
            const metaPct = book.readingPlan?.totalDays > 0
              ? Math.round((Object.values(book.planDays || {}).filter(d => d?.checked).length / book.readingPlan.totalDays) * 100)
              : null
            const relaxPct = book.relaxPlan?.totalPages > 0
              ? Math.min(100, Math.round(((book.currentPage || 0) / book.relaxPlan.totalPages) * 100))
              : null
            const pct = metaPct ?? relaxPct ?? null

            return (
              <button
                key={book.bookId}
                onClick={() => {
                  if (book.relaxPlan)        setViewRelaxBook(book)
                  else if (book.readingPlan) setViewPlanBook(book)
                  else if (book.biblePlan)   setViewBibleBook(book)
                  else if (book.timePlan)    setViewTimeBook(book)
                }}
                className="flex gap-3 items-center bg-white rounded-2xl px-3 py-3 shadow-sm border border-slate-100 text-left active:bg-slate-50 transition-all"
              >
                {cover ? (
                  <img src={cover} alt="" className="w-10 h-14 object-cover rounded-xl shadow-sm flex-shrink-0" />
                ) : (
                  <div className="w-10 h-14 bg-slate-100 rounded-xl flex items-center justify-center flex-shrink-0">
                    <BookOpen size={14} className="text-slate-300" />
                  </div>
                )}
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-semibold text-slate-800 line-clamp-1">{book.title}</p>
                  {book.authors?.length > 0 && (
                    <p className="text-[10px] text-slate-400 mb-1.5 line-clamp-1">{book.authors[0]}</p>
                  )}
                  <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-full ${
                    book.relaxPlan ? 'bg-blue-100 text-blue-600'
                    : book.biblePlan ? 'bg-purple-100 text-purple-600'
                    : book.timePlan ? 'bg-violet-100 text-violet-600'
                    : 'bg-amber-100 text-amber-600'
                  }`}>
                    {book.biblePlan ? t('plan_bible_name') : book.relaxPlan ? t('plan_relax_name') : book.timePlan ? `${t('plan_time_name')} · ${formatDuration(book.timeTotalSeconds || 0)}` : t('plan_meta_name')}
                  </span>
                  {pct !== null && (
                    <>
                      <div className="w-full h-1 bg-slate-100 rounded-full mt-2 overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all ${pct >= 100 ? 'bg-green-400' : book.relaxPlan ? 'bg-blue-400' : 'bg-amber-400'}`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                      <p className={`text-[10px] mt-0.5 ${pct >= 100 ? 'text-green-500 font-medium' : 'text-slate-400'}`}>
                        {pct >= 100 ? t('plans_completed') : t('plans_pct', { pct })}
                      </p>
                    </>
                  )}
                </div>
                <ChevronRight size={14} className="text-slate-300 flex-shrink-0" />
              </button>
            )
          })
        )}
      </div>

      {/* Book picker sheet */}
      {showPicker && (
        <div className="fixed inset-0 z-[65] flex items-end">
          <div className="absolute inset-0 bg-black/40" onClick={() => setShowPicker(false)} />
          <div className="relative w-full bg-white rounded-t-3xl shadow-2xl max-h-[75vh] flex flex-col">
            <div className="flex items-center justify-between px-5 pt-5 pb-3 border-b border-slate-100 flex-shrink-0">
              <h3 className="font-bold text-slate-800">{t('plans_add_book')}</h3>
              <button onClick={() => setShowPicker(false)} className="w-7 h-7 flex items-center justify-center rounded-full bg-slate-100 text-slate-400">
                <X size={14} />
              </button>
            </div>
            {nonPlanBooks.length === 0 ? (
              <div className="flex flex-col items-center py-12 text-slate-400">
                <p className="text-sm text-center px-6">{t('plans_all_have')}</p>
              </div>
            ) : (
              <div className="overflow-y-auto flex-1 px-4 py-3 flex flex-col gap-2 pb-8">
                {nonPlanBooks.map(book => {
                  const cover = cleanThumbnail(book.customThumbnail || book.thumbnail)
                  return (
                    <button
                      key={book.bookId}
                      onClick={() => { setCreateBook(book); setShowPicker(false) }}
                      className="flex gap-3 items-center bg-slate-50 rounded-2xl px-3 py-2.5 text-left active:bg-amber-50 transition-all"
                    >
                      {cover ? (
                        <img src={cover} alt="" className="w-8 h-11 object-cover rounded-lg shadow-sm flex-shrink-0" />
                      ) : (
                        <div className="w-8 h-11 bg-slate-200 rounded-lg flex items-center justify-center flex-shrink-0">
                          <BookOpen size={12} className="text-slate-300" />
                        </div>
                      )}
                      <div className="flex-1 min-w-0">
                        <p className="text-xs font-semibold text-slate-800 line-clamp-1">{book.title}</p>
                        {book.authors?.length > 0 && (
                          <p className="text-[10px] text-slate-400 line-clamp-1">{book.authors[0]}</p>
                        )}
                      </div>
                      <Plus size={14} className="text-amber-400 flex-shrink-0" />
                    </button>
                  )
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Create plan sheet */}
      {createBook && (
        <>
          <div className="fixed inset-0 bg-black/40 z-[65]" onClick={() => setCreateBook(null)} />
          <CreatePlanSheet
            book={createBook}
            isBible={isBibleBook(createBook)}
            onCreate={async (type, pages, days) => {
              if (type === 'relax')       await createRelaxPlan(uid, createBook.bookId, pages)
              else if (type === 'time')   await createTimePlan(uid, createBook.bookId, pages, days)
              else if (type === 'bible')  await initBiblePlan(uid, createBook.bookId)
              else                        await createReadingPlan(uid, createBook.bookId, pages, days)
              setCreateBook(null)
            }}
            onClose={() => setCreateBook(null)}
          />
        </>
      )}
    </div>
  )
}

// ── Main Page ──────────────────────────────────────────────
export default function ProfilePage({ onGoToPlan }) {
  const { user, profile, setProfile, logout, t } = useAuth()
  const { books, updateStatus, addBook, toggleFavorite, removeBook, saveReview, savePrivateNotes, setCoReader, removeCoReader, updateLoanedTo } = useBooks(user?.uid)
  const [openBook, setOpenBook] = useState(null)
  const savedBookIds = useMemo(() => new Set(books.map(b => b.bookId)), [books])
  const { authors: favAuthors, updateAuthorPhoto } = useFavoriteAuthors(user?.uid)
  const { notifications, unreadCount, markRead, markAllRead } = useNotifications(user?.uid)

  const [showNotifs, setShowNotifs]     = useState(false)
  const [pickerTarget, setPickerTarget] = useState(null)
  const [showSettings, setShowSettings] = useState(false)
  const [userListMode, setUserListMode] = useState(null) // 'following' | 'followers' | 'mutual'
  const [showPlanScreen, setShowPlanScreen] = useState(false)

  const stats = useMemo(() => ({
    total:     books.length,
    reading:   books.filter(b => b.status === 'reading').length,
    read:      books.filter(b => b.status === 'read').length,
    fav:       books.filter(b => b.isFavorite).length,
  }), [books])

  const reading = useMemo(() => books.filter(b => b.status === 'reading').slice(0, 3), [books])
  const recents = useMemo(() => books.filter(b => b.status === 'read').slice(0, 3), [books])

  const memberSince = profile?.createdAt?.seconds
    ? new Date(profile.createdAt.seconds * 1000).toLocaleDateString('es-AR', { month: 'long', year: 'numeric' })
    : null

  const notifsEnabled  = profile?.notificationsEnabled !== false
  const followingCount = (profile?.following || []).length
  const followersCount = (profile?.followers || []).length

  async function toggleNotifications() {
    const next = !notifsEnabled
    await updateDoc(doc(db, 'users', user.uid), { notificationsEnabled: next })
    setProfile(p => ({ ...p, notificationsEnabled: next }))
  }

  async function saveAvatar(url) {
    // La foto anterior queda en el historial para poder verla después
    await savePhotoWithHistory(user.uid, url, profile?.photoURL || null)
    setProfile(p => ({ ...p, photoURL: url }))
  }

  async function saveCover(url) {
    await updateDoc(doc(db, 'users', user.uid), { coverURL: url })
    setProfile(p => ({ ...p, coverURL: url }))
  }

  const coverUrl  = profile?.coverURL  || null
  const avatarUrl = profile?.photoURL  || null
  const avatarInitials = (profile?.displayName || 'L').split(' ').map(w => w[0]).join('').slice(0, 2).toUpperCase()

  return (
    <div className="min-h-screen bg-slate-50 pb-6">

      {/* Cover + Avatar header */}
      <div className="bg-white shadow-sm">

        {/* Cover image */}
        <div className="relative h-32 bg-gradient-to-br from-amber-400 to-orange-300">
          {coverUrl && <img src={coverUrl} alt="" className="w-full h-full object-cover" />}
          <button onClick={() => setPickerTarget('cover')}
            className="absolute bottom-2 right-2 w-8 h-8 bg-black/40 rounded-full flex items-center justify-center text-white hover:bg-black/60 transition-all">
            <Camera size={14} />
          </button>
        </div>

        {/* Avatar row */}
        <div className="px-4 pb-4">
          <div className="flex items-end justify-between -mt-10 mb-3">
            {/* Avatar */}
            <div data-tour="prof-avatar" className="relative">
              <AvatarActions uid={user.uid} photoURL={avatarUrl} name={profile?.displayName} isMe>
                <StatusRing uid={user.uid}>
                  {avatarUrl ? (
                    <img src={avatarUrl} alt="" referrerPolicy="no-referrer" className="w-20 h-20 rounded-full object-cover border-4 border-white shadow-md" />
                  ) : (
                    <div className="w-20 h-20 rounded-full bg-amber-100 border-4 border-white shadow-md flex items-center justify-center text-amber-600 font-bold text-2xl">
                      {avatarInitials}
                    </div>
                  )}
                </StatusRing>
              </AvatarActions>
              <button onClick={() => setPickerTarget('avatar')}
                className="absolute bottom-0 right-0 w-7 h-7 bg-amber-500 rounded-full flex items-center justify-center text-white shadow-md border-2 border-white">
                <Camera size={11} />
              </button>
            </div>

            {/* Actions */}
            <div data-tour="prof-actions" className="flex items-center gap-2 mb-1">
              <button
                onClick={() => { setShowNotifs(v => !v); if (!showNotifs && unreadCount > 0) markAllRead() }}
                className="relative w-9 h-9 flex items-center justify-center rounded-full bg-slate-100 text-slate-500">
                {notifsEnabled ? <Bell size={16} /> : <BellOff size={16} />}
                {unreadCount > 0 && (
                  <span className="absolute -top-1 -right-1 min-w-[16px] h-4 bg-red-500 text-white text-[9px] font-bold rounded-full flex items-center justify-center px-0.5">
                    {unreadCount > 9 ? '9+' : unreadCount}
                  </span>
                )}
              </button>
              <button onClick={() => setShowSettings(true)}
                className="w-9 h-9 flex items-center justify-center rounded-full bg-slate-100 text-slate-500">
                <Settings size={16} />
              </button>
              <button onClick={logout}
                className="flex items-center gap-1.5 px-3 py-1.5 bg-slate-100 text-slate-500 rounded-full text-xs font-medium">
                <LogOut size={12} /> {t('prof_logout')}
              </button>
            </div>
          </div>

          {/* Name + info */}
          <h2 className="text-lg font-bold text-slate-800">{profile?.displayName || t('soc_reader_default')}<CountryFlag key={profile?.countryCode || ''} code={profile?.countryCode} /></h2>
          {memberSince && <p className="text-[10px] text-slate-300 mt-0.5">{t('prof_member_since')} {memberSince}</p>}

          {/* Followers / Following — clickeables */}
          <div data-tour="prof-follow" className="flex gap-4 mt-2 mb-3">
            <button onClick={() => setUserListMode('following')} className="text-xs text-slate-500 hover:text-amber-600 transition-colors">
              <span className="font-bold text-slate-800">{followingCount}</span> {t('prof_following').toLowerCase()}
            </button>
            <button onClick={() => setUserListMode('followers')} className="text-xs text-slate-500 hover:text-amber-600 transition-colors">
              <span className="font-bold text-slate-800">{followersCount}</span> {t('prof_followers').toLowerCase()}
            </button>
            {followingCount > 0 && followersCount > 0 && (
              <button onClick={() => setUserListMode('mutual')} className="text-xs text-slate-500 hover:text-amber-600 transition-colors">
                <span className="font-bold text-slate-800">
                  {(profile?.following||[]).filter(uid => (profile?.followers||[]).includes(uid)).length}
                </span> {t('prof_mutual')}
              </button>
            )}
          </div>

          <BioEditor bio={profile?.bio} uid={user?.uid} onSave={bio => setProfile(p => ({ ...p, bio }))} />
        </div>
      </div>

      {/* Notifications panel */}
      {showNotifs && (
        <div className="mx-4 mt-4 bg-white rounded-2xl shadow-sm border border-slate-100 overflow-hidden">
          <div className="flex items-center justify-between px-4 py-3 border-b border-slate-100">
            <p className="text-sm font-semibold text-slate-700">{t('prof_notifications')}</p>
            <div className="flex items-center gap-2">
              <button onClick={toggleNotifications}
                className={`flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-medium transition-all ${notifsEnabled ? 'bg-amber-100 text-amber-600' : 'bg-slate-100 text-slate-400'}`}>
                {notifsEnabled ? <><Bell size={10} /> {t('prof_active')}</> : <><BellOff size={10} /> {t('prof_disabled')}</>}
              </button>
              {unreadCount > 0 && (
                <button onClick={markAllRead} className="text-[10px] text-amber-500 font-medium">{t('prof_mark_read')}</button>
              )}
            </div>
          </div>
          <div className="flex flex-col gap-1 p-2">
            {notifications.length === 0 && (
              <p className="text-xs text-slate-400 text-center py-6">{t('prof_no_notifications')}</p>
            )}
            {notifications.map(n => <NotificationItem key={n.id} notif={n} uid={user?.uid} onRead={markRead} />)}
          </div>
        </div>
      )}

      {/* Botones de acción rápida */}
      <div data-tour="prof-quick" className="mx-4 mt-4 flex gap-3">
        <button
          onClick={() => {
            const url = window.location.href
            const msg = t('prof_invite_msg', { url })
            if (navigator.share) { navigator.share({ title: 'Sandbook', text: msg, url }).catch(() => {}) }
            else window.open(`https://wa.me/?text=${encodeURIComponent(msg)}`, '_blank')
          }}
          className="flex-1 flex items-center justify-center gap-2 py-3 rounded-2xl bg-green-500 text-white text-sm font-semibold shadow-sm active:scale-95 transition-all"
        >
          <Share2 size={16}/> {t('prof_invite')}
        </button>
        <button
          onClick={() => setShowPlanScreen(true)}
          className="flex-1 flex items-center justify-center gap-2 py-3 rounded-2xl bg-amber-500 text-white text-sm font-semibold shadow-sm active:scale-95 transition-all"
        >
          <CalendarDays size={16}/> {t('search_plans')}
        </button>
      </div>

      {/* Racha de lectura */}
      {(profile?.currentStreak > 0) && (
        <div className="mx-4 mt-4 bg-orange-50 border border-orange-100 rounded-2xl px-4 py-3 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <span className="text-2xl">🔥</span>
            <div>
              <p className="text-sm font-bold text-orange-600">
                {profile.currentStreak} {profile.currentStreak === 1 ? t('prof_streak_day') : t('prof_streak_days')}
              </p>
              <p className="text-[10px] text-orange-400">{t('prof_streak_keep_reading')}</p>
            </div>
          </div>
          {profile?.longestStreak > 1 && (
            <div className="text-right">
              <p className="text-[10px] text-slate-400">{t('prof_record')}</p>
              <p className="text-sm font-bold text-slate-600">{profile.longestStreak} {t('lib_days')}</p>
            </div>
          )}
        </div>
      )}

      {/* Stats */}
      <div className="mx-4 mt-4 bg-white rounded-2xl p-4 shadow-sm border border-slate-100">
        <div className="flex divide-x divide-slate-100">
          <div className="flex flex-col items-center gap-0.5 flex-1">
            <span className="text-2xl font-bold text-slate-800">{stats.total}</span>
            <span className="text-[10px] text-slate-400">{t('lib_all')}</span>
          </div>
          <div className="flex flex-col items-center gap-0.5 flex-1">
            <span className="text-2xl font-bold text-amber-500">{stats.reading}</span>
            <span className="text-[10px] text-slate-400">{t('lib_reading')}</span>
          </div>
          <div className="flex flex-col items-center gap-0.5 flex-1">
            <span className="text-2xl font-bold text-green-500">{stats.read}</span>
            <span className="text-[10px] text-slate-400">{t('lib_read')}</span>
          </div>
          <div className="flex flex-col items-center gap-0.5 flex-1">
            <span className="text-2xl font-bold text-pink-400">{stats.fav}</span>
            <span className="text-[10px] text-slate-400">{t('lib_fav')}</span>
          </div>
        </div>
      </div>

      {reading.length > 0 && (
        <div id="reading-plan-section" className="mx-4 mt-4">
          <p className="text-xs font-semibold text-slate-400 uppercase tracking-wide mb-2 px-1">{t('prof_reading_now')}</p>
          <div className="flex flex-col gap-2">{reading.map(b => <BookRow key={b.id} book={b} onOpen={setOpenBook} />)}</div>
        </div>
      )}

      {recents.length > 0 && (
        <div className="mx-4 mt-4">
          <p className="text-xs font-semibold text-slate-400 uppercase tracking-wide mb-2 px-1">{t('prof_last_read')}</p>
          <div className="flex flex-col gap-2">{recents.map(b => <BookRow key={b.id} book={b} onOpen={setOpenBook} />)}</div>
        </div>
      )}

      {/* El libro tocado, con la misma ventana que en la biblioteca */}
      {openBook && (
        <>
          <div className="fixed inset-0 bg-black/40 z-40" onClick={() => setOpenBook(null)} />
          <BookDetailSheet
            book={books.find(b => b.bookId === openBook.bookId) || openBook}
            onClose={() => setOpenBook(null)}
            onStatusChange={(bookId, status) => updateStatus(user.uid, bookId, status)}
            onToggleFavorite={(bookId, current) => toggleFavorite(user.uid, bookId, current)}
            onSaveRating={(bookId, rating) => saveReview(user.uid, bookId, rating, '')}
            onRemove={bookId => removeBook(user.uid, bookId)}
            onSavePrivateNotes={savePrivateNotes}
            onSetCoReader={(bookId, coReader) => setCoReader(user.uid, bookId, coReader)}
            onRemoveCoReader={(bookId, coReaderUid) => removeCoReader(user.uid, bookId, coReaderUid)}
            onUpdateLoanedTo={(bookId, name) => updateLoanedTo(user.uid, bookId, name)}
          />
        </>
      )}

      {/* Favorite authors */}
      {favAuthors.length > 0 && (
        <div className="mx-4 mt-4">
          <p className="text-xs font-semibold text-slate-400 uppercase tracking-wide mb-2 px-1">{t('prof_favorite_authors')}</p>
          <div className="flex gap-3 overflow-x-auto scrollbar-none pb-1">
            {favAuthors.map(a => (
              <div key={a.id} className="flex-shrink-0">
                <FavAuthorAvatar
                  author={a}
                  uid={user?.uid}
                  savedIds={savedBookIds}
                  onAddBook={b => addBook(user.uid, b.bookId, {
                    title: b.title, authors: b.authors?.length ? b.authors : [a.name],
                    thumbnail: b.thumbnail || null, description: b.description || '',
                    pageCount: b.pageCount || 0, publishedDate: b.publishedDate || '',
                    categories: b.categories || [],
                    status: 'library', isFavorite: false, inLibrary: true,
                  })}
                  onPhotoSaved={(id, url) => updateAuthorPhoto(id, url)}
                />
              </div>
            ))}
          </div>
        </div>
      )}

      {books.length === 0 && !showNotifs && (
        <div className="flex flex-col items-center justify-center py-16 text-slate-400 px-4 text-center">
          <BookOpen size={36} className="mb-3 text-slate-200" />
          <p className="font-semibold text-slate-500">{t('lib_empty_title')}</p>
          <p className="text-xs mt-1">{t('prof_empty_library_desc')}</p>
        </div>
      )}

      {/* Plan Screen */}
      {showPlanScreen && (
        <PlanScreen
          books={books}
          uid={user?.uid}
          updateStatus={updateStatus}
          onClose={() => setShowPlanScreen(false)}
        />
      )}

      {/* User list modal */}
      {userListMode && (() => {
        const following = profile?.following || []
        const followers = profile?.followers || []
        const mutual    = following.filter(uid => followers.includes(uid))
        const uids = userListMode === 'following' ? following
          : userListMode === 'followers' ? followers
          : mutual
        const title = userListMode === 'following' ? t('soc_following')
          : userListMode === 'followers' ? t('prof_followers')
          : t('prof_mutual_followers')
        return (
          <>
            <UserListScreen
              title={title}
              uids={uids}
              myFollowing={following}
              myUid={user?.uid}
              myProfile={profile}
              setMyProfile={setProfile}
              onClose={() => setUserListMode(null)}
            />
          </>
        )
      })()}

      {/* Settings sheet */}
      {showSettings && (
        <>
          <div className="fixed inset-0 bg-black/40 z-[55]" onClick={() => setShowSettings(false)} />
          <SettingsSheet
            profile={profile}
            uid={user?.uid}
            onUpdate={updates => setProfile(p => ({ ...p, ...updates }))}
            onClose={() => setShowSettings(false)}
          />
        </>
      )}

      {/* Image pickers */}
      {pickerTarget && (
        <>
          <div className="fixed inset-0 bg-black/40 z-[65]" onClick={() => setPickerTarget(null)} />
          <ImagePickerSheet
            title={pickerTarget === 'avatar' ? t('prof_avatar_picker') : t('prof_cover_picker')}
            storagePath={`users/${user.uid}/${pickerTarget}`}
            onSave={pickerTarget === 'avatar' ? saveAvatar : saveCover}
            onClose={() => setPickerTarget(null)}
          />
        </>
      )}
    </div>
  )
}
