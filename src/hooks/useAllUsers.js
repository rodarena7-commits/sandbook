import { useState, useEffect } from 'react'
import { watchUsers } from '../utils/userDirectory'

const ONLINE_THRESHOLD_MS = 3 * 60 * 1000 // 3 minutos

function isUserOnline(userData) {
  if (userData.isOnline === false) return false
  if (!userData.lastSeen) return false
  const ms = userData.lastSeen?.toMillis
    ? userData.lastSeen.toMillis()
    : (userData.lastSeen?.seconds || 0) * 1000
  return Date.now() - ms < ONLINE_THRESHOLD_MS
}

export function useAllUsers(myUid) {
  const [users, setUsers]     = useState([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    if (!myUid) return
    return watchUsers(myUid, (all, ready) => {
      setUsers(
        all
          .map(u => ({ ...u, online: isUserOnline(u) }))
          .filter(u => u.uid !== myUid)
      )
      if (ready) setLoading(false)
    })
  }, [myUid])

  return { users, loading }
}
