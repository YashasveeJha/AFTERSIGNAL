import React from 'react'
import {
  Radio, AlertTriangle, CheckCircle, Clock, ArrowRight,
  Zap, Shield, Activity, TrendingUp
} from 'lucide-react'
import { useApp } from '../../context/AppContext'
import { PriorityBadge, StatusBadge, CategoryBadge } from '../shared/StatusBadge'
import { StoredIncident } from '../../types/protocol'

export function Dashboard() {
  const { incidents, acks, settings, setCurrentPage } = useApp()

  const now = new Date()

  const stats = {
    total: incidents.length,
    critical: incidents.filter(i => i.priority === 'critical').length,
    active: incidents.filter(i => i.status !== 'expired' && new Date(i.expiresAt) > now).length,
    acknowledged: incidents.filter(i => i.status === 'acknowledged').length,
    forwarded: incidents.filter(i => i.status === 'forwarded').length,
    expired: incidents.filter(i => new Date(i.expiresAt) <= now).length,
    acks: acks.length,
  }

  const recentIncidents = [...incidents]
    .sort((a, b) => new Date(b.receivedAt).getTime() - new Date(a.receivedAt).getTime())
    .slice(0, 5)

  const priorityOrder: Record<string, number> = { critical: 0, high: 1, medium: 2, low: 3 }
  const urgentIncidents = incidents
    .filter(i => i.status !== 'acknowledged' && new Date(i.expiresAt) > now)
    .sort((a, b) => priorityOrder[a.priority] - priorityOrder[b.priority])
    .slice(0, 3)

  return (
    <div className="p-6 space-y-6 animate-fade-in">
      {/* Header */}
      <div className="flex items-start justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-100 flex items-center gap-3">
            <Radio className="text-amber-400" size={28} />
            Overview
          </h1>
          <p className="text-gray-400 mt-1">
            Emergency communication relay status
          </p>
        </div>
        <div className="text-right">
          <p className="text-xs text-gray-500 font-mono">Device ID</p>
          <p className="text-xs text-amber-400 font-mono">{settings?.deviceName ?? '—'}</p>
        </div>
      </div>

      {/* Stats grid */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <StatCard
          icon={<Activity size={20} className="text-amber-400" />}
          label="Total Incidents"
          value={stats.total}
          color="amber"
        />
        <StatCard
          icon={<AlertTriangle size={20} className="text-red-400" />}
          label="Critical"
          value={stats.critical}
          color="red"
        />
        <StatCard
          icon={<CheckCircle size={20} className="text-green-400" />}
          label="Acknowledged"
          value={stats.acknowledged}
          color="green"
        />
        <StatCard
          icon={<Clock size={20} className="text-blue-400" />}
          label="Active"
          value={stats.active}
          color="blue"
        />
      </div>

      {/* Quick actions */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <QuickAction
          icon={<Zap size={20} className="text-amber-400" />}
          title="Create SOS"
          description="Compose and encode a new emergency message"
          onClick={() => setCurrentPage('compose')}
          accent="amber"
        />
        <QuickAction
          icon={<Radio size={20} className="text-blue-400" />}
          title="Scan & Relay"
          description="Scan an incoming QR code and forward the message"
          onClick={() => setCurrentPage('relay')}
          accent="blue"
        />
        <QuickAction
          icon={<Shield size={20} className="text-green-400" />}
          title="Command Centre"
          description="View all received incidents and issue acknowledgements"
          onClick={() => setCurrentPage('command')}
          accent="green"
        />
      </div>

      {/* Urgent incidents */}
      {urgentIncidents.length > 0 && (
        <div className="card">
          <h2 className="section-heading mb-4">
            <AlertTriangle size={18} className="text-red-400" />
            Requires Attention
          </h2>
          <div className="space-y-3">
            {urgentIncidents.map(incident => (
              <IncidentRow
                key={incident.incidentId}
                incident={incident}
                onClick={() => setCurrentPage('command')}
              />
            ))}
          </div>
        </div>
      )}

      {/* Recent activity */}
      <div className="card">
        <div className="flex items-center justify-between mb-4">
          <h2 className="section-heading">
            <TrendingUp size={18} className="text-amber-400" />
            Recent Activity
          </h2>
          <button
            onClick={() => setCurrentPage('command')}
            className="text-xs text-amber-400 hover:text-amber-300 flex items-center gap-1"
          >
            View all <ArrowRight size={12} />
          </button>
        </div>

        {recentIncidents.length === 0 ? (
          <EmptyState />
        ) : (
          <div className="space-y-2">
            {recentIncidents.map(incident => (
              <IncidentRow
                key={incident.incidentId}
                incident={incident}
                onClick={() => setCurrentPage('command')}
              />
            ))}
          </div>
        )}
      </div>

      {/* How it works */}
      <div className="card border-base-700">
        <h2 className="section-heading mb-4">
          <Radio size={18} className="text-amber-400" />
          How AFTERSIGNAL Works
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          {[
            { step: '01', title: 'Create SOS', desc: 'Compose an emergency message on any device. No network required.' },
            { step: '02', title: 'QR Generated', desc: 'The full message is encoded into a QR code — no server involved.' },
            { step: '03', title: 'Carry & Relay', desc: 'People physically carry QRs between locations, scanning and forwarding.' },
            { step: '04', title: 'Command Receives', desc: 'The coordination team receives the message and issues an acknowledgement.' },
          ].map(({ step, title, desc }) => (
            <div key={step} className="flex flex-col gap-2">
              <span className="text-3xl font-bold font-mono text-amber-500/30">{step}</span>
              <span className="text-sm font-semibold text-gray-200">{title}</span>
              <span className="text-xs text-gray-500">{desc}</span>
            </div>
          ))}
        </div>
        <p className="text-xs text-gray-500 mt-4 border-t border-base-700 pt-4">
          ⚠️ AFTERSIGNAL is a QR store-carry-forward system. Messages travel between devices when a person physically
          carries a QR code. No automatic wireless communication occurs.
        </p>
      </div>
    </div>
  )
}

function StatCard({
  icon,
  label,
  value,
  color,
}: {
  icon: React.ReactNode
  label: string
  value: number
  color: string
}) {
  const borderColors: Record<string, string> = {
    amber: 'border-amber-700/40 hover:border-amber-500/60',
    red: 'border-red-700/40 hover:border-red-500/60',
    green: 'border-green-700/40 hover:border-green-500/60',
    blue: 'border-blue-700/40 hover:border-blue-500/60',
  }

  return (
    <div className={`card-sm flex flex-col gap-2 border ${borderColors[color] ?? ''} transition-colors`}>
      <div className="flex items-center justify-between">
        {icon}
        <span className="text-2xl font-bold font-mono text-gray-100">{value}</span>
      </div>
      <span className="text-xs text-gray-400">{label}</span>
    </div>
  )
}

function QuickAction({
  icon,
  title,
  description,
  onClick,
  accent,
}: {
  icon: React.ReactNode
  title: string
  description: string
  onClick: () => void
  accent: string
}) {
  const hoverBorder: Record<string, string> = {
    amber: 'hover:border-amber-500/60',
    blue: 'hover:border-blue-500/60',
    green: 'hover:border-green-500/60',
  }

  return (
    <button
      onClick={onClick}
      className={`card text-left hover:bg-base-800 border border-base-700 ${hoverBorder[accent] ?? ''} transition-all duration-200 group`}
    >
      <div className="flex items-start gap-3">
        <div className="mt-0.5">{icon}</div>
        <div>
          <span className="font-semibold text-gray-100 group-hover:text-white block">{title}</span>
          <span className="text-xs text-gray-400 mt-1 block">{description}</span>
        </div>
        <ArrowRight size={16} className="ml-auto mt-1 text-gray-500 group-hover:text-gray-300 transition-colors" />
      </div>
    </button>
  )
}

function IncidentRow({
  incident,
  onClick,
}: {
  incident: StoredIncident
  onClick: () => void
}) {
  const isExpired = new Date(incident.expiresAt) <= new Date()

  return (
    <button
      onClick={onClick}
      className="w-full flex items-center gap-3 p-3 rounded-lg hover:bg-base-800 transition-colors text-left group"
    >
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2 flex-wrap">
          <PriorityBadge priority={incident.priority} />
          <CategoryBadge category={incident.category} />
          {isExpired && <span className="status-expired">Expired</span>}
        </div>
        <p className="text-sm text-gray-200 mt-1 truncate">{incident.description}</p>
        <p className="text-xs text-gray-500 mt-0.5 font-mono">
          {incident.incidentId} · {new Date(incident.receivedAt).toLocaleString()}
        </p>
      </div>
      <div className="flex flex-col items-end gap-1 shrink-0">
        <StatusBadge status={incident.status} />
        <ArrowRight size={14} className="text-gray-500 group-hover:text-gray-300" />
      </div>
    </button>
  )
}

function EmptyState() {
  const { setCurrentPage } = useApp()
  return (
    <div className="text-center py-10 space-y-3">
      <Radio size={40} className="mx-auto text-gray-600" />
      <p className="text-gray-400">No incidents recorded yet.</p>
      <p className="text-sm text-gray-500">
        Create an SOS or scan an incoming QR to get started.
      </p>
      <div className="flex gap-2 justify-center mt-4">
        <button onClick={() => setCurrentPage('compose')} className="btn-primary text-sm">
          <Zap size={14} /> Create SOS
        </button>
        <button onClick={() => setCurrentPage('relay')} className="btn-secondary text-sm">
          <Radio size={14} /> Scan QR
        </button>
      </div>
    </div>
  )
}
