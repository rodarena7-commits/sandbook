import { useEffect, useRef, useState } from 'react'
import { X, ChevronLeft, ChevronRight, Loader2, Trash2 } from 'lucide-react'
import { loadPhotoHistory, deletePhotoFromHistory } from '../../hooks/usePhotoHistory'
import ZoomableImage from './ZoomableImage'
import { dateLocale } from '../../utils/locale'
import { useAuth } from '../../contexts/AuthContext'

function dateLabel(ts, locale) {
  const ms = ts?.toMillis?.() || (ts?.seconds || 0) * 1000
  if (!ms) return ''
  return new Date(ms).toLocaleDateString(locale, { day: 'numeric', month: 'long', year: 'numeric' })
}

// Las fotos de Google vienen en miniatura (=s96-c): se pide la grande
const bigPhoto = url => url.includes('googleusercontent.com') ? url.replace(/=s\d+(-c)?$/, '=s1024-c') : url

// Foto de perfil en pantalla completa, con las anteriores (flechas o deslizando).
// canDelete: el dueño del perfil puede borrar fotos viejas de su historial.
export default function PhotoViewer({ uid, currentUrl, name, canDelete = false, onClose }) {
  const { t, language } = useAuth()
  const [history, setHistory] = useState(null)
  const [index, setIndex]     = useState(0)
  const touchX = useRef(null)
  const [zoomed, setZoomed] = useState(false)

  useEffect(() => {
    let cancelled = false
    loadPhotoHistory(uid)
      .then(list => { if (!cancelled) setHistory(list) })
      .catch(() => { if (!cancelled) setHistory([]) })
    return () => { cancelled = true }
  }, [uid])

  const photos = [
    ...(currentUrl ? [{ id: 'current', url: currentUrl, current: true }] : []),
    ...(history || []).filter(h => h.url && h.url !== currentUrl),
  ]
  const photo = photos[Math.min(index, photos.length - 1)]

  function go(delta) {
    setIndex(i => Math.max(0, Math.min(photos.length - 1, i + delta)))
  }

  useEffect(() => {
    function onKey(e) {
      if (e.key === 'Escape') onClose()
      if (e.key === 'ArrowRight') go(1)
      if (e.key === 'ArrowLeft') go(-1)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [photos.length])

  async function handleDelete() {
    if (!photo || photo.current) return
    if (!window.confirm(t('ph_delete_q'))) return
    await deletePhotoFromHistory(uid, photo.id)
    setHistory(h => h.filter(x => x.id !== photo.id))
    setIndex(i => Math.max(0, i - 1))
  }

  return (
    <div
      className="fixed inset-0 z-[300] bg-black"
      // Deslizar cambia de foto sólo si no está ampliada y es con un solo dedo
      onTouchStart={e => { touchX.current = !zoomed && e.touches.length === 1 ? e.touches[0].clientX : null }}
      onTouchMove={e => { if (e.touches.length > 1) touchX.current = null }}
      onTouchEnd={e => {
        if (touchX.current === null || zoomed) return
        const dx = e.changedTouches[0].clientX - touchX.current
        if (Math.abs(dx) > 50) go(dx < 0 ? 1 : -1)
        touchX.current = null
      }}
    >
      <div className="absolute top-0 inset-x-0 z-10 flex items-center gap-3 px-4 pt-10 pb-6 text-white bg-gradient-to-b from-black/70 to-transparent">
        <div className="flex-1 min-w-0">
          <p className="text-sm font-semibold truncate">{name || t('st_profile_photo')}</p>
          <p className="text-[11px] text-white/60">
            {photo?.current ? t('ph_current') : photo ? t('ph_used_until', { date: dateLabel(photo.replacedAt, dateLocale(language)) }) : ''}
            {photos.length > 1 && ` ${t('ph_count', { i: index + 1, n: photos.length })}`}
          </p>
        </div>
        {canDelete && photo && !photo.current && (
          <button onClick={handleDelete} aria-label={t('ph_delete')}
            className="w-9 h-9 rounded-full bg-white/10 flex items-center justify-center">
            <Trash2 size={16} />
          </button>
        )}
        <button onClick={onClose} aria-label={t('common_close')}
          className="w-9 h-9 rounded-full bg-white/10 flex items-center justify-center">
          <X size={18} />
        </button>
      </div>

      <div className="absolute inset-0 flex items-center justify-center">
        {photo ? (
          <ZoomableImage src={bigPhoto(photo.url)} onZoomChange={setZoomed} />
        ) : (
          <p className="text-white/50 text-sm">{t('ph_none')}</p>
        )}

        {index > 0 && !zoomed && (
          <button onClick={() => go(-1)} aria-label={t('ph_prev')}
            className="absolute left-2 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-white/15 text-white flex items-center justify-center">
            <ChevronLeft size={22} />
          </button>
        )}
        {index < photos.length - 1 && !zoomed && (
          <button onClick={() => go(1)} aria-label={t('ph_next')}
            className="absolute right-2 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-white/15 text-white flex items-center justify-center">
            <ChevronRight size={22} />
          </button>
        )}
      </div>

      {/* Miniaturas */}
      <div className="absolute bottom-0 inset-x-0 z-10 pb-8 pt-3 px-4 pointer-events-none [&_button]:pointer-events-auto">
        {history === null ? (
          <div className="flex justify-center"><Loader2 size={18} className="animate-spin text-white/50" /></div>
        ) : photos.length > 1 ? (
          <div className="flex gap-2 overflow-x-auto scrollbar-none justify-center">
            {photos.map((p, i) => (
              <button key={p.id} onClick={() => setIndex(i)}
                className={`w-12 h-12 rounded-full overflow-hidden flex-shrink-0 border-2 transition-all ${i === index ? 'border-amber-400' : 'border-transparent opacity-60'}`}>
                <img src={p.url} alt="" referrerPolicy="no-referrer" className="w-full h-full object-cover" />
              </button>
            ))}
          </div>
        ) : null}
      </div>
    </div>
  )
}
