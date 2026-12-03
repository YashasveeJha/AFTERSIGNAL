import React, { useState, useCallback } from 'react'
import {
  Zap, MapPin, User, Clock, AlertTriangle, CheckCircle,
  RefreshCw, ChevronDown, Loader
} from 'lucide-react'
import { useApp } from '../../context/AppContext'
import { QRDisplay } from '../shared/QRDisplay'
import {
  IncidentCategory, IncidentPriority, SOSPacket,
  CATEGORY_LABELS, PRIORITY_LABELS, CATEGORY_ICONS
} from '../../types/protocol'
import { createSOSPacket } from '../../lib/protocol'
import { saveIncident } from '../../lib/storage'

type Step = 'form' | 'preview' | 'qr'

interface FormState {
  category: IncidentCategory
  priority: IncidentPriority
  description: string
  location: string
  contact: string
  expiryHours: number
  maxHops: number
}

const DEFAULT_FORM: FormState = {
  category: 'rescue',
  priority: 'high',
  description: '',
  location: '',
  contact: '',
  expiryHours: 72,
  maxHops: 6,
}

export function SOSComposer() {
  const { settings, refreshIncidents } = useApp()
  const [step, setStep] = useState<Step>('form')
  const [form, setForm] = useState<FormState>(DEFAULT_FORM)
  const [errors, setErrors] = useState<Partial<FormState>>({})
  const [isLocating, setIsLocating] = useState(false)
  const [packet, setPacket] = useState<SOSPacket | null>(null)
  const [isCreating, setIsCreating] = useState(false)
  const [showContactWarning, setShowContactWarning] = useState(false)

  const validate = (): boolean => {
    const newErrors: Partial<Record<keyof FormState, string>> = {}
    if (!form.description.trim()) newErrors.description = 'Description is required.'
    if (form.description.length > 500) newErrors.description = 'Maximum 500 characters.'
    if (!form.location.trim()) newErrors.location = 'Location is required.'
    if (form.location.length > 200) newErrors.location = 'Maximum 200 characters.'
    if (form.contact && form.contact.length > 200) newErrors.contact = 'Maximum 200 characters.'
    setErrors(newErrors as Partial<FormState>)
    return Object.keys(newErrors).length === 0
  }

  const handleGetLocation = () => {
    if (!navigator.geolocation) {
      alert('Geolocation is not supported by your browser.')
      return
    }
    setIsLocating(true)
    navigator.geolocation.getCurrentPosition(
      pos => {
        const { latitude, longitude, accuracy } = pos.coords
        setForm(f => ({
          ...f,
          location: `${latitude.toFixed(5)}, ${longitude.toFixed(5)} (±${Math.round(accuracy)}m)`,
        }))
        setIsLocating(false)
      },
      err => {
        console.warn('Geolocation error:', err.message)
        alert(`Could not get location: ${err.message}`)
        setIsLocating(false)
      },
      { timeout: 10000, enableHighAccuracy: true }
    )
  }

  const handleSubmit = async () => {
    if (!validate()) return
    if (!settings) return

    setIsCreating(true)
    try {
      const sos = await createSOSPacket({
        category: form.category,
        priority: form.priority,
        description: form.description,
        location: form.location,
        contact: form.contact || undefined,
        expiryHours: form.expiryHours,
        maxHops: form.maxHops,
        deviceId: settings.deviceId,
      })

      // Save to local storage as origin
      await saveIncident({
        incidentId: sos.incidentId,
        category: sos.category,
        priority: sos.priority,
        description: sos.description,
        location: sos.location,
        contact: sos.contact,
        createdAt: sos.createdAt,
        expiresAt: sos.expiresAt,
        receivedAt: new Date().toISOString(),
        status: 'received',
        latestPacketId: sos.packetId,
        relayHistory: sos.relayHistory,
        hopsRemaining: sos.hopsRemaining,
        isOrigin: true,
      })

      await refreshIncidents()
      setPacket(sos)
      setStep('qr')
    } catch (err) {
      console.error('Failed to create SOS:', err)
      alert('Failed to create SOS. Please try again.')
    } finally {
      setIsCreating(false)
    }
  }

  const handleReset = () => {
    setForm(DEFAULT_FORM)
    setErrors({})
    setPacket(null)
    setStep('form')
  }

  const field = <K extends keyof FormState>(key: K) => ({
    value: form[key] as string,
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => {
      setForm(f => ({ ...f, [key]: e.target.value }))
      setErrors(err => ({ ...err, [key]: undefined }))
    },
  })

  return (
    <div className="p-6 max-w-2xl mx-auto space-y-6 animate-fade-in">
      <div>
        <h1 className="text-2xl font-bold text-gray-100 flex items-center gap-3">
          <Zap className="text-amber-400" size={28} />
          Create SOS
        </h1>
        <p className="text-gray-400 mt-1">
          Compose an emergency message and generate a relay QR code.
        </p>
      </div>

      {step === 'form' && (
        <div className="card space-y-5 animate-slide-up">
          {/* Category */}
          <div>
            <label className="label">Incident Category</label>
            <div className="relative">
              <select className="select-field pr-10" {...field('category')}>
                {(Object.entries(CATEGORY_LABELS) as [IncidentCategory, string][]).map(([val, label]) => (
                  <option key={val} value={val}>
                    {CATEGORY_ICONS[val]} {label}
                  </option>
                ))}
              </select>
              <ChevronDown size={16} className="absolute right-3 top-3.5 text-gray-500 pointer-events-none" />
            </div>
          </div>

          {/* Priority */}
          <div>
            <label className="label">Priority Level</label>
            <div className="grid grid-cols-4 gap-2">
              {(Object.entries(PRIORITY_LABELS) as [IncidentPriority, string][]).map(([val, label]) => {
                const styles: Record<IncidentPriority, string> = {
                  critical: 'border-red-600 bg-red-900/30 text-red-300',
                  high: 'border-orange-600 bg-orange-900/30 text-orange-300',
                  medium: 'border-amber-600 bg-amber-900/30 text-amber-300',
                  low: 'border-blue-600 bg-blue-900/30 text-blue-300',
                }
                const isSelected = form.priority === val
                return (
                  <button
                    key={val}
                    type="button"
                    onClick={() => setForm(f => ({ ...f, priority: val }))}
                    className={`py-2 px-3 rounded-lg border text-sm font-semibold transition-all ${
                      isSelected
                        ? styles[val]
                        : 'border-base-600 bg-base-800 text-gray-400 hover:bg-base-700'
                    }`}
                  >
                    {label}
                  </button>
                )
              })}
            </div>
          </div>

          {/* Description */}
          <div>
            <label className="label">
              Incident Description
              <span className="text-gray-500 ml-2">({form.description.length}/500)</span>
            </label>
            <textarea
              className={`textarea-field ${errors.description ? 'border-red-500' : ''}`}
              rows={4}
              placeholder="Describe the emergency in detail..."
              {...field('description')}
            />
            {errors.description && (
              <p className="text-xs text-red-400 mt-1 flex items-center gap-1">
                <AlertTriangle size={12} /> {errors.description}
              </p>
            )}
          </div>

          {/* Location */}
          <div>
            <label className="label">Location</label>
            <div className="flex gap-2">
              <input
                type="text"
                className={`input-field ${errors.location ? 'border-red-500' : ''}`}
                placeholder="e.g. Near junction of Main St & Oak Ave, or GPS coordinates"
                {...field('location')}
              />
              <button
                type="button"
                onClick={handleGetLocation}
                disabled={isLocating}
                className="btn-secondary shrink-0 px-3"
                title="Get GPS coordinates"
              >
                {isLocating ? (
                  <Loader size={16} className="spinner" />
                ) : (
                  <MapPin size={16} />
                )}
              </button>
            </div>
            {errors.location && (
              <p className="text-xs text-red-400 mt-1 flex items-center gap-1">
                <AlertTriangle size={12} /> {errors.location}
              </p>
            )}
          </div>

          {/* Contact (optional) */}
          <div>
            <label className="label">
              Contact Information
              <span className="text-gray-500 ml-2">(optional)</span>
            </label>
            <input
              type="text"
              className={`input-field ${errors.contact ? 'border-red-500' : ''}`}
              placeholder="Name / radio frequency / identifier"
              onFocus={() => setShowContactWarning(true)}
              {...field('contact')}
            />
            {showContactWarning && (
              <p className="text-xs text-amber-400 mt-1 flex items-center gap-1">
                <AlertTriangle size={12} />
                Contact information is embedded in the QR and visible to all relay operators.
              </p>
            )}
          </div>

          {/* Advanced settings */}
          <details className="border border-base-700 rounded-lg">
            <summary className="px-4 py-3 cursor-pointer text-sm text-gray-400 hover:text-gray-200 select-none">
              Advanced Settings
            </summary>
            <div className="px-4 pb-4 space-y-4 pt-2">
              <div>
                <label className="label">
                  Message Expiry
                  <span className="text-gray-500 ml-2">hours</span>
                </label>
                <select className="select-field" {...field('expiryHours')}>
                  {[12, 24, 48, 72, 96, 168].map(h => (
                    <option key={h} value={h}>{h}h ({h >= 24 ? `${h/24}d` : `${h}h`})</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="label">
                  Maximum Relay Hops
                  <span className="text-gray-500 ml-2">(max 6)</span>
                </label>
                <select className="select-field" {...field('maxHops')}>
                  {[1, 2, 3, 4, 5, 6].map(n => (
                    <option key={n} value={n}>{n} hop{n > 1 ? 's' : ''}</option>
                  ))}
                </select>
              </div>
            </div>
          </details>

          <button
            onClick={handleSubmit}
            disabled={isCreating}
            className="btn-primary w-full justify-center py-3 text-base"
          >
            {isCreating ? (
              <>
                <Loader size={18} className="spinner" />
                Creating Packet...
              </>
            ) : (
              <>
                <Zap size={18} />
                Generate Emergency QR
              </>
            )}
          </button>
        </div>
      )}

      {step === 'qr' && packet && (
        <div className="animate-slide-up space-y-4">
          <div className="card border-green-700/40">
            <div className="flex items-center gap-3 mb-4">
              <CheckCircle size={24} className="text-green-400 shrink-0" />
              <div>
                <h3 className="font-semibold text-green-400">Emergency QR Generated</h3>
                <p className="text-sm text-gray-400">Message saved locally. Display or print this QR.</p>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 mb-6 text-sm">
              <InfoRow label="Incident ID" value={packet.incidentId} mono />
              <InfoRow label="Category" value={CATEGORY_LABELS[packet.category]} />
              <InfoRow label="Priority" value={packet.priority.toUpperCase()} />
              <InfoRow label="Hops Allowed" value={`${packet.hopsRemaining}`} />
              <InfoRow label="Expires" value={new Date(packet.expiresAt).toLocaleString()} />
              <InfoRow label="Location" value={packet.location} />
            </div>

            <QRDisplay
              packet={packet}
              title="Scan to Relay"
              subtitle="Show this QR to the next relay operator"
              copyIdValue={packet.incidentId}
              copyIdLabel="Copy Incident ID"
            />
          </div>

          <div className="flex gap-3">
            <button onClick={handleReset} className="btn-secondary flex-1 justify-center">
              <RefreshCw size={16} />
              New Incident
            </button>
          </div>

          <p className="text-xs text-gray-500 text-center border-t border-base-700 pt-4">
            The QR code contains the full emergency message. No internet connection is required
            to scan or forward it. Each relay operator should scan and immediately display the
            forwarded QR for the next person.
          </p>
        </div>
      )}
    </div>
  )
}

function InfoRow({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
  return (
    <div>
      <span className="text-xs text-gray-500 block">{label}</span>
      <span className={`text-sm text-gray-200 ${mono ? 'font-mono' : ''}`}>{value}</span>
    </div>
  )
}
