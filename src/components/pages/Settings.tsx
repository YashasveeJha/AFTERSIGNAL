import React, { useState, useEffect } from 'react'
import {
  Settings as SettingsIcon, Download, Trash2, Database,
  Save, AlertTriangle, CheckCircle, Info
} from 'lucide-react'
import { useApp } from '../../context/AppContext'
import { OfflineIndicator } from '../shared/OfflineIndicator'

export function Settings() {
  const { settings, updateSettings, exportData, clearData, storageStats, refreshStorageStats, isOnline } = useApp()

  const [deviceName, setDeviceName] = useState('')
  const [demoMode, setDemoMode] = useState(false)
  const [defaultExpiry, setDefaultExpiry] = useState(72)
  const [defaultMaxHops, setDefaultMaxHops] = useState(6)
  const [isSaving, setIsSaving] = useState(false)
  const [showClearConfirm, setShowClearConfirm] = useState(false)
  const [exporting, setExporting] = useState(false)

  useEffect(() => {
    if (settings) {
      setDeviceName(settings.deviceName)
      setDemoMode(settings.demoMode)
      setDefaultExpiry(settings.defaultExpiry)
      setDefaultMaxHops(settings.defaultMaxHops)
    }
  }, [settings])

  useEffect(() => {
    refreshStorageStats()
  }, [refreshStorageStats])

  const handleSave = async () => {
    if (!settings) return
    setIsSaving(true)
    try {
      await updateSettings({
        ...settings,
        deviceName,
        demoMode,
        defaultExpiry,
        defaultMaxHops,
      })
      await new Promise(r => setTimeout(r, 500))
    } finally {
      setIsSaving(false)
    }
  }

  const handleExport = async () => {
    setExporting(true)
    try {
      const json = await exportData()
      const blob = new Blob([json], { type: 'application/json' })
      const a = document.createElement('a')
      a.href = URL.createObjectURL(blob)
      a.download = `aftersignal-export-${new Date().toISOString().slice(0, 10)}.json`
      a.click()
      URL.revokeObjectURL(a.href)
    } finally {
      setExporting(false)
    }
  }

  const handleClear = async () => {
    if (!showClearConfirm) {
      setShowClearConfirm(true)
      setTimeout(() => setShowClearConfirm(false), 5000)
      return
    }
    await clearData()
    setShowClearConfirm(false)
    alert('All incident data has been cleared.')
  }

  return (
    <div className="p-6 max-w-2xl mx-auto space-y-6 animate-fade-in">
      <div>
        <h1 className="text-2xl font-bold text-gray-100 flex items-center gap-3">
          <SettingsIcon className="text-amber-400" size={28} />
          Settings
        </h1>
        <p className="text-gray-400 mt-1">Configure device identity, defaults and storage.</p>
      </div>

      {/* Device settings */}
      <div className="card space-y-4">
        <h2 className="section-heading">
          <SettingsIcon size={16} className="text-amber-400" />
          Device Settings
        </h2>

        <div>
          <label className="label">Device Name</label>
          <input
            type="text"
            className="input-field"
            value={deviceName}
            onChange={e => setDeviceName(e.target.value)}
            placeholder="e.g. Relay Station Alpha"
          />
          <p className="text-xs text-gray-500 mt-1">
            Human-readable identifier for this device. Included in relay history.
          </p>
        </div>

        <div>
          <label className="label">Device ID</label>
          <input
            type="text"
            className="input-field font-mono text-sm"
            value={settings?.deviceId ?? '—'}
            disabled
          />
          <p className="text-xs text-gray-500 mt-1">
            Unique identifier. Generated on first launch and stored locally.
          </p>
        </div>

        <div>
          <label className="label">Demo Mode</label>
          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={demoMode}
              onChange={e => setDemoMode(e.target.checked)}
              className="w-4 h-4 accent-amber-500"
            />
            <span className="text-sm text-gray-300">Enable demo mode (adds visual indicators)</span>
          </label>
          <p className="text-xs text-gray-500 mt-1">
            Displays a banner indicating demonstration scenarios.
          </p>
        </div>

        <div>
          <label className="label">Default Message Expiry (hours)</label>
          <select
            className="select-field"
            value={defaultExpiry}
            onChange={e => setDefaultExpiry(Number(e.target.value))}
          >
            {[12, 24, 48, 72, 96, 168].map(h => (
              <option key={h} value={h}>
                {h}h ({h >= 24 ? `${h / 24}d` : `${h}h`})
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="label">Default Maximum Hops</label>
          <select
            className="select-field"
            value={defaultMaxHops}
            onChange={e => setDefaultMaxHops(Number(e.target.value))}
          >
            {[1, 2, 3, 4, 5, 6].map(n => (
              <option key={n} value={n}>{n}</option>
            ))}
          </select>
        </div>

        <button onClick={handleSave} disabled={isSaving} className="btn-primary w-full justify-center">
          {isSaving ? (
            <><div className="w-4 h-4 border-2 border-black border-t-transparent rounded-full spinner" /> Saving...</>
          ) : (
            <><Save size={16} /> Save Settings</>
          )}
        </button>
      </div>

      {/* Storage stats */}
      <div className="card space-y-4">
        <h2 className="section-heading">
          <Database size={16} className="text-amber-400" />
          Storage
        </h2>

        <div className="grid grid-cols-3 gap-3">
          {storageStats && (
            <>
              <div className="card-sm text-center">
                <div className="text-xl font-mono text-gray-200">{storageStats.incidents}</div>
                <div className="text-xs text-gray-500 mt-1">Incidents</div>
              </div>
              <div className="card-sm text-center">
                <div className="text-xl font-mono text-gray-200">{storageStats.acks}</div>
                <div className="text-xs text-gray-500 mt-1">ACKs</div>
              </div>
              <div className="card-sm text-center">
                <div className="text-xl font-mono text-gray-200">{storageStats.packets}</div>
                <div className="text-xs text-gray-500 mt-1">Packets</div>
              </div>
            </>
          )}
        </div>

        {storageStats?.estimatedBytes !== undefined && (
          <p className="text-xs text-gray-500">
            Estimated storage usage: {(storageStats.estimatedBytes / 1024).toFixed(1)} KB
          </p>
        )}

        <div className="flex gap-3">
          <button onClick={handleExport} disabled={exporting} className="btn-secondary flex-1 justify-center">
            {exporting ? (
              <><div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full spinner" /> Exporting...</>
            ) : (
              <><Download size={16} /> Export Data</>
            )}
          </button>
          <button
            onClick={handleClear}
            className={`btn-danger flex-1 justify-center ${showClearConfirm ? 'animate-pulse' : ''}`}
          >
            <Trash2 size={16} />
            {showClearConfirm ? 'Click again to confirm' : 'Clear All Data'}
          </button>
        </div>

        {showClearConfirm && (
          <div className="bg-red-900/20 border border-red-700/40 rounded-lg p-3 text-sm text-red-300 flex items-start gap-2">
            <AlertTriangle size={16} className="shrink-0 mt-0.5" />
            <span>This will delete all incidents, acknowledgements and processed packets. Device settings will remain. This action cannot be undone.</span>
          </div>
        )}
      </div>

      {/* Offline status */}
      <div className="card">
        <h2 className="section-heading mb-3">
          <Info size={16} className="text-amber-400" />
          Connection Status
        </h2>
        <div className="flex items-start gap-3">
          <OfflineIndicator />
          <div className="text-sm text-gray-400">
            {isOnline ? (
              <p>Device is online. AFTERSIGNAL works fully offline — internet is not required for core functionality.</p>
            ) : (
              <p>Device is offline. All QR relay, scanning and storage features remain fully functional without internet.</p>
            )}
          </div>
        </div>
      </div>

      {/* PWA install hint */}
      <div className="card border-base-700">
        <h2 className="section-heading mb-2">
          <Info size={16} className="text-amber-400" />
          Progressive Web App
        </h2>
        <p className="text-sm text-gray-400 leading-relaxed">
          AFTERSIGNAL is a PWA. You can install it to your home screen on mobile devices for instant offline access.
          After the first load, the app caches itself locally and works without network connectivity.
        </p>
      </div>
    </div>
  )
}
