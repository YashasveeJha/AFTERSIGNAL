import React from 'react'
import { Wifi, WifiOff } from 'lucide-react'
import { useApp } from '../../context/AppContext'

export function OfflineIndicator() {
  const { isOnline } = useApp()

  return (
    <div
      className={`flex items-center gap-1.5 text-xs font-medium px-2.5 py-1 rounded-full border transition-colors ${
        isOnline
          ? 'bg-green-900/30 text-green-400 border-green-700/50'
          : 'bg-red-900/30 text-red-400 border-red-700/50'
      }`}
    >
      {isOnline ? (
        <>
          <Wifi size={12} />
          <span>Online</span>
        </>
      ) : (
        <>
          <WifiOff size={12} />
          <span>Offline</span>
        </>
      )}
    </div>
  )
}
