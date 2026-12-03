import React, { useState } from 'react'
import {
  Radio, Zap, Shield, CheckCircle, Code2, Settings, Menu, X, Play,
  Activity
} from 'lucide-react'
import { useApp, Page } from '../context/AppContext'
import { OfflineIndicator } from './shared/OfflineIndicator'

interface NavItem {
  page: Page | 'demo'
  icon: React.ReactNode
  label: string
  badge?: string
}

const NAV_ITEMS: NavItem[] = [
  { page: 'dashboard', icon: <Activity size={18} />, label: 'Overview' },
  { page: 'compose', icon: <Zap size={18} />, label: 'Create SOS' },
  { page: 'relay', icon: <Radio size={18} />, label: 'Relay Station' },
  { page: 'command', icon: <Shield size={18} />, label: 'Command Centre' },
  { page: 'acks', icon: <CheckCircle size={18} />, label: 'Acknowledgements' },
  { page: 'inspector', icon: <Code2 size={18} />, label: 'Protocol Inspector' },
  { page: 'settings', icon: <Settings size={18} />, label: 'Settings' },
]

export function Layout({ children }: { children: React.ReactNode }) {
  const { currentPage, setCurrentPage, incidents, settings } = useApp()
  const [mobileOpen, setMobileOpen] = useState(false)

  const criticalCount = incidents.filter(
    i => i.priority === 'critical' && i.status !== 'acknowledged' && i.status !== 'expired'
  ).length

  const handleNav = (page: string) => {
    setCurrentPage(page as Page)
    setMobileOpen(false)
  }

  return (
    <div className="flex h-screen bg-base-950 overflow-hidden">
      {/* Desktop sidebar */}
      <aside className="hidden md:flex flex-col w-64 bg-base-900 border-r border-base-700 shrink-0">
        {/* Logo */}
        <div className="p-5 border-b border-base-700">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-amber-500/20 border border-amber-500/40 flex items-center justify-center">
              <Radio size={18} className="text-amber-400" />
            </div>
            <div>
              <h1 className="text-base font-bold text-amber-400 tracking-wide">AFTERSIGNAL</h1>
              <p className="text-xs text-gray-500">Emergency QR Relay</p>
            </div>
          </div>
        </div>

        {/* Nav items */}
        <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
          {NAV_ITEMS.map(({ page, icon, label }) => {
            const isActive = currentPage === page
            return (
              <button
                key={page}
                onClick={() => handleNav(page)}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-all ${
                  isActive
                    ? 'bg-amber-500/20 text-amber-400 border border-amber-500/30'
                    : 'text-gray-400 hover:bg-base-800 hover:text-gray-200'
                }`}
              >
                {icon}
                <span>{label}</span>
                {page === 'command' && criticalCount > 0 && (
                  <span className="ml-auto bg-red-500 text-white text-xs px-1.5 py-0.5 rounded-full">
                    {criticalCount}
                  </span>
                )}
              </button>
            )
          })}

          {/* Demo mode button */}
          <div className="pt-2 mt-2 border-t border-base-700">
            <button
              onClick={() => handleNav('demo')}
              className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-all ${
                currentPage === ('demo' as Page)
                  ? 'bg-purple-500/20 text-purple-400 border border-purple-500/30'
                  : 'text-gray-500 hover:bg-base-800 hover:text-purple-400'
              }`}
            >
              <Play size={18} />
              <span>Demo Mode</span>
              <span className="ml-auto text-xs bg-purple-900/60 border border-purple-700/50 text-purple-300 px-1.5 py-0.5 rounded">
                DEMO
              </span>
            </button>
          </div>
        </nav>

        {/* Footer */}
        <div className="p-4 border-t border-base-700 space-y-3">
          <OfflineIndicator />
          <div>
            <p className="text-xs text-gray-600 font-mono">{settings?.deviceName}</p>
            <p className="text-xs text-gray-700 font-mono">{settings?.deviceId?.slice(0, 12)}…</p>
          </div>
        </div>
      </aside>

      {/* Mobile header */}
      <div className="md:hidden fixed top-0 left-0 right-0 z-30 bg-base-900 border-b border-base-700 flex items-center justify-between px-4 py-3">
        <div className="flex items-center gap-2">
          <Radio size={18} className="text-amber-400" />
          <span className="font-bold text-amber-400 text-sm">AFTERSIGNAL</span>
        </div>
        <div className="flex items-center gap-2">
          <OfflineIndicator />
          <button
            onClick={() => setMobileOpen(v => !v)}
            className="p-2 rounded-lg text-gray-400 hover:bg-base-800"
          >
            {mobileOpen ? <X size={20} /> : <Menu size={20} />}
          </button>
        </div>
      </div>

      {/* Mobile nav overlay */}
      {mobileOpen && (
        <div className="md:hidden fixed inset-0 z-20 bg-black/60" onClick={() => setMobileOpen(false)}>
          <div
            className="absolute top-0 left-0 bottom-0 w-72 bg-base-900 border-r border-base-700 p-4 pt-16"
            onClick={e => e.stopPropagation()}
          >
            <nav className="space-y-1">
              {NAV_ITEMS.map(({ page, icon, label }) => {
                const isActive = currentPage === page
                return (
                  <button
                    key={page}
                    onClick={() => handleNav(page)}
                    className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-all ${
                      isActive
                        ? 'bg-amber-500/20 text-amber-400'
                        : 'text-gray-400 hover:bg-base-800 hover:text-gray-200'
                    }`}
                  >
                    {icon}
                    <span>{label}</span>
                  </button>
                )
              })}
              <div className="border-t border-base-700 pt-2 mt-2">
                <button
                  onClick={() => handleNav('demo')}
                  className="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium text-gray-500 hover:bg-base-800 hover:text-purple-400"
                >
                  <Play size={18} />
                  <span>Demo Mode</span>
                </button>
              </div>
            </nav>
          </div>
        </div>
      )}

      {/* Main content */}
      <main className="flex-1 overflow-y-auto md:pt-0 pt-14">
        {children}
      </main>
    </div>
  )
}
