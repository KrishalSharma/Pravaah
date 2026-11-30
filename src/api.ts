import type { Message, Mode, SessionConfig } from './types'
import type { ObjectiveMetrics, QualitativeAnalysis } from './scoring'

type CoachAction = 'initial_question' | 'follow_up' | 'say_it' | 'say_it_complete' | 'analyse'

type CoachRequest = {
  action: CoachAction
  mode: Mode
  config: SessionConfig
  transcript?: string
  messages?: Message[]
  objectiveMetrics?: ObjectiveMetrics
}

export async function callCoach<T extends { reply?: string; analysis?: QualitativeAnalysis }>(payload: CoachRequest): Promise<T> {
  const response = await fetch('/api/coach', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  })
  const data = await response.json().catch(() => ({}))
  if (!response.ok) throw new Error(data.error || 'Aara is unavailable right now.')
  return data as T
}
