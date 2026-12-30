import { useState } from 'react'
import { useAuth } from '../../contexts/AuthContext'

// Bandera del país del usuario (countryCode, ej. "AR"). Va como imagen porque
// Windows no dibuja los emojis de banderas.
export default function CountryFlag({ code }) {
  const { language } = useAuth()
  const [failed, setFailed] = useState(false)
  if (!code || !/^[A-Za-z]{2}$/.test(code) || failed) return null

  let name = code.toUpperCase()
  try { name = new Intl.DisplayNames([language || 'es'], { type: 'region' }).of(name) } catch {}

  return (
    <img
      src={`https://flagcdn.com/${code.toLowerCase()}.svg`}
      alt={name}
      title={name}
      onError={() => setFailed(true)}
      className="inline-block w-6 h-4 ml-2 rounded-sm object-cover align-middle shadow-sm"
    />
  )
}
