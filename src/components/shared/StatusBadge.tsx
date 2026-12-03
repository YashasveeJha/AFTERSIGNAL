import React from 'react'
import { IncidentStatus, IncidentPriority, IncidentCategory, CATEGORY_LABELS, PRIORITY_LABELS, CATEGORY_ICONS } from '../../types/protocol'

interface PriorityBadgeProps {
  priority: IncidentPriority
}

export function PriorityBadge({ priority }: PriorityBadgeProps) {
  const classes: Record<IncidentPriority, string> = {
    critical: 'priority-critical',
    high: 'priority-high',
    medium: 'priority-medium',
    low: 'priority-low',
  }
  return (
    <span className={classes[priority]}>
      {PRIORITY_LABELS[priority]}
    </span>
  )
}

interface StatusBadgeProps {
  status: IncidentStatus
}

export function StatusBadge({ status }: StatusBadgeProps) {
  const config: Record<IncidentStatus, { cls: string; label: string }> = {
    received: { cls: 'status-received', label: 'Received' },
    forwarded: { cls: 'status-forwarded', label: 'Forwarded' },
    ack_issued: { cls: 'bg-yellow-900/40 text-yellow-400 border border-yellow-700/50 px-2 py-0.5 rounded text-xs font-semibold uppercase tracking-wide', label: 'ACK Issued' },
    acknowledged: { cls: 'status-acknowledged', label: 'Acknowledged' },
    expired: { cls: 'status-expired', label: 'Expired' },
  }
  const { cls, label } = config[status] ?? config.received
  return <span className={cls}>{label}</span>
}

interface CategoryBadgeProps {
  category: IncidentCategory
  showIcon?: boolean
}

export function CategoryBadge({ category, showIcon = true }: CategoryBadgeProps) {
  return (
    <span className="bg-base-700 text-gray-300 border border-base-500 px-2 py-0.5 rounded text-xs font-medium inline-flex items-center gap-1">
      {showIcon && <span>{CATEGORY_ICONS[category]}</span>}
      {CATEGORY_LABELS[category]}
    </span>
  )
}

interface HopBadgeProps {
  hopsRemaining: number
}

export function HopBadge({ hopsRemaining }: HopBadgeProps) {
  const color =
    hopsRemaining === 0
      ? 'bg-red-900/40 text-red-400 border-red-700/50'
      : hopsRemaining <= 2
      ? 'bg-orange-900/40 text-orange-400 border-orange-700/50'
      : 'bg-base-700 text-gray-300 border-base-500'

  return (
    <span className={`${color} border px-2 py-0.5 rounded text-xs font-mono`}>
      {hopsRemaining} hops
    </span>
  )
}
