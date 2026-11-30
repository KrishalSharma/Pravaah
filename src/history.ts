import type { Evaluation } from './scoring'
import type { Attempt, Message, Mode, SessionConfig } from './types'
import { supabase } from './supabase'

export type HistoryAttempt = {
  id: string
  clientAttemptId: number
  attemptNumber: number
  transcript: string
  evaluation: Evaluation
  createdAt: string
}

export type HistorySession = {
  id: string
  exerciseKey: string
  mode: Mode
  config: SessionConfig
  title: string
  startedAt: string
  completedAt: string | null
  messages: Message[]
  attempts: HistoryAttempt[]
}

async function currentUserId() {
  if (!supabase) return null
  const { data } = await supabase.auth.getUser()
  return data.user?.id || null
}

export async function createPracticeSession(exerciseKey: string, mode: Mode, config: SessionConfig) {
  if (!supabase) return null
  const userId = await currentUserId()
  if (!userId) return null
  const title = mode === 'public'
    ? config.topic || 'Public speaking practice'
    : mode === 'interview'
      ? `${config.scenario} · ${config.domain}`
      : 'Help Me Say It'
  const { data, error } = await supabase
    .from('practice_sessions')
    .insert({ user_id: userId, exercise_key: exerciseKey, mode, config, title })
    .select('id')
    .single()
  if (error) throw error
  return data.id as string
}

export async function saveHistoryMessage(sessionId: string | null, message: Message) {
  if (!supabase || !sessionId) return
  const userId = await currentUserId()
  if (!userId) return
  const { error } = await supabase.from('practice_messages').insert({
    session_id: sessionId,
    user_id: userId,
    client_message_id: message.id,
    role: message.role,
    content: message.text,
    displayed_time: message.time,
  })
  if (error && error.code !== '23505') throw error
}

export async function saveHistoryAttempt(sessionId: string | null, attempt: Attempt) {
  if (!supabase || !sessionId) return
  const userId = await currentUserId()
  if (!userId) return
  const { error } = await supabase.from('practice_attempts').insert({
    session_id: sessionId,
    user_id: userId,
    client_attempt_id: attempt.id,
    attempt_number: attempt.attemptNumber || 1,
    transcript: attempt.transcript,
    objective_metrics: attempt.evaluation.metrics,
    feedback_report: attempt.evaluation,
    overall_score: attempt.evaluation.overall,
    created_at: attempt.createdAt,
  })
  if (error && error.code !== '23505') throw error
  await supabase.from('practice_sessions').update({ completed_at: attempt.createdAt }).eq('id', sessionId)
}

export async function completePracticeSession(sessionId: string | null) {
  if (!supabase || !sessionId) return
  const { error } = await supabase.from('practice_sessions').update({ completed_at: new Date().toISOString() }).eq('id', sessionId)
  if (error) throw error
}

export async function loadHistory(): Promise<HistorySession[]> {
  if (!supabase) return []
  const userId = await currentUserId()
  if (!userId) return []
  const { data: sessions, error: sessionError } = await supabase
    .from('practice_sessions')
    .select('id, exercise_key, mode, config, title, started_at, completed_at')
    .eq('user_id', userId)
    .not('title', 'like', 'Imported %')
    .order('started_at', { ascending: false })
  if (sessionError) throw sessionError
  if (!sessions?.length) return []
  const sessionIds = sessions.map(session => session.id)
  const [{ data: messages, error: messageError }, { data: attempts, error: attemptError }] = await Promise.all([
    supabase.from('practice_messages').select('id, session_id, client_message_id, role, content, displayed_time, created_at').in('session_id', sessionIds).order('created_at'),
    supabase.from('practice_attempts').select('id, session_id, client_attempt_id, attempt_number, transcript, feedback_report, created_at').in('session_id', sessionIds).order('attempt_number'),
  ])
  if (messageError) throw messageError
  if (attemptError) throw attemptError
  return sessions.map(session => ({
    id: session.id,
    exerciseKey: session.exercise_key,
    mode: session.mode as Mode,
    config: session.config as SessionConfig,
    title: session.title,
    startedAt: session.started_at,
    completedAt: session.completed_at,
    messages: (messages || []).filter(message => message.session_id === session.id).map(message => ({
      id: Number(message.client_message_id || message.id),
      role: message.role as Message['role'],
      text: message.content,
      time: message.displayed_time || new Date(message.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    })),
    attempts: (attempts || []).filter(attempt => attempt.session_id === session.id).map(attempt => ({
      id: attempt.id,
      clientAttemptId: Number(attempt.client_attempt_id),
      attemptNumber: attempt.attempt_number,
      transcript: attempt.transcript,
      evaluation: attempt.feedback_report as Evaluation,
      createdAt: attempt.created_at,
    })),
  }))
}
