import React, { useState, useMemo } from 'react'
import {
  Shield, Search, ChevronDown, ChevronUp, CheckCircle,
  Clock, AlertTriangle, Filter, ArrowUpDown, Download
} from 'lucide-react'
import { useApp } from '../../context/AppContext'
import { PriorityBadge, StatusBadge, CategoryBadge, HopBadge } from '../shared/StatusBadge'
import { QRDisplay } from '../shared/QRDisplay'
import {
  StoredIncident, IncidentCategory, IncidentPriority, IncidentStatus,
  CATEGORY_LABELS, ACKPacket
} from '../../types/protocol'
import { createACKPacket } from '../../lib/protocol'
import { saveAck } from '../../lib/storage'

type SortKey = 'receivedAt' | 'priority' | 'expiresAt'

const PRIORITY_ORDER: Record<IncidentPriority, number> = {
  critical: 0, high: 1, medium: 2, low: 3
}

export function CommandCentre() {
  const { incidents, acks, settings, updateStatus, refreshAcks } = useApp()
  const [search, setSearch] = useState('')
  const [filterPriority, setFilterPriority] = useState<IncidentPriority | 'all'>('all')
  const [filterCategory, setFilterCategory] = useState<IncidentCategory | 'all'>('all')
  const [filterStatus, setFilterStatus] = useState<IncidentStatus | 'all'>('all')
  const [sortKey, setSortKey] = useState<SortKey>('receivedAt')
  const [sortAsc, setSortAsc] = useState(false)
  const [expandedId, setExpandedId] = useState<string | null>(null)
  const [ackPackets, setAckPackets] = useState<Record<string, ACKPacket>>({})
  const [issuingAck, setIssuingAck] = useState<string | null>(null)
  const [ackNotes, setAckNotes] = useState('')

  const now = new Date()

  const stats = useMemo(() => ({
    total: incidents.length,
    critical: incidents.filter(i => i.priority === 'critical').length,
    active: incidents.filter(i => new Date(i.expiresAt) > now).length,
    forwarded: incidents.filter(i => i.status === 'forwarded').length,
    acknowledged: incidents.filter(i => i.status === 'acknowledged').length,
  }), [incidents])

  const filtered = useMemo(() => {
    let list = incidents

    if (search) {
      const q = search.toLowerCase()
      list = list.filter(i =>
        i.incidentId.toLowerCase().includes(q) ||
        i.description.toLowerCase().includes(q) ||
        i.location.toLowerCase().includes(q) ||
        CATEGORY_LABELS[i.category].toLowerCase().includes(q)
      )
    }

    if (filterPriority !== 'all') list = list.filter(i => i.priority === filterPriority)
    if (filterCategory !== 'all') list = list.filter(i => i.category === filterCategory)
    if (filterStatus !== 'all') list = list.filter(i => {
      if (filterStatus === 'expired') return new Date(i.expiresAt) <= now
      return i.status === filterStatus
    })

    list = [...list].sort((a, b) => {
      let cmp = 0
      if (sortKey === 'priority') cmp = PRIORITY_ORDER[a.priority] - PRIORITY_ORDER[b.priority]
      else if (sortKey === 'receivedAt') cmp = new Date(b.receivedAt).getTime() - new Date(a.receivedAt).getTime()
      else if (sortKey === 'expiresAt') cmp = new Date(a.expiresAt).getTime() - new Date(b.expiresAt).getTime()
      return sortAsc ? -cmp : cmp
    })

    return list
  }, [incidents, search, filterPriority, filterCategory, filterStatus, sortKey, sortAsc, now])

  const handleIssueAck = async (incident: StoredIncident) => {
    if (!settings) return
    setIssuingAck(incident.incidentId)

    try {
      const ack = await createACKPacket({
        incidentId: incident.incidentId,
        originalPacketId: incident.latestPacketId,
        deviceId: settings.deviceId,
        notes: ackNotes || undefined,
      })

      await saveAck({
        ackId: ack.ackId,
        incidentId: ack.incidentId,
        originalPacketId: ack.originalPacketId,
        issuedAt: ack.issuedAt,
        expiresAt: ack.expiresAt,
        issuedBy: ack.issuedBy,
        notes: ack.notes,
        receivedAt: new Date().toISOString(),
        status: 'created',
        relayHistory: ack.relayHistory,
      })

      await updateStatus(incident.incidentId, 'ack_issued')
      await refreshAcks()
      setAckPackets(prev => ({ ...prev, [incident.incidentId]: ack }))
      setAckNotes('')
    } catch (err) {
      console.error('Failed to issue ACK:', err)
    }
  }

  const toggleSort = (key: SortKey) => {
    if (sortKey === key) setSortAsc(v => !v)
    else { setSortKey(key); setSortAsc(false) }
  }

  const exportCSV = () => {
    const rows = [
      ['Incident ID', 'Category', 'Priority', 'Status', 'Location', 'Received', 'Expires', 'Description'],
      ...incidents.map(i => [
        i.incidentId, i.category, i.priority, i.status,
        i.location, i.receivedAt, i.expiresAt, `"${i.description.replace(/"/g, '""')}"`
      ])
    ]
    const csv = rows.map(r => r.join(',')).join('\n')
    const blob = new Blob([csv], { type: 'text/csv' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = `aftersignal-incidents-${new Date().toISOString().slice(0,10)}.csv`
    a.click()
  }

  return (
    <div className="p-6 space-y-6 animate-fade-in">
      <div className="flex items-start justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-100 flex items-center gap-3">
            <Shield className="text-amber-400" size={28} />
            Incident Command Centre
          </h1>
          <p className="text-gray-400 mt-1">Monitor all received incidents and issue acknowledgements.</p>
        </div>
        <button onClick={exportCSV} className="btn-secondary text-sm py-2">
          <Download size={14} /> Export CSV
        </button>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-5 gap-3">
        {[
          { label: 'Total', value: stats.total, color: 'text-gray-200' },
          { label: 'Critical', value: stats.critical, color: 'text-red-400' },
          { label: 'Active', value: stats.active, color: 'text-amber-400' },
          { label: 'Forwarded', value: stats.forwarded, color: 'text-purple-400' },
          { label: 'Acknowledged', value: stats.acknowledged, color: 'text-green-400' },
        ].map(({ label, value, color }) => (
          <div key={label} className="card-sm text-center">
            <div className={`text-2xl font-bold font-mono ${color}`}>{value}</div>
            <div className="text-xs text-gray-500 mt-1">{label}</div>
          </div>
        ))}
      </div>

      {/* Filters */}
      <div className="card space-y-3">
        <div className="flex items-center gap-2 flex-wrap">
          <div className="relative flex-1 min-w-48">
            <Search size={15} className="absolute left-3 top-3 text-gray-500" />
            <input
              type="text"
              className="input-field pl-9 py-2 text-sm"
              placeholder="Search incidents..."
              value={search}
              onChange={e => setSearch(e.target.value)}
            />
          </div>

          <select
            className="select-field py-2 text-sm w-auto"
            value={filterPriority}
            onChange={e => setFilterPriority(e.target.value as IncidentPriority | 'all')}
          >
            <option value="all">All Priorities</option>
            {(['critical', 'high', 'medium', 'low'] as IncidentPriority[]).map(p => (
              <option key={p} value={p}>{p.charAt(0).toUpperCase() + p.slice(1)}</option>
            ))}
          </select>

          <select
            className="select-field py-2 text-sm w-auto"
            value={filterCategory}
            onChange={e => setFilterCategory(e.target.value as IncidentCategory | 'all')}
          >
            <option value="all">All Categories</option>
            {(Object.entries(CATEGORY_LABELS) as [IncidentCategory, string][]).map(([v, l]) => (
              <option key={v} value={v}>{l}</option>
            ))}
          </select>

          <select
            className="select-field py-2 text-sm w-auto"
            value={filterStatus}
            onChange={e => setFilterStatus(e.target.value as IncidentStatus | 'all')}
          >
            <option value="all">All Status</option>
            {(['received', 'forwarded', 'ack_issued', 'acknowledged', 'expired'] as IncidentStatus[]).map(s => (
              <option key={s} value={s}>{s.replace('_', ' ')}</option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-2 text-xs text-gray-500">
          <span>{filtered.length} incident{filtered.length !== 1 ? 's' : ''}</span>
          <span>·</span>
          <button onClick={() => toggleSort('priority')} className="flex items-center gap-1 hover:text-gray-300">
            <ArrowUpDown size={12} /> Priority
          </button>
          <button onClick={() => toggleSort('receivedAt')} className="flex items-center gap-1 hover:text-gray-300">
            <ArrowUpDown size={12} /> Latest
          </button>
          <button onClick={() => toggleSort('expiresAt')} className="flex items-center gap-1 hover:text-gray-300">
            <ArrowUpDown size={12} /> Expiry
          </button>
        </div>
      </div>

      {/* Incident list */}
      <div className="space-y-3">
        {filtered.length === 0 ? (
          <div className="card text-center py-10">
            <Shield size={36} className="mx-auto text-gray-600 mb-3" />
            <p className="text-gray-400">No incidents match your filters.</p>
          </div>
        ) : (
          filtered.map(incident => (
            <IncidentCard
              key={incident.incidentId}
              incident={incident}
              isExpanded={expandedId === incident.incidentId}
              onToggle={() => setExpandedId(expandedId === incident.incidentId ? null : incident.incidentId)}
              ackPacket={ackPackets[incident.incidentId]}
              onIssueAck={handleIssueAck}
              issuingAck={issuingAck === incident.incidentId}
              ackNotes={ackNotes}
              onAckNotesChange={setAckNotes}
              existingAck={acks.find(a => a.incidentId === incident.incidentId)}
            />
          ))
        )}
      </div>
    </div>
  )
}

function IncidentCard({
  incident,
  isExpanded,
  onToggle,
  ackPacket,
  onIssueAck,
  issuingAck,
  ackNotes,
  onAckNotesChange,
  existingAck,
}: {
  incident: StoredIncident
  isExpanded: boolean
  onToggle: () => void
  ackPacket?: ACKPacket
  onIssueAck: (incident: StoredIncident) => void
  issuingAck: boolean
  ackNotes: string
  onAckNotesChange: (v: string) => void
  existingAck?: { ackId: string; status: string } 
}) {
  const isExpired = new Date(incident.expiresAt) <= new Date()

  return (
    <div className={`card border transition-colors ${
      incident.priority === 'critical' ? 'border-red-700/40' :
      incident.priority === 'high' ? 'border-orange-700/40' :
      'border-base-700'
    }`}>
      {/* Header row */}
      <button
        onClick={onToggle}
        className="w-full flex items-start gap-3 text-left"
      >
        <div className="flex-1 min-w-0 space-y-2">
          <div className="flex items-center gap-2 flex-wrap">
            <PriorityBadge priority={incident.priority} />
            <CategoryBadge category={incident.category} />
            <StatusBadge status={incident.status} />
            {isExpired && <span className="status-expired">Expired</span>}
          </div>
          <p className="text-sm text-gray-200 truncate">{incident.description}</p>
          <div className="flex items-center gap-3 text-xs text-gray-500 font-mono">
            <span>{incident.incidentId}</span>
            <span>·</span>
            <span>{new Date(incident.receivedAt).toLocaleString()}</span>
            <span>·</span>
            <span>📍 {incident.location.slice(0, 40)}{incident.location.length > 40 ? '…' : ''}</span>
          </div>
        </div>
        <div className="shrink-0 flex items-center gap-2">
          <HopBadge hopsRemaining={incident.hopsRemaining} />
          {isExpanded ? <ChevronUp size={16} className="text-gray-500" /> : <ChevronDown size={16} className="text-gray-500" />}
        </div>
      </button>

      {/* Expanded details */}
      {isExpanded && (
        <div className="mt-4 border-t border-base-700 pt-4 space-y-4 animate-slide-up">
          <div className="grid grid-cols-2 md:grid-cols-3 gap-3 text-sm">
            <Detail label="Incident ID" value={incident.incidentId} mono />
            <Detail label="Latest Packet" value={incident.latestPacketId.slice(0, 16) + '…'} mono />
            <Detail label="Location" value={incident.location} />
            <Detail label="Created" value={new Date(incident.createdAt).toLocaleString()} />
            <Detail label="Expires" value={new Date(incident.expiresAt).toLocaleString()} />
            <Detail label="Hops Remaining" value={`${incident.hopsRemaining}`} />
            {incident.contact && <Detail label="Contact" value={incident.contact} />}
          </div>

          <div>
            <p className="text-xs text-gray-500 mb-1">Full Description</p>
            <div className="bg-base-800 rounded-lg p-3 text-sm text-gray-200">{incident.description}</div>
          </div>

          {incident.relayHistory.length > 0 && (
            <div>
              <p className="text-xs text-gray-500 mb-2">Relay History</p>
              <div className="space-y-1 font-mono text-xs">
                {incident.relayHistory.map((entry, i) => (
                  <div key={i} className="flex items-center gap-2 text-gray-400">
                    <span className="text-amber-400 w-5">#{entry.hopNumber}</span>
                    <span className="truncate">{entry.deviceId.slice(0, 20)}…</span>
                    <span className="ml-auto">{new Date(entry.timestamp).toLocaleTimeString()}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Acknowledgement section */}
          {incident.status === 'acknowledged' && existingAck && (
            <div className="bg-green-900/20 border border-green-700/40 rounded-lg p-3">
              <div className="flex items-center gap-2">
                <CheckCircle size={16} className="text-green-400" />
                <span className="text-sm text-green-400 font-medium">Acknowledged</span>
                <span className="text-xs text-gray-500 ml-2">ACK: {existingAck.ackId.slice(0, 12)}…</span>
              </div>
            </div>
          )}

          {ackPacket && (
            <div className="border-t border-base-700 pt-4">
              <p className="text-sm font-medium text-amber-400 mb-3">Acknowledgement QR — Carry Back to Sender</p>
              <QRDisplay
                packet={ackPacket}
                title="ACK QR Code"
                subtitle="Carry this QR back through the relay chain"
                copyIdValue={ackPacket.incidentId}
                copyIdLabel="Copy Incident ID"
              />
            </div>
          )}

          {!ackPacket && incident.status !== 'acknowledged' && incident.status !== 'ack_issued' && !isExpired && (
            <div className="border-t border-base-700 pt-4 space-y-3">
              <label className="label">Acknowledgement Notes (optional)</label>
              <textarea
                className="textarea-field text-sm"
                rows={2}
                placeholder="Add notes for the reporting team..."
                value={ackNotes}
                onChange={e => onAckNotesChange(e.target.value)}
              />
              <button
                onClick={() => onIssueAck(incident)}
                disabled={issuingAck}
                className="btn-success w-full justify-center"
              >
                {issuingAck ? (
                  <><div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full spinner" /> Generating...</>
                ) : (
                  <><CheckCircle size={16} /> Issue Acknowledgement</>
                )}
              </button>
              <p className="text-xs text-gray-500">
                This generates an ACK QR code. Carry it back through the relay chain to the original reporting device.
              </p>
            </div>
          )}
        </div>
      )}
    </div>
  )
}

function Detail({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
  return (
    <div>
      <p className="text-xs text-gray-500">{label}</p>
      <p className={`text-sm text-gray-200 ${mono ? 'font-mono' : ''}`}>{value}</p>
    </div>
  )
}
