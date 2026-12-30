import { createContext, useContext, useEffect, useState } from 'react'
import {
  onAuthStateChanged,
  signInWithPopup,
  signInAnonymously,
  signOut,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  updateProfile,
  signInWithCredential,
  GoogleAuthProvider,
} from 'firebase/auth'
import { doc, getDoc, setDoc, updateDoc, serverTimestamp, onSnapshot, increment } from 'firebase/firestore'
import { auth, db, googleProvider } from '../firebase'
import { Capacitor } from '@capacitor/core'
import { GoogleAuth } from '@codetrix-studio/capacitor-google-auth'
import { detectUserLocation } from '../utils/translationService'
import { translations } from '../utils/translations'
import { applyDocumentLanguage, SUPPORTED } from '../utils/languages'
import { setAnalyticsUser } from '../utils/analytics'
import { sendAutoWelcome } from '../utils/welcome'

const AuthContext = createContext(null)

// Idioma elegido a mano en este teléfono (también antes de iniciar sesión):
// tiene prioridad sobre la detección por ubicación.
const LANG_KEY = 'sandbook_language'
function savedLanguage() {
  try {
    const v = localStorage.getItem(LANG_KEY)
    return v && SUPPORTED.includes(v) ? v : null
  } catch { return null }
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [profile, setProfile] = useState(null)
  const [loading, setLoading] = useState(true)
  const [appConfig, setAppConfig] = useState(null)
  const [language, setLanguageState] = useState('es')

  // Initialize GoogleAuth on native platforms
  useEffect(() => {
    if (Capacitor.isNativePlatform()) {
      try {
        GoogleAuth.initialize({
          clientId: '85202851148-ptag30ivne7p8sedc9ktd7fb7t7l7smf.apps.googleusercontent.com',
          scopes: ['profile', 'email'],
          grantOfflineAccess: true,
        })
      } catch (err) {
        console.error('Error initializing GoogleAuth:', err)
      }
    }
  }, [])

  // Real-time app config listener
  useEffect(() => {
    const unsubConfig = onSnapshot(
      doc(db, 'appConfig', 'settings'),
      (snap) => {
        if (snap.exists()) {
          setAppConfig(snap.data())
        } else {
          setAppConfig(null)
        }
      },
      (err) => console.error('Error fetching app settings:', err)
    )
    return () => unsubConfig()
  }, [])

  // Dynamically update favicon, app icons and manifest in HTML DOM
  useEffect(() => {
    if (appConfig?.logoUrl) {
      // Update link[rel="icon"]
      const icons = document.querySelectorAll("link[rel='icon']")
      icons.forEach(el => el.setAttribute('href', appConfig.logoUrl))

      // Update link[rel="apple-touch-icon"]
      const appleIcons = document.querySelectorAll("link[rel='apple-touch-icon']")
      appleIcons.forEach(el => el.setAttribute('href', appConfig.logoUrl))
    }
  }, [appConfig?.logoUrl])

  useEffect(() => {
    let heartbeat = null
    let currentUid = null

    async function setOnline(uid, online) {
      try {
        await updateDoc(doc(db, 'users', uid), {
          isOnline: online,
          lastSeen: serverTimestamp(),
        })
      } catch {}
    }

    const HEARTBEAT_MINUTES = 2

    // Cada tick suma HEARTBEAT_MINUTES al tiempo activo total del usuario,
    // pero sólo si la app está en primer plano (no cuenta tiempo en background).
    async function pingActiveTime(uid) {
      try {
        await updateDoc(doc(db, 'users', uid), {
          isOnline: true,
          lastSeen: serverTimestamp(),
          totalActiveMinutes: increment(HEARTBEAT_MINUTES),
        })
      } catch {}
    }

    function startHeartbeat(uid) {
      heartbeat = setInterval(() => {
        if (!document.hidden) pingActiveTime(uid)
      }, HEARTBEAT_MINUTES * 60 * 1000)
    }

    const handleUnload = () => {
      if (currentUid) setOnline(currentUid, false)
    }
    const handleVisibility = () => {
      if (!currentUid) return
      if (document.hidden) setOnline(currentUid, false)
      else setOnline(currentUid, true)
    }
    window.addEventListener('beforeunload', handleUnload)
    document.addEventListener('visibilitychange', handleVisibility)

    const unsub = onAuthStateChanged(auth, async (firebaseUser) => {
      if (heartbeat) { clearInterval(heartbeat); heartbeat = null }

      if (firebaseUser) {
        currentUid = firebaseUser.uid
        setUser(firebaseUser)
        const ref = doc(db, 'users', firebaseUser.uid)
        const snap = await getDoc(ref)
        if (snap.exists()) {
          const profileData = snap.data()
          setProfile(profileData)
          if (profileData.language) {
            setLanguageState(profileData.language)
          }
          setOnline(firebaseUser.uid, true)
          // Cuentas anteriores sin país: se completa al entrar (para la bandera del perfil)
          if (!profileData.countryCode && !firebaseUser.isAnonymous) {
            detectUserLocation().then(({ countryCode }) => {
              if (!countryCode) return
              setProfile(p => (p ? { ...p, countryCode } : p))
              return updateDoc(ref, { countryCode })
            }).catch(() => {})
          }
        } else {
          const { countryCode, language: autoLang } = await detectUserLocation()
          const detectedLang = savedLanguage() || autoLang
          const newProfile = {
            uid: firebaseUser.uid,
            displayName: firebaseUser.displayName || 'Lector',
            photoURL: firebaseUser.photoURL || null,
            email: firebaseUser.email || null,
            bio: '',
            booksRead: 0,
            totalPages: 0,
            followers: [],
            following: [],
            isOnline: true,
            lastSeen: serverTimestamp(),
            createdAt: serverTimestamp(),
            countryCode,
            language: detectedLang,
          }
          // merge y sin followers/following: el registro con email crea el perfil en paralelo,
          // y la bienvenida automática puede haber agregado un seguidor; no hay que pisarlo.
          const { followers: _f, following: _g, ...toWrite } = newProfile
          await setDoc(ref, toWrite, { merge: true })
          setProfile(newProfile)
          setLanguageState(detectedLang)
          // Los invitados no reciben bienvenida; el registro con email la manda él mismo
          // (ya con el nombre real que eligió el usuario)
          const isPassword = firebaseUser.providerData?.some(p => p.providerId === 'password')
          if (!firebaseUser.isAnonymous && !isPassword) {
            sendAutoWelcome(firebaseUser.uid, newProfile.displayName, newProfile.photoURL)
          }
        }
        startHeartbeat(firebaseUser.uid)
        setAnalyticsUser(firebaseUser, snap.exists() ? snap.data().displayName : firebaseUser.displayName)
      } else {
        setAnalyticsUser(null)
        if (currentUid) setOnline(currentUid, false)
        currentUid = null
        setUser(null)
        setProfile(null)
      }
      setLoading(false)
    })

    return () => {
      unsub()
      if (heartbeat) clearInterval(heartbeat)
      window.removeEventListener('beforeunload', handleUnload)
      document.removeEventListener('visibilitychange', handleVisibility)
    }
  }, [])

  async function loginWithGoogle() {
    if (Capacitor.isNativePlatform()) {
      // Usamos GoogleAuth (SDK clásico) en lugar de One Tap para evitar el error 16
      const googleUser = await GoogleAuth.signIn()
      const idToken = googleUser?.authentication?.idToken
      if (!idToken) {
        throw new Error('login_err_no_token')   // clave de traducción
      }
      const credential = GoogleAuthProvider.credential(idToken)
      await signInWithCredential(auth, credential)
    } else {
      await signInWithPopup(auth, googleProvider)
    }
  }

  async function loginAnonymously() {
    await signInAnonymously(auth)
  }

  async function registerWithEmail(name, email, password) {
    const cred = await createUserWithEmailAndPassword(auth, email, password)
    await updateProfile(cred.user, { displayName: name })
    // Forzar que onAuthStateChanged recrea el perfil con el displayName correcto
    const ref = doc(db, 'users', cred.user.uid)
    const { countryCode, language: autoLang } = await detectUserLocation()
    const detectedLang = savedLanguage() || autoLang
    const newProfile = {
      uid:         cred.user.uid,
      displayName: name,
      photoURL:    null,
      email,
      bio:         '',
      booksRead:   0,
      totalPages:  0,
      followers:   [],
      following:   [],
      createdAt:   serverTimestamp(),
      countryCode,
      language:    detectedLang,
    }
    const { followers: _f, following: _g, ...toWrite } = newProfile
    await setDoc(ref, toWrite, { merge: true })
    setProfile(newProfile)
    setLanguageState(detectedLang)
    sendAutoWelcome(cred.user.uid, name, null)
  }

  async function loginWithEmail(email, password) {
    await signInWithEmailAndPassword(auth, email, password)
  }

  async function logout() {
    if (user) {
      try {
        await updateDoc(doc(db, 'users', user.uid), { isOnline: false, lastSeen: serverTimestamp() })
      } catch {}
    }
    await signOut(auth)
  }

  // <html lang> y dirección de escritura (el árabe va de derecha a izquierda)
  useEffect(() => { applyDocumentLanguage(language) }, [language])

  // Detect language on startup for guest/unlogged users
  useEffect(() => {
    async function initLanguage() {
      const saved = savedLanguage()
      if (saved) { setLanguageState(saved); return }
      const { language: detectedLang } = await detectUserLocation()
      setLanguageState(detectedLang)
    }
    if (!user) {
      initLanguage()
    }
  }, [user])

  async function changeLanguage(newLang) {
    setLanguageState(newLang)
    try { localStorage.setItem(LANG_KEY, newLang) } catch {}
    if (user) {
      try {
        await updateDoc(doc(db, 'users', user.uid), { language: newLang })
        setProfile(prev => prev ? { ...prev, language: newLang } : prev)
      } catch (err) {
        console.error('Error saving language preference to Firestore:', err)
      }
    }
  }

  // t('clave') o t('clave', { min: 5 }) → reemplaza {min} en el texto
  function t(key, vars) {
    const currentLang = language || 'es'
    let text = translations[currentLang]?.[key] ?? translations['es']?.[key] ?? key
    if (vars) for (const [k, v] of Object.entries(vars)) text = text.split(`{${k}}`).join(String(v))
    return text
  }

  return (
    <AuthContext.Provider value={{ user, profile, setProfile, loading, loginWithGoogle, loginAnonymously, registerWithEmail, loginWithEmail, logout, appConfig, language, changeLanguage, t }}>
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  return useContext(AuthContext)
}
