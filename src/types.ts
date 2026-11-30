import type { Evaluation } from './scoring'

export type Mode = 'public' | 'interview' | 'sayit'
export type Page = 'home' | 'practice' | 'progress' | 'history' | 'profile'
export type Message = { id: number; role: 'coach' | 'user'; text: string; time: string }
export type Attempt = {
  id: number
  transcript: string
  evaluation: Evaluation
  createdAt: string
  mode: Mode
  exerciseId?: string
  attemptNumber?: number
}

export type SessionConfig = {
  publicType: 'own' | 'extempore'
  topic: string
  duration: string
  prepMinutes: number
  speakingMinutes: number
  scenario: string
  domain: string
  level: number
}
