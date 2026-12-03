import React, { useState } from 'react'
import { CheckCircle, Clock, ArrowRight, Radio, AlertTriangle } from 'lucide-react'
import { useApp } from '../../context/AppContext'
import { QRDisplay } from '../shared/QRDisplay'
import { StoredAck, ACKPacket } from '../../types/protocol'
import { createACKPacket } from '../../lib/protocol'
import { saveAck } from '../../lib/storage'

export function Acknowledgements() {
  const { acks, incidents, settings, refreshAcks, updateStatus } = useApp()
  const [showQR, setShowQR] = useState<string | null>(null)
  const [ackPacketMap, setAckPacketMap] = useState<Record<string, ACKPacket>>({})
  const [generating, setGenerating] = useState<string | null>(null)

  const getStatusLabel = (ack: StoredAck) => {
    switch (ack.status) {
      case 'created': return 'Created — not yet carried back'
      case 'in_transit': return 'In Transit'
      case 'delivered': return 'Delivered to original device'
    }
  }

  const getStatusColor = (ack: StoredAck) => {
    switch (ack.status) {
      case 'created': return 'text-yellow-400'
      case 'in_transit': return 'text-blue-400'
      case 'delivered': return 'text-green-400'
    }
  }

  const handleRegenerateQR = async (ack: StoredAck) => {
    if (!settings) return
    setGenerating(ack.ackId)
    try {
      const packet = await createACKPacket({
        incidentId: ack.incidentId,
        originalPacketId: ack.originalPacketId,
        deviceId: settings.deviceId,
        notes: ack.notes,
      })
      setAckPacketMap(prev => ({ ...prev, [ack.ackId]: packet }))
      setShowQR(ack.ackId)
    } catch (err) {
      console.error('Failed to regenerate ACK QR:', err)
    } finally {
      setGenerating(null)
    }
  }

  const pendingAcks = acks.filter(a => a.status === 'created')
  const deliveredAcks = acks.filter(a => a.status === 'delivered')

  return (
    <div className="p-6 space-y-6 animate-fade-in">
      <div>
        <h1 className="text-2xl font-bold text-gray-100 flex items-center gap-3">
          <CheckCircle className="text-green-400" size={28} />
          Acknowledgements
        </h1>
        <p className="text-gray-400 mt-1">
          Track acknowledgement QR codes and their return journey.
        </p>
      </div>

      {/* How it works */}
      <div className="card bg-base-800/50 border-base-600">
        <h2 className="text-sm font-semibold text-gray-300 mb-3 flex items-center gap-2">
          <Radio size={14} className="text-amber-400" />
          ACK Workflow
        </h2>
        <div className="flex items-center gap-2 text-xs text-gray-400 flex-wrap">
          {[
            'Command Centre receives incident',
            'Issues ACK QR code',
            'Operator carries ACK QR back through relay chain',
            'Original device scans ACK QR',
            'Incident marked ACKNOWLEDGED',
          ].map((step, i, arr) => (
            <React.Fragment key={i}>
              <span className="bg-base-700 px-2 py-1 rounded">{step}</span>
              {i < arr.length - 1 && <ArrowRight size={12} className="text-gray-600" />}
            </React.Fragment>
          ))}
        </div>
        <p className="text-xs text-gray-500 mt-3">
          ⚠️ An acknowledgement is only "delivered" when the original reporting device scans the ACK QR.
          Generating an ACK QR does not automatically deliver it — a person must carry it back.
        </p>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-3 gap-3">
        <div className="card-sm text-center">
          <div className="text-2xl font-bold font-mono text-amber-400">{acks.length}</div>
          <div className="text-xs text-gray-500 mt-1">Total ACKs</div>
        </div>
        <div className="card-sm text-center">
          <div className="text-2xl font-bold font-mono text-yellow-400">{pendingAcks.length}</div>
          <div className="text-xs text-gray-500 mt-1">Pending Return</div>
        </div>
        <div className="card-sm text-center">
          <div className="text-2xl font-bold font-mono text-green-400">{deliveredAcks.length}</div>
          <div className="text-xs text-gray-500 mt-1">Delivered</div>
        </div>
      </div>

      {/* ACK list */}
      {acks.length === 0 ? (
        <div className="card text-center py-10">
          <CheckCircle size={36} className="mx-auto text-gray-600 mb-3" />
          <p className="text-gray-400">No acknowledgements issued yet.</p>
          <p className="text-sm text-gray-500 mt-1">
            Go to the Command Centre to issue an ACK for a received incident.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {acks.map(ack => {
            const incident = incidents.find(i => i.incidentId === ack.incidentId)
            const isExpired = new Date(ack.expiresAt) <= new Date()
            const qrPacket = ackPacketMap[ack.ackId]

            return (
              <div key={ack.ackId} className="card border-base-700 space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <CheckCircle size={16} className="text-green-400" />
                      <span className="font-mono text-sm text-gray-200">{ack.ackId.slice(0, 16)}…</span>
                    </div>
                    <p className="text-xs font-mono text-gray-500">
                      Incident: {ack.incidentId}
                    </p>
                    {incident && (
                      <p className="text-xs text-gray-400 truncate max-w-xs">{incident.description}</p>
                    )}
                  </div>
                  <div className="text-right space-y-1">
                    <span className={`text-xs font-medium ${getStatusColor(ack)}`}>
                      {getStatusLabel(ack)}
                    </span>
                    {isExpired && (
                      <div className="text-xs text-gray-500 flex items-center gap-1 justify-end">
                        <Clock size={10} />
                        <span>Expired</span>
                      </div>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2 text-xs">
                  <div>
                    <span className="text-gray-500">Issued</span>
                    <p className="text-gray-300">{new Date(ack.issuedAt).toLocaleString()}</p>
                  </div>
                  <div>
                    <span className="text-gray-500">Expires</span>
                    <p className="text-gray-300">{new Date(ack.expiresAt).toLocaleString()}</p>
                  </div>
                  <div>
                    <span className="text-gray-500">Relay Hops</span>
                    <p className="text-gray-300">{ack.relayHistory.length}</p>
                  </div>
                  {ack.notes && (
                    <div>
                      <span className="text-gray-500">Notes</span>
                      <p className="text-gray-300">{ack.notes}</p>
                    </div>
                  )}
                </div>

                {ack.status !== 'delivered' && !isExpired && (
                  <div className="flex gap-2 border-t border-base-700 pt-3">
                    <button
                      onClick={() => {
                        if (showQR === ack.ackId) {
                          setShowQR(null)
                        } else {
                          handleRegenerateQR(ack)
                        }
                      }}
                      disabled={generating === ack.ackId}
                      className="btn-success text-sm flex-1 justify-center"
                    >
                      {generating === ack.ackId ? (
                        <><div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full spinner" /> Generating...</>
                      ) : showQR === ack.ackId ? (
                        'Hide QR'
                      ) : (
                        <><ArrowRight size={14} /> Show ACK QR</>
                      )}
                    </button>
                  </div>
                )}

                {showQR === ack.ackId && qrPacket && (
                  <div className="border-t border-base-700 pt-4 animate-slide-up">
                    <QRDisplay
                      packet={qrPacket}
                      title="Carry This ACK Back"
                      subtitle="The original reporting device must scan this to confirm receipt"
                      copyIdValue={ack.incidentId}
                      copyIdLabel="Copy Incident ID"
                    />
                  </div>
                )}
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
