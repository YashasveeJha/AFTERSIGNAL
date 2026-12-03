import React from 'react'
import { AppProvider, useApp, Page } from './context/AppContext'
import { Layout } from './components/Layout'
import { Dashboard } from './components/pages/Dashboard'
import { SOSComposer } from './components/pages/SOSComposer'
import { RelayStation } from './components/pages/RelayStation'
import { CommandCentre } from './components/pages/CommandCentre'
import { Acknowledgements } from './components/pages/Acknowledgements'
import { ProtocolInspector } from './components/pages/ProtocolInspector'
import { Settings } from './components/pages/Settings'
import { DemoMode } from './components/pages/DemoMode'

function AppContent() {
  const { currentPage, isLoading } = useApp()

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-screen bg-base-950">
        <div className="text-center space-y-4">
          <div className="w-16 h-16 border-4 border-amber-500 border-t-transparent rounded-full spinner mx-auto" />
          <p className="text-gray-400">Loading AFTERSIGNAL…</p>
        </div>
      </div>
    )
  }

  const renderPage = () => {
    switch (currentPage) {
      case 'dashboard': return <Dashboard />
      case 'compose': return <SOSComposer />
      case 'relay': return <RelayStation />
      case 'command': return <CommandCentre />
      case 'acks': return <Acknowledgements />
      case 'inspector': return <ProtocolInspector />
      case 'settings': return <Settings />
      case 'demo' as Page: return <DemoMode />
      default: return <Dashboard />
    }
  }

  return (
    <Layout>
      {renderPage()}
    </Layout>
  )
}

export default function App() {
  return (
    <AppProvider>
      <AppContent />
    </AppProvider>
  )
}
