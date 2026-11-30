import { useEffect, useRef, useState, type FormEvent } from 'react'
import type { User } from '@supabase/supabase-js'
import {
  ArrowLeft, ArrowRight, BarChart3, BookOpen, CheckCircle2, ChevronDown, ChevronRight,
  CircleHelp, Clock3, Flame, Gauge, Headphones, Home, Languages, LogOut, Menu, Mic2,
  PencilLine, Save, Settings2, Sparkles, Target, TrendingUp, UserRound,
  Volume2, VolumeX, WandSparkles, X,
} from 'lucide-react'
import { EvaluationPanel, Logo, Pill, SetupModal } from './components'
import { calculateMetrics, mergeQualitativeEvaluation, scoreResponse, type Evaluation, type QualitativeAnalysis } from './scoring'
import { callCoach } from './api'
import { plainLanguage } from './plainLanguage'
import { extemporeTopics } from './topics'
import type { Attempt, Message, Mode, Page, SessionConfig } from './types'
import { completePracticeSession, createPracticeSession, loadHistory, saveHistoryAttempt, saveHistoryMessage, type HistorySession } from './history'
import { supabase, supabaseConfigured } from './supabase'

const initialConfig: SessionConfig = {
  publicType: 'own', topic: '', duration: '2 minutes', prepMinutes: 10, speakingMinutes: 2,
  scenario: 'Placement interview', domain: 'Software engineering', level: 1,
}

const modeData = {
  public: { eyebrow: 'SPEAK TO A GROUP', title: 'Public Speaking', description: 'Put your ideas in order, hold attention, and speak with confidence.', icon: BookOpen, tone: 'purple' },
  interview: { eyebrow: 'ANSWER IN THE MOMENT', title: 'Interview & Conversation', description: 'Practise questions that change based on what you actually say.', icon: Headphones, tone: 'orange' },
  sayit: { eyebrow: 'FIND THE RIGHT WORDS', title: 'Help Me Say It', description: 'Start in Hindi, Hinglish, or English. Turn your thought into a clear answer.', icon: Languages, tone: 'green' },
} as const

const interviewQuestions: Record<string, string> = {
  'Placement interview': 'Tell me about yourself, beyond what is already on your résumé.',
  'HR interview': 'Tell me about a time you disagreed with someone on your team.',
  'Technical interview': 'Tell me about a technical project you are proud of. Which part did you handle yourself?',
  Networking: 'You have two minutes with someone whose work you admire. How would you introduce yourself?',
  'Casual conversation': 'What is something you have been genuinely excited about lately?',
  'Meet-and-greet': 'How would you introduce yourself to a new team made up of people from different departments?',
  'Difficult conversation': 'A teammate has missed two deadlines that affect your work. How would you raise it?',
}

const nowTime = () => new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })

function App() {
  const [page, setPage] = useState<Page>('home')
  const [user, setUser] = useState<User | null>(null)
  const [authLoading, setAuthLoading] = useState(supabaseConfigured)
  const [history, setHistory] = useState<HistorySession[]>([])
  const [historyLoading, setHistoryLoading] = useState(false)
  const [historyError, setHistoryError] = useState('')
  const [storageError, setStorageError] = useState('')
  const [mode, setMode] = useState<Mode | null>(null)
  const [config, setConfig] = useState(initialConfig)
  const [showSetup, setShowSetup] = useState(() => localStorage.getItem('pravaah-setup') !== 'done')
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [soundOn, setSoundOn] = useState(true)
  const [messages, setMessages] = useState<Message[]>([])
  const [input, setInput] = useState('')
  const [sessionStarted, setSessionStarted] = useState(false)
  const [questionAskedAt, setQuestionAskedAt] = useState<number | null>(null)
  const [evaluation, setEvaluation] = useState<Evaluation | null>(null)
  const [previousEvaluation, setPreviousEvaluation] = useState<Evaluation | undefined>()
  const [exerciseId, setExerciseId] = useState('')
  const [attemptNumber, setAttemptNumber] = useState(1)
  const [attempts, setAttempts] = useState<Attempt[]>(() => supabaseConfigured ? [] : JSON.parse(localStorage.getItem('pravaah-attempts') || '[]'))
  const [typing, setTyping] = useState(false)
  const [preparing, setPreparing] = useState(false)
  const [prepSeconds, setPrepSeconds] = useState(0)
  const [interviewTurn, setInterviewTurn] = useState(0)
  const [sayItComplete, setSayItComplete] = useState(false)
  const [sessionAnswers, setSessionAnswers] = useState<Array<{ text: string; delay: number | null }>>([])
  const [coachThinking, setCoachThinking] = useState(false)
  const [voiceLoading, setVoiceLoading] = useState(false)
  const [aiStatus, setAiStatus] = useState<'checking' | 'ready' | 'connected' | 'fallback'>('checking')
  const inputRef = useRef<HTMLTextAreaElement>(null)
  const chatEndRef = useRef<HTMLDivElement>(null)
  const coachAudioRef = useRef<HTMLAudioElement | null>(null)
  const ttsAbortRef = useRef<AbortController | null>(null)
  const audioCacheRef = useRef(new Map<string, string>())
  const voiceRunRef = useRef(0)
  const answerStartedAtRef = useRef<number | null>(null)
  const cloudSessionIdRef = useRef<string | null>(null)

  useEffect(() => {
    if (!supabaseConfigured) localStorage.setItem('pravaah-attempts', JSON.stringify(attempts))
  }, [attempts])

  useEffect(() => {
    if (!supabase) {
      setAuthLoading(false)
      return
    }
    supabase.auth.getSession().then(({ data }) => {
      setUser(data.session?.user || null)
      setAuthLoading(false)
    })
    const { data } = supabase.auth.onAuthStateChange((_event, session) => {
      setUser(session?.user || null)
      setAuthLoading(false)
    })
    return () => data.subscription.unsubscribe()
  }, [])

  useEffect(() => {
    if (!supabaseConfigured) return
    setAttempts([])
    setHistory([])
    setMessages([])
    setInput('')
    setConfig(initialConfig)
    setEvaluation(null)
    setPreviousEvaluation(undefined)
    setSessionStarted(false)
    setSessionAnswers([])
    setAttemptNumber(1)
    setExerciseId('')
    setInterviewTurn(0)
    setSayItComplete(false)
    setPreparing(false)
    setPrepSeconds(0)
    setQuestionAskedAt(null)
    setMode(null)
    setPage('home')
    answerStartedAtRef.current = null
    cloudSessionIdRef.current = null
    voiceRunRef.current += 1
    ttsAbortRef.current?.abort()
    coachAudioRef.current?.pause()
    window.speechSynthesis?.cancel()
    if (!user) return
    setHistoryLoading(true)
    setHistoryError('')
    loadHistory()
      .then(sessions => {
        setHistory(sessions)
        setAttempts(sessions.flatMap(session => session.attempts.map(attempt => ({
          id: attempt.clientAttemptId,
          transcript: attempt.transcript,
          evaluation: attempt.evaluation,
          createdAt: attempt.createdAt,
          mode: session.mode,
          exerciseId: session.exerciseKey,
          attemptNumber: attempt.attemptNumber,
        }))))
      })
      .catch(error => {
        console.error('Could not load account history:', error)
        setHistoryError('Your account history could not be loaded. Please try signing in again.')
      })
      .finally(() => setHistoryLoading(false))
  }, [user?.id])

  useEffect(() => {
    if (page !== 'history') return
    if (!supabaseConfigured || !user) {
      setHistory([])
      return
    }
    setHistoryLoading(true)
    setHistoryError('')
    loadHistory()
      .then(setHistory)
      .catch(error => {
        console.error('Could not load history:', error)
        setHistoryError('History could not be loaded. Check the Supabase setup and try again.')
      })
      .finally(() => setHistoryLoading(false))
  }, [page, user, attempts.length])

  useEffect(() => {
    fetch('/api/health').then(response => response.json()).then(data => setAiStatus(data.configured ? 'ready' : 'fallback')).catch(() => setAiStatus('fallback'))
  }, [])

  useEffect(() => {
    if (!preparing || prepSeconds <= 0) return
    const id = window.setInterval(() => setPrepSeconds(value => value - 1), 1000)
    return () => window.clearInterval(id)
  }, [preparing, prepSeconds])

  useEffect(() => {
    if (preparing && prepSeconds === 0) {
      setPreparing(false)
      beginConversation()
    }
  }, [prepSeconds, preparing])

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages, typing])

  useEffect(() => {
    return () => {
      voiceRunRef.current += 1
      ttsAbortRef.current?.abort()
      coachAudioRef.current?.pause()
      window.speechSynthesis?.cancel()
      audioCacheRef.current.forEach(url => URL.revokeObjectURL(url))
    }
  }, [])

  const closeSetup = () => {
    localStorage.setItem('pravaah-setup', 'done')
    setShowSetup(false)
  }

  const prepareNaturalVoice = async (text: string, runId: number) => {
    let audioUrl = audioCacheRef.current.get(text)
    if (!audioUrl) {
      const controller = new AbortController()
      ttsAbortRef.current = controller
      const response = await fetch('/api/speech', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text }),
        signal: controller.signal,
      })
      if (!response.ok) throw new Error('Natural voice is unavailable.')
      const blob = await response.blob()
      if (runId !== voiceRunRef.current) throw new Error('Voice request was replaced.')
      audioUrl = URL.createObjectURL(blob)
      audioCacheRef.current.set(text, audioUrl)
    }

    const audio = new Audio(audioUrl)
    audio.preload = 'auto'
    await new Promise<void>((resolve, reject) => {
      audio.onloadedmetadata = () => resolve()
      audio.onerror = () => reject(new Error('Voice audio could not be loaded.'))
      audio.load()
    })
    if (runId !== voiceRunRef.current) throw new Error('Voice request was replaced.')
    coachAudioRef.current?.pause()
    coachAudioRef.current = audio
    await audio.play()
    return audio
  }

  const addCoach = async (text: string) => {
    const id = Date.now()
    const messageTime = nowTime()
    const historySessionId = cloudSessionIdRef.current
    setQuestionAskedAt(null)
    answerStartedAtRef.current = null
    const runId = ++voiceRunRef.current
    ttsAbortRef.current?.abort()
    coachAudioRef.current?.pause()
    window.speechSynthesis?.cancel()
    setTyping(true)
    const words = text.split(' ')
    setMessages(prev => [...prev, { id, role: 'coach', text: '', time: messageTime }])
    saveHistoryMessage(historySessionId, { id, role: 'coach', text, time: messageTime }).catch(error => {
      console.error('Could not save coach message:', error)
      setStorageError('This conversation has not fully synced to cloud history yet.')
    })
    let wordDelay = 42
    let naturalAudio: HTMLAudioElement | null = null

    if (soundOn) {
      setVoiceLoading(true)
      try {
        naturalAudio = await prepareNaturalVoice(text, runId)
        if (Number.isFinite(naturalAudio.duration) && naturalAudio.duration > 0) {
          wordDelay = Math.max(70, Math.min(650, (naturalAudio.duration * 1000) / words.length))
        }
        naturalAudio.onended = () => {
          if (runId === voiceRunRef.current) setQuestionAskedAt(Date.now())
        }
      } catch (error) {
        if (runId === voiceRunRef.current && 'speechSynthesis' in window) {
          const utterance = new SpeechSynthesisUtterance(text)
          utterance.rate = 0.98
          utterance.pitch = 1
          utterance.onend = () => setQuestionAskedAt(Date.now())
          window.speechSynthesis.speak(utterance)
        }
      } finally {
        if (runId === voiceRunRef.current) setVoiceLoading(false)
      }
    }

    let index = 0
    const timer = window.setInterval(() => {
      index += 1
      setMessages(prev => prev.map(message => message.id === id ? { ...message, text: words.slice(0, index).join(' ') } : message))
      if (index >= words.length) {
        window.clearInterval(timer)
        setTyping(false)
        if (!naturalAudio && (!soundOn || !window.speechSynthesis?.speaking)) setQuestionAskedAt(Date.now())
      }
    }, wordDelay)
  }

  const stopCoachVoice = () => {
    voiceRunRef.current += 1
    ttsAbortRef.current?.abort()
    coachAudioRef.current?.pause()
    window.speechSynthesis?.cancel()
    setVoiceLoading(false)
    setQuestionAskedAt(Date.now())
    setSoundOn(false)
  }

  const selectMode = (selected: Mode) => {
    setMode(selected)
    setPage('practice')
    setMessages([])
    setSessionStarted(false)
    setEvaluation(null)
    setPreviousEvaluation(undefined)
    setAttemptNumber(1)
    setSayItComplete(false)
    cloudSessionIdRef.current = null
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  const randomTopic = () => {
    const current = config.topic
    let next = current
    while (next === current) next = extemporeTopics[Math.floor(Math.random() * extemporeTopics.length)]
    setConfig({ ...config, topic: next })
  }

  const beginSession = () => {
    if (mode === 'public' && !config.topic.trim()) {
      if (config.publicType === 'extempore') randomTopic()
      else return inputRef.current?.focus()
    }
    if (mode === 'public' && config.publicType === 'extempore' && config.prepMinutes > 0) {
      setPreparing(true)
      setPrepSeconds(config.prepMinutes * 60)
      return
    }
    beginConversation()
  }

  const beginConversation = async () => {
    setSessionStarted(true)
    setMessages([])
    setInput('')
    setInterviewTurn(0)
    setSayItComplete(false)
    setSessionAnswers([])
    const newExerciseId = `${Date.now()}-${mode}`
    setExerciseId(newExerciseId)
    setAttemptNumber(1)
    setPreviousEvaluation(undefined)
    try {
      cloudSessionIdRef.current = await createPracticeSession(newExerciseId, mode!, config)
      setStorageError('')
    } catch (error) {
      console.error('Could not create cloud session:', error)
      cloudSessionIdRef.current = null
      setStorageError('This session is only being saved on this device because cloud history is unavailable.')
    }
    if (mode === 'public') {
      window.setTimeout(() => addCoach(`Your topic is “${config.topic}”. Take a breath, then begin when you’re ready. I’m listening for your ideas, not your accent.`), 250)
      return
    }
    if (mode === 'sayit') {
      window.setTimeout(() => addCoach('Tell me what you want to communicate. Hindi, Hinglish, English — mix them naturally. I’ll help you shape it, then you’ll say it in your own words.'), 250)
      return
    }
    setCoachThinking(true)
    try {
      const result = await callCoach<{ reply: string }>({ action: 'initial_question', mode: 'interview', config, messages: [] })
      setAiStatus('connected')
      addCoach(result.reply)
    } catch {
      setAiStatus('fallback')
      addCoach(interviewQuestions[config.scenario] || interviewQuestions['Placement interview'])
    } finally {
      setCoachThinking(false)
    }
  }

  const updateInput = (value: string) => {
    if (value.trim() && answerStartedAtRef.current === null) answerStartedAtRef.current = Date.now()
    setInput(value)
  }

  const submitAnswer = async () => {
    const answer = input.trim()
    if (!answer || typing || coachThinking) return
    const userMessage: Message = { id: Date.now(), role: 'user', text: answer, time: nowTime() }
    const conversation = [...messages, userMessage]
    setMessages(conversation)
    saveHistoryMessage(cloudSessionIdRef.current, userMessage).catch(error => {
      console.error('Could not save user message:', error)
      setStorageError('This conversation has not fully synced to cloud history yet.')
    })
    const delay = questionAskedAt && answerStartedAtRef.current ? Math.max(0, (answerStartedAtRef.current - questionAskedAt) / 1000) : null
    const singleAnswerMetrics = calculateMetrics(answer, delay)

    if (singleAnswerMetrics.wordCount < 2) {
      setInput('')
      window.setTimeout(() => addCoach('I may have misheard that. Please say it again.'), 250)
      return
    }
    const accumulatedAnswers = [...sessionAnswers, { text: answer, delay }]
    setSessionAnswers(accumulatedAnswers)
    answerStartedAtRef.current = null

    if (mode === 'sayit' && interviewTurn === 0) {
      setInput('')
      setInterviewTurn(1)
      setCoachThinking(true)
      try {
        const result = await callCoach<{ reply: string }>({ action: 'say_it', mode, config, transcript: answer, messages: conversation })
        setAiStatus('connected')
        addCoach(result.reply)
      } catch {
        setAiStatus('fallback')
        addCoach('I couldn’t reach OpenAI, so I can’t give you a reliable language suggestion right now. Please restart Pravaah and try once more.')
      } finally {
        setCoachThinking(false)
      }
      return
    }

    if (mode === 'sayit' && interviewTurn >= 1) {
      setInput('')
      setCoachThinking(true)
      try {
        const result = await callCoach<{ reply: string }>({ action: 'say_it_complete', mode, config, transcript: answer, messages: conversation })
        setAiStatus('connected')
        addCoach(result.reply)
        setInterviewTurn(2)
        setSayItComplete(true)
        completePracticeSession(cloudSessionIdRef.current).catch(error => {
          console.error('Could not complete Help Me Say It session:', error)
          setStorageError('This conversation has not fully synced to cloud history yet.')
        })
      } catch {
        setAiStatus('fallback')
        addCoach('I couldn’t prepare the final version right now. Please send your message once more.')
      } finally {
        setCoachThinking(false)
      }
      return
    }

    if (mode === 'interview' && interviewTurn < 2) {
      setInput('')
      setInterviewTurn(turn => turn + 1)
      setCoachThinking(true)
      try {
        const result = await callCoach<{ reply: string }>({ action: 'follow_up', mode, config, transcript: answer, messages: conversation })
        setAiStatus('connected')
        addCoach(result.reply)
      } catch {
        setAiStatus('fallback')
        addCoach('I couldn’t reach OpenAI, so I can’t choose the next interview question from your answer. Please restart Pravaah and try again.')
      } finally {
        setCoachThinking(false)
      }
      return
    }

    const answersToEvaluate = mode === 'interview' ? accumulatedAnswers : [{ text: answer, delay }]
    const combinedTranscript = answersToEvaluate.map(item => item.text).join('\n\n')
    const capturedDelays = answersToEvaluate.map(item => item.delay).filter((value): value is number => value !== null)
    const averageDelay = capturedDelays.length ? capturedDelays.reduce((sum, value) => sum + value, 0) / capturedDelays.length : null
    const metrics = calculateMetrics(combinedTranscript, averageDelay)
    const baseResult = scoreResponse(combinedTranscript, metrics)
    let result = baseResult
    setCoachThinking(true)
    try {
      const response = await callCoach<{ analysis: QualitativeAnalysis }>({ action: 'analyse', mode: mode!, config, transcript: combinedTranscript, messages: conversation, objectiveMetrics: metrics })
      if (!response.analysis.canEvaluate) {
        setInput('')
        addCoach(response.analysis.reliabilityNote || 'I may have misheard that. Please say it again.')
        return
      }
      result = mergeQualitativeEvaluation(baseResult, response.analysis)
      setAiStatus('connected')
    } catch {
      setAiStatus('fallback')
      result = { ...baseResult, analysisNote: 'OpenAI could not review the meaning of your answers. The objective text counts and response time below were still calculated, but the written feedback is a local estimate.' }
    } finally {
      setCoachThinking(false)
    }
    const attempt: Attempt = { id: Date.now(), transcript: combinedTranscript, evaluation: result, createdAt: new Date().toISOString(), mode: mode!, exerciseId, attemptNumber }
    setAttempts(prev => [...prev, attempt])
    saveHistoryAttempt(cloudSessionIdRef.current, attempt).catch(error => {
      console.error('Could not save feedback report:', error)
      setStorageError('The latest feedback report has not synced to cloud history yet.')
    })
    setInput('')
    window.setTimeout(() => setEvaluation(result), 350)
  }

  const retry = () => {
    if (evaluation) setPreviousEvaluation(evaluation)
    setAttemptNumber(value => value + 1)
    setEvaluation(null)
    setSessionStarted(true)
    setMessages([])
    setSessionAnswers([])
    setInterviewTurn(0)
    window.setTimeout(() => {
      if (mode === 'public') addCoach(`Same topic, one focused change: ${evaluation?.retryGoal} When you’re ready, begin.`)
      else addCoach(`${interviewQuestions[config.scenario]} This time, remember your goal: ${evaluation?.retryGoal}`)
    }, 250)
  }

  const goHome = () => {
    setPage('home'); setMode(null); setSessionStarted(false); setEvaluation(null); setMessages([]); setPreviousEvaluation(undefined)
  }

  const viewProgress = () => {
    setPage('progress'); setMode(null); setSessionStarted(false); setEvaluation(null); setMessages([]); setPreviousEvaluation(undefined)
  }

  const todayAttempts = attempts.filter(a => new Date(a.createdAt).toDateString() === new Date().toDateString())
  const displayName = user?.user_metadata?.profile_name || ''
  const practiceDates = new Set(attempts.map(attempt => new Date(attempt.createdAt).toDateString()))
  const streakCursor = new Date()
  if (!practiceDates.has(streakCursor.toDateString())) streakCursor.setDate(streakCursor.getDate() - 1)
  let currentStreak = 0
  while (practiceDates.has(streakCursor.toDateString())) {
    currentStreak += 1
    streakCursor.setDate(streakCursor.getDate() - 1)
  }
  const weekStart = new Date()
  weekStart.setHours(0, 0, 0, 0)
  weekStart.setDate(weekStart.getDate() - ((weekStart.getDay() + 6) % 7))
  const streakDays = ['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((label, index) => {
    const date = new Date(weekStart)
    date.setDate(weekStart.getDate() + index)
    return { label, done: practiceDates.has(date.toDateString()) }
  })

  const signOut = async () => {
    if (!supabase) return
    const { error } = await supabase.auth.signOut()
    if (error) setStorageError(`Sign out failed: ${error.message}`)
  }

  if (authLoading) return <div className="app-loading"><Logo /><span>Opening your history…</span></div>
  if (supabaseConfigured && !user) return <AuthScreen />

  return <div className="app-shell">
    {showSetup && <SetupModal onDone={closeSetup} />}
    {storageError && <button className="storage-warning" onClick={() => setStorageError('')}><CircleHelp />{storageError}<span>Dismiss</span></button>}
    <aside className={`sidebar ${sidebarOpen ? 'open' : ''}`}>
      <button className="mobile-close" onClick={() => setSidebarOpen(false)}><X /></button>
      <Logo />
      <nav>
        <button className={page === 'home' ? 'active' : ''} onClick={goHome}><Home /> <span>Home</span></button>
        <button className={page === 'progress' ? 'active' : ''} onClick={() => { setPage('progress'); setMode(null); setSidebarOpen(false) }}><BarChart3 /> <span>Progress</span></button>
        <button className={page === 'history' ? 'active' : ''} onClick={() => { setPage('history'); setMode(null); setSidebarOpen(false) }}><Clock3 /> <span>History</span></button>
        <button className={page === 'profile' ? 'active' : ''} onClick={() => { setPage('profile'); setMode(null); setSidebarOpen(false) }}><UserRound /> <span>My profile</span></button>
      </nav>
      <div className="sidebar-bottom">
        <div className="streak-card"><div><Flame /><b>{currentStreak} day streak</b></div><p>{attempts.length ? 'Keep your flow going' : 'Complete a practice to begin'}</p><div className="streak-days">{streakDays.map((day,index)=><span className={day.done?'done':''} key={index}>{day.done?<CheckCircle2 size={17}/>:day.label}</span>)}</div></div>
        <button className="settings-link" onClick={() => setShowSetup(true)}><Settings2 /> Wispr Flow setup</button>
        {supabase&&<button className="sign-out-link" onClick={signOut}><LogOut /> Sign out</button>}
        <div className="profile-chip"><div className="avatar">{displayName ? displayName.slice(0, 2).toUpperCase() : '?'}</div><div><b>{displayName || 'Add your name'}</b><span>{supabaseConfigured ? user?.email : 'Local preview mode'}</span></div></div>
      </div>
    </aside>

    <main>
      <header className="topbar">
        <button className="menu-btn" onClick={() => setSidebarOpen(true)}><Menu /></button>
        <div className="mobile-logo"><Logo /></div>
        <div className="topbar-actions">
          <button className="icon-btn" aria-label="Help"><CircleHelp /></button>
          <button className="session-pill"><Flame /> {currentStreak} day streak</button>
        </div>
      </header>
      {page === 'home' && <HomePage onSelectMode={selectMode} attempts={todayAttempts.length} allAttempts={attempts} displayName={displayName} />}
      {page === 'practice' && mode && <PracticePage mode={mode} config={config} setConfig={setConfig} sessionStarted={sessionStarted} preparing={preparing} prepSeconds={prepSeconds} messages={messages} input={input} setInput={updateInput} inputRef={inputRef} chatEndRef={chatEndRef} typing={typing} coachThinking={coachThinking} voiceLoading={voiceLoading} aiStatus={aiStatus} soundOn={soundOn} setSoundOn={setSoundOn} stopCoachVoice={stopCoachVoice} onBack={goHome} onBegin={beginSession} onRandomTopic={randomTopic} onSubmit={submitAnswer} evaluation={evaluation} previousEvaluation={previousEvaluation} attemptNumber={attemptNumber} sayItComplete={sayItComplete} onRetry={retry} onCloseEvaluation={viewProgress} />}
      {page === 'progress' && <ProgressPage attempts={attempts} />}
      {page === 'history' && <HistoryPage sessions={history} loading={historyLoading} error={historyError} cloudEnabled={supabaseConfigured} localAttempts={attempts} />}
      {page === 'profile' && <ProfilePage user={user} attempts={attempts} onUserUpdated={setUser} />}
    </main>
  </div>
}

function AuthScreen() {
  const [sending, setSending] = useState(false)
  const [message, setMessage] = useState('')

  const signInWithGoogle = async () => {
    if (!supabase) return
    setSending(true)
    setMessage('')
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo: window.location.origin,
        queryParams: { prompt: 'select_account' },
      },
    })
    if (error) {
      setSending(false)
      setMessage(error.message)
    }
  }

  return <div className="auth-page">
    <section className="auth-card">
      <Logo />
      <Pill tone="green">PERMANENT HISTORY</Pill>
      <h1>Your practice, remembered.</h1>
      <p>Sign in to keep every conversation, retry, transcript, objective measure, and feedback report together across devices.</p>
      <button className="google-sign-in" disabled={sending} onClick={signInWithGoogle}><span aria-hidden="true">G</span>{sending ? 'Opening Google…' : 'Continue with Google'} <ArrowRight /></button>
      {message && <div className="auth-message">{message}</div>}
      <small><ShieldCheckIcon /> Your history is private to your account. Google only verifies who you are; Pravaah never receives your Google password.</small>
    </section>
  </div>
}

function ShieldCheckIcon() {
  return <span aria-hidden="true">✓</span>
}

function HistoryPage({ sessions, loading, error, cloudEnabled, localAttempts }: { sessions: HistorySession[]; loading: boolean; error: string; cloudEnabled: boolean; localAttempts: Attempt[] }) {
  const modeLabel: Record<Mode, string> = { public: 'Public speaking', interview: 'Interview & conversation', sayit: 'Help Me Say It' }
  const fallbackSessions: HistorySession[] = !cloudEnabled ? localAttempts.slice().reverse().map(attempt => ({
    id: String(attempt.id),
    exerciseKey: attempt.exerciseId || String(attempt.id),
    mode: attempt.mode,
    config: initialConfig,
    title: `${modeLabel[attempt.mode]} practice`,
    startedAt: attempt.createdAt,
    completedAt: attempt.createdAt,
    messages: [{ id: attempt.id, role: 'user', text: attempt.transcript, time: new Date(attempt.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) }],
    attempts: [{ id: String(attempt.id), clientAttemptId: attempt.id, attemptNumber: attempt.attemptNumber || 1, transcript: attempt.transcript, evaluation: attempt.evaluation, createdAt: attempt.createdAt }],
  })) : []
  const visibleSessions = cloudEnabled ? sessions : fallbackSessions

  return <div className="page-wrap history-page">
    <Pill tone="purple"><Clock3 size={13} /> YOUR HISTORY</Pill>
    <h1>Every conversation and report.</h1>
    <p className="lead">Open any session to revisit the full conversation, every retry, and every feedback report.</p>
    {!cloudEnabled && <div className="cloud-setup-note"><CircleHelp /><div><b>Cloud history is not connected yet.</b><p>Local attempts are shown below. Add the Supabase environment variables to keep history permanently across devices.</p></div></div>}
    {loading && <div className="history-state">Loading your complete history…</div>}
    {error && <div className="history-state error">{error}</div>}
    {!loading && !error && !visibleSessions.length && <div className="empty-history history-empty"><Clock3 /><b>No history yet</b><p>Your first completed practice conversation will appear here automatically.</p></div>}
    <div className="session-history-list">
      {visibleSessions.map((session, sessionIndex) => <details className="history-session" key={session.id} open={sessionIndex === 0}>
        <summary><div className={`history-mode ${session.mode}`}>{modeLabel[session.mode]}</div><div><h2>{session.title}</h2><span>{new Date(session.startedAt).toLocaleString([], { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })}</span></div><div className="history-counts"><b>{session.messages.length}</b><span>messages</span>{session.mode === 'sayit' ? <><b>Ready</b><span>message</span></> : <><b>{session.attempts.length}</b><span>reports</span></>}</div><ChevronDown /></summary>
        <div className="history-session-body">
          <section className="history-conversation"><div className="history-section-title"><span>FULL CONVERSATION</span><h3>What was said</h3></div>{session.messages.length ? <div className="history-messages">{session.messages.map(message => <div className={`history-message ${message.role}`} key={`${session.id}-${message.id}`}><span>{message.role === 'coach' ? 'Aara' : 'You'}</span><p>{message.text}</p><small>{message.time}</small></div>)}</div> : <p className="history-missing">This imported session predates conversation storage. Its transcript and feedback are preserved below.</p>}</section>
          <section className="history-reports">
            {session.mode === 'sayit'
              ? <><div className="history-section-title"><span>READY-TO-USE MESSAGE</span><h3>Conversation only</h3></div><div className="sayit-history-note"><WandSparkles /><div><b>No feedback report was created.</b><p>Help Me Say It shapes your message; it does not score or assess you. Your complete conversation is saved on the left.</p></div></div></>
              : <><div className="history-section-title"><span>FEEDBACK REPORTS</span><h3>Every attempt</h3></div>{session.attempts.map(attempt => <HistoryReport key={attempt.id} attempt={attempt} />)}</>}
          </section>
        </div>
      </details>)}
    </div>
  </div>
}

function HistoryReport({ attempt }: { attempt: HistorySession['attempts'][number] }) {
  const evaluation = attempt.evaluation
  const metrics = evaluation.metrics
  const corrections = evaluation.corrections || []
  return <details className="history-report" open={attempt.attemptNumber === 1}>
    <summary><div><Pill tone="green">ATTEMPT {attempt.attemptNumber}</Pill><b>{new Date(attempt.createdAt).toLocaleString([], { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</b></div><strong>{evaluation.overall}<small>/100</small></strong><ChevronDown /></summary>
    <div className="history-report-body">
      <div className="history-objective"><div><span>Time to respond</span><b>{metrics.responseDelaySeconds == null ? 'N/A' : `${metrics.responseDelaySeconds.toFixed(1)}s`}</b></div><div><span>Word count</span><b>{metrics.wordCount}</b></div><div><span>Filler frequency</span><b>{metrics.fillerRate}%</b></div><div><span>Repetition frequency</span><b>{metrics.repetitionRate ?? 0}%</b></div><div><span>Restart frequency</span><b>{metrics.sentenceRestartRate ?? 0}%</b></div></div>
      <div className="history-transcript"><span>RAW TRANSCRIPT</span><p>{attempt.transcript}</p></div>
      <div className="history-judgment"><div><span>Did best</span><b>{plainLanguage(evaluation.strongest)}</b></div><div><span>Main improvement</span><b>{plainLanguage(evaluation.weakness)}</b><p>{plainLanguage(evaluation.suggestion)}</p></div></div>
      <div className="history-dimensions">{Object.entries(evaluation.dimensions).map(([label, score]) => <div key={label}><span>{plainLanguage(label)}</span><i><b style={{ width: `${score}%` }}></b></i><strong>{score}</strong></div>)}</div>
      {corrections.length > 0 && <div className="history-corrections"><h4>Exact corrections</h4>{corrections.map((correction, index) => <div key={`${correction.area}-${index}`}><b>{plainLanguage(correction.area)}</b><blockquote>{correction.whereItHappened}</blockquote><p><strong>Improve it:</strong> {plainLanguage(correction.whatToChange)}</p><p><strong>Try saying:</strong> “{plainLanguage(correction.betterExample)}”</p></div>)}</div>}
      <div className="history-retry-goal"><Target /><div><span>MOST IMPORTANT NEXT STEP</span><b>{plainLanguage(evaluation.urgentCorrection?.area || evaluation.weakness)}</b><p>{plainLanguage(evaluation.retryGoal)}</p></div></div>
    </div>
  </details>
}

function HomePage({ onSelectMode, attempts, allAttempts, displayName }: { onSelectMode: (mode: Mode) => void; attempts: number; allAttempts: Attempt[]; displayName: string }) {
  const latest = allAttempts[allAttempts.length - 1]
  const recentScores = allAttempts.slice(-7).map(attempt => attempt.evaluation.overall)
  return <div className="home-page page-wrap">
    <section className="welcome-row">
      <div><Pill tone="green"><Sparkles size={13} /> TODAY’S PRACTICE</Pill><h1>{displayName ? `Welcome, ${displayName}.` : 'Welcome.'}<br /><span>What will you practise today?</span></h1></div>
      <div className="daily-stat"><div><span>Today</span><b>{attempts}<small> attempts</small></b></div><div><span>Daily goal</span><b>{Math.min(attempts, 3)}<small> / 3</small></b></div></div>
    </section>
    <section className="mode-grid">
      {(Object.entries(modeData) as [Mode, typeof modeData[Mode]][]).map(([key, item], index) => {
        const Icon = item.icon
        return <button key={key} className={`mode-card ${item.tone}`} onClick={() => onSelectMode(key)}>
          <div className="mode-top"><div className="mode-icon"><Icon /></div><span>0{index+1}</span></div>
          <div><small>{item.eyebrow}</small><h2>{item.title}</h2><p>{item.description}</p></div>
          <div className="card-link">Start practice <span><ArrowRight /></span></div>
        </button>
      })}
    </section>
    {latest ? <section className="focus-card">
      <div className="focus-title"><div className="target-icon"><Target /></div><div><Pill tone="orange">FROM YOUR LATEST ATTEMPT</Pill><h3>Your focus: {plainLanguage(latest.evaluation.urgentCorrection?.area || latest.evaluation.weakness)}</h3><p>{plainLanguage(latest.evaluation.retryGoal)}</p></div></div>
      <button className="secondary" onClick={() => onSelectMode(latest.mode === 'sayit' ? 'interview' : latest.mode)}>Practise now <ChevronRight /></button>
      {recentScores.length > 1 && <div className="mini-chart">{recentScores.map((score, index) => <span key={`${score}-${index}`} style={{height:`${Math.max(8, score)}%`}}></span>)}</div>}
    </section> : <section className="focus-card empty-focus">
      <div className="focus-title"><div className="target-icon"><Target /></div><div><Pill>NO PRACTICE DATA YET</Pill><h3>No focus has been chosen.</h3><p>Complete your first scored practice and Pravaah will use that result to choose a real focus for you.</p></div></div>
      <button className="secondary" onClick={() => onSelectMode('interview')}>Start first practice <ChevronRight /></button>
    </section>}
    <div className="principle"><Sparkles size={15} /><span>Pravaah evaluates your communication — never how “Indian” your accent sounds.</span></div>
  </div>
}

type PracticeProps = {
  mode: Mode; config: SessionConfig; setConfig: (c: SessionConfig) => void; sessionStarted: boolean; preparing: boolean; prepSeconds: number;
  messages: Message[]; input: string; setInput: (s:string)=>void; inputRef: React.RefObject<HTMLTextAreaElement | null>;
  chatEndRef: React.RefObject<HTMLDivElement | null>; typing:boolean; soundOn:boolean; setSoundOn:(v:boolean)=>void; stopCoachVoice:()=>void;
  coachThinking:boolean; voiceLoading:boolean; aiStatus:'checking'|'ready'|'connected'|'fallback';
  onBack:()=>void; onBegin:()=>void; onRandomTopic:()=>void; onSubmit:()=>void;
  evaluation: Evaluation | null; previousEvaluation?: Evaluation; attemptNumber: number; sayItComplete: boolean; onRetry:()=>void; onCloseEvaluation:()=>void;
}

function PracticePage(props: PracticeProps) {
  const { mode, config, setConfig } = props
  if (props.evaluation) return <div className="page-wrap evaluation-wrap"><button className="back-link" onClick={props.onBack}><ArrowLeft /> Home</button><EvaluationPanel evaluation={props.evaluation} previous={props.previousEvaluation} attemptNumber={props.attemptNumber} onRetry={props.onRetry} onClose={props.onCloseEvaluation} /></div>
  if (props.preparing) return <PreparationScreen config={config} seconds={props.prepSeconds} />
  return <div className="practice-page page-wrap">
    <div className="practice-header">
      <button className="back-link" onClick={props.onBack}><ArrowLeft /> Home</button>
      <div><Pill tone={modeData[mode].tone}>{modeData[mode].eyebrow}</Pill><h1>{modeData[mode].title}</h1></div>
      {props.sessionStarted && <div className="live-status"><i></i> Session in progress</div>}
    </div>
    {!props.sessionStarted ? <SessionSetup mode={mode} config={config} setConfig={setConfig} onBegin={props.onBegin} onRandomTopic={props.onRandomTopic} inputRef={props.inputRef} /> : <CoachRoom {...props} />}
  </div>
}

function SessionSetup({ mode, config, setConfig, onBegin, onRandomTopic, inputRef }: { mode: Mode; config: SessionConfig; setConfig:(c:SessionConfig)=>void; onBegin:()=>void; onRandomTopic:()=>void; inputRef: React.RefObject<HTMLTextAreaElement | null> }) {
  return <div className="setup-grid">
    <section className="session-form">
      {mode === 'public' && <>
        <label>Choose your format</label>
        <div className="segmented"><button className={config.publicType==='own'?'active':''} onClick={()=>setConfig({...config,publicType:'own'})}>Choose my topic</button><button className={config.publicType==='extempore'?'active':''} onClick={()=>setConfig({...config,publicType:'extempore'})}>Extempore</button></div>
        <label>Your topic</label>
        <div className="topic-input"><textarea ref={inputRef} value={config.topic} onChange={e=>setConfig({...config,topic:e.target.value})} placeholder="e.g. Why curiosity matters at work" />{config.publicType==='extempore'&&<button onClick={onRandomTopic}><Sparkles/> Random topic</button>}</div>
        {config.publicType==='own' ? <><label>Speaking duration</label><Select value={config.duration} values={['1 minute','2 minutes','3 minutes','5 minutes','No limit']} onChange={duration=>setConfig({...config,duration})}/></> : <div className="two-col"><div><label>Preparation time</label><Select value={`${config.prepMinutes} minutes`} values={['0 minutes','1 minute','5 minutes','10 minutes','15 minutes']} onChange={v=>setConfig({...config,prepMinutes:parseInt(v)})}/></div><div><label>Speaking time</label><Select value={`${config.speakingMinutes} minutes`} values={['1 minute','2 minutes','3 minutes','5 minutes']} onChange={v=>setConfig({...config,speakingMinutes:parseInt(v)})}/></div></div>}
      </>}
      {mode === 'interview' && <>
        <label>Practice scenario</label><div className="choice-grid">{['Placement interview','HR interview','Technical interview','Networking','Casual conversation','Meet-and-greet','Difficult conversation'].map(item=><button className={config.scenario===item?'active':''} onClick={()=>setConfig({...config,scenario:item})} key={item}>{item}</button>)}</div>
        <div className="two-col"><div><label>Domain</label><Select value={config.domain} values={['Software engineering','Consulting','Marketing','Finance','Product','Sales','Data science','General campus placements']} onChange={domain=>setConfig({...config,domain})}/></div><div><label>Difficulty</label><Select value={`Level ${config.level}`} values={['Level 1','Level 2','Level 3','Level 4']} onChange={v=>setConfig({...config,level:parseInt(v.replace('Level ',''))})}/></div></div>
        <div className="level-note"><Gauge /><div><b>Level {config.level}</b><p>{['','Normal interview questions.','Follow-up questions based on your answer.','Tests answers that are unclear or missing details.','A tough interview with disagreement and difficult questions.'][config.level]}</p></div></div>
      </>}
      {mode === 'sayit' && <div className="sayit-preview"><div className="language-cloud"><span>“Mujhe bolna hai…”</span><span>“How do I explain…”</span><span>“Main yeh kehna chahta hoon…”</span><span>“I want to say…”</span></div><h2>Start with the thought.<br />We’ll find the words together.</h2><p>You can speak naturally in Hindi, Hinglish, English, or a mix. The coach will suggest a clear version, then help you practise saying it in your own voice.</p><div className="not-translation"><WandSparkles /><span>This is guided practice, not just translation.</span></div></div>}
      <button className="primary begin" onClick={onBegin}><Mic2 /> {mode==='sayit'?'Start with my thought':'Begin session'} <ArrowRight /></button>
    </section>
    <aside className="session-aside"><div className="coach-orb"><div className="orb-face"><span></span><span></span><i></i></div></div><h3>Meet Aara, your AI coach</h3><p>She’ll listen to the full meaning — even when you switch languages — and respond to what you actually said.</p><div className="aside-points">{mode==='sayit'?<><span><CheckCircle2/> Meaning comes first</span><span><CheckCircle2/> Hindi and Hinglish welcome</span><span><CheckCircle2/> No scores or feedback reports</span></>:<><span><CheckCircle2/> Raw speech, not accent</span><span><CheckCircle2/> One useful change at a time</span><span><CheckCircle2/> Retry and compare</span></>}</div></aside>
  </div>
}

function Select({value,values,onChange}:{value:string;values:string[];onChange:(v:string)=>void}) { return <div className="select-wrap"><select value={value} onChange={e=>onChange(e.target.value)}>{values.map(v=><option key={v}>{v}</option>)}</select><ChevronDown /></div> }

function CoachRoom(props: PracticeProps) {
  return <div className="coach-room">
    <section className="chat-panel">
      <div className="chat-head"><div><div className="mini-orb"><span></span><span></span></div><div><b>Aara</b><span>{props.voiceLoading?'Preparing natural voice…':`AI coach · ${props.aiStatus==='connected'?'OpenAI connected':props.aiStatus==='ready'?'OpenAI ready':props.aiStatus==='fallback'?'OpenAI unavailable':'Checking OpenAI…'} · AI-generated voice`}</span></div></div><button className="icon-btn" onClick={()=>props.soundOn?props.stopCoachVoice():props.setSoundOn(true)}>{props.soundOn?<Volume2/>:<VolumeX/>}</button></div>
      <div className="messages">
        <div className="session-context"><Sparkles size={14}/><span>{props.mode==='public'?props.config.topic:props.mode==='interview'?`${props.config.scenario} · ${props.config.domain} · Level ${props.config.level}`:'Hindi · Hinglish · English'}</span></div>
        {props.messages.map(message=><div className={`message ${message.role}`} key={message.id}>{message.role==='coach'&&<div className="message-avatar"><Sparkles/></div>}<div className="bubble"><p>{message.text}{props.typing&&message===props.messages[props.messages.length-1]&&<i className="typing-cursor"></i>}</p><small>{message.time}{message.role==='coach'&&props.soundOn&&<><Volume2 size={12}/> Speaking</>}</small></div></div>)}
        {props.coachThinking&&<div className="message coach"><div className="message-avatar"><Sparkles/></div><div className="thinking-bubble"><i></i><i></i><i></i><span>Aara is thinking about what you said…</span></div></div>}
        <div ref={props.chatEndRef}></div>
      </div>
      {props.sayItComplete?<div className="sayit-complete"><CheckCircle2/><div><b>Your message is ready.</b><p>This conversation is saved in History. Help Me Say It does not score or evaluate you.</p></div><button className="secondary" onClick={props.onBack}>Back home</button><button className="primary" onClick={props.onBegin}>Shape another thought <ArrowRight/></button></div>:<div className="composer">
        <textarea ref={props.inputRef} value={props.input} onChange={e=>props.setInput(e.target.value)} onKeyDown={e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.nativeEvent.isComposing){e.preventDefault();props.onSubmit()}}} placeholder="Use Wispr Flow or type your answer here…" />
        <div className="composer-bottom"><span>{props.input.trim()?`${props.input.trim().split(/\s+/).length} words · Enter to send`:'Enter to send · Shift+Enter for a new line'}</span><div><button className="send-btn" disabled={!props.input.trim()||props.typing||props.coachThinking} onClick={props.onSubmit}>{props.coachThinking?'Thinking…':'Send'} <ArrowRight/></button></div></div>
      </div>}
      {!props.sayItComplete&&<div className="wispr-reminder"><Settings2 size={14}/> Use <b>Auto Cleanup: None</b> and <b>Mute all audio while dictating</b>. <button>Setup guide</button></div>}
    </section>
    <aside className="live-coaching">{props.mode==='sayit'?<><Pill tone="purple"><WandSparkles size={13}/> MESSAGE BUILDER</Pill><h3>Find the right words.</h3><p>Start with your meaning. Aara will help you turn it into a message that sounds like you.</p><div className="capture-list"><span><CheckCircle2/> Your meaning stays intact</span><span><CheckCircle2/> One ready-to-use version</span><span><CheckCircle2/> No score</span><span><CheckCircle2/> No feedback report</span></div><div className="accent-card"><WandSparkles/><p><b>This is not an assessment.</b><br/>The finished conversation is saved so you can reuse your message later.</p></div></>:<><Pill tone="green"><span className="pulse-dot"></span> LIVE SESSION</Pill><h3>Speak naturally.</h3><p>Finish your thought first. We’ll review it after the session.</p><div className="capture-list"><span><CheckCircle2/> Time to first response captured</span><span><CheckCircle2/> Fillers counted from text</span><span><CheckCircle2/> Repetitions counted from text</span><span><CheckCircle2/> Restart markers counted from text</span></div><div className="accent-card"><div>🇮🇳</div><p><b>Your accent belongs here.</b><br/>We only look at how easy you are to understand and how well your ideas come across.</p></div></>}</aside>
  </div>
}

function PreparationScreen({config,seconds}:{config:SessionConfig;seconds:number}) {
  const min=Math.floor(seconds/60).toString().padStart(2,'0'), sec=(seconds%60).toString().padStart(2,'0')
  return <div className="prep-screen page-wrap"><Pill tone="purple">EXTEMPORE PREPARATION</Pill><p>Your topic is</p><h1>“{config.topic}”</h1><div className="prep-timer">{min}:{sec}</div><div className="prep-prompt"><b>Build a simple path</b><span><i>1</i> Your main point</span><span><i>2</i> One reason or example</span><span><i>3</i> A clear closing thought</span></div><p className="muted">Practice will begin when preparation time ends.</p></div>
}

function ProgressPage({attempts}:{attempts:Attempt[]}) {
  const avg=attempts.length?Math.round(attempts.reduce((s,a)=>s+a.evaluation.overall,0)/attempts.length):0
  const improvement=attempts.length>1?attempts[attempts.length-1].evaluation.overall-attempts[0].evaluation.overall:0
  const latest=attempts[attempts.length-1]
  const latestRetryChain=latest?.exerciseId ? attempts.filter(attempt=>attempt.exerciseId===latest.exerciseId) : []
  const firstInChain=latestRetryChain[0]
  const retryMetricRows=latestRetryChain.length>1&&firstInChain&&latest ? [
    {label:'Filler frequency',first:`${firstInChain.evaluation.metrics.fillerRate}%`,latest:`${latest.evaluation.metrics.fillerRate}%`},
    {label:'Repetition frequency',first:`${firstInChain.evaluation.metrics.repetitionRate??0}%`,latest:`${latest.evaluation.metrics.repetitionRate??0}%`},
    {label:'Time to respond',first:firstInChain.evaluation.metrics.responseDelaySeconds==null?'N/A':`${firstInChain.evaluation.metrics.responseDelaySeconds.toFixed(1)}s`,latest:latest.evaluation.metrics.responseDelaySeconds==null?'N/A':`${latest.evaluation.metrics.responseDelaySeconds.toFixed(1)}s`},
    {label:'Word count',first:String(firstInChain.evaluation.metrics.wordCount),latest:String(latest.evaluation.metrics.wordCount)},
    {label:'Sentence restarts',first:`${firstInChain.evaluation.metrics.sentenceRestartRate??0}%`,latest:`${latest.evaluation.metrics.sentenceRestartRate??0}%`},
  ]:[]
  const modeLabel:Record<Mode,string>={public:'Public speaking',interview:'Mock interview',sayit:'Help Me Say It'}
  return <div className="page-wrap progress-page"><Pill tone="green"><TrendingUp size={13}/> YOUR PROGRESS</Pill><h1>Small practice. Real change.</h1><p className="lead">Pravaah learns more about your speaking after every attempt.</p>
    <div className="progress-stats"><div><span>Total attempts</span><b>{attempts.length}</b><em>Every saved response</em></div><div><span>Average score</span><b>{avg || '—'}<small>{avg?'/100':''}</small></b><em>{attempts.length?'Across every saved attempt':'Complete a session to begin'}</em></div><div><span>Overall improvement</span><b>{attempts.length>1?`${improvement>=0?'+':''}${improvement}`:'—'}<small>{attempts.length>1?' pts':''}</small></b><em>{attempts.length>1?'First attempt → latest attempt':'Complete two attempts to compare'}</em></div></div>
    {retryMetricRows.length>0&&<section className="retry-comparison"><div className="section-head"><div><span>LATEST RETRY</span><h3>Attempt 1 compared with attempt {latestRetryChain.length}</h3></div><Pill tone="green">Same exercise</Pill></div><div className="retry-compare-grid">{retryMetricRows.map(row=><div key={row.label}><span>{row.label}</span><p><b>{row.first}</b><ArrowRight/><strong>{row.latest}</strong></p></div>)}</div></section>}
    <div className="progress-layout"><section className="chart-card"><div className="section-head"><div><span>SPEAKING SCORE</span><h3>Every attempt</h3></div>{attempts.length>1&&<Pill tone={improvement>=0?'green':'orange'}>{improvement>=0?'+':''}{improvement} points overall</Pill>}</div>
      {attempts.length?<div className="attempt-chart"><div className="chart-scale"><span>100</span><span>75</span><span>50</span><span>25</span><span>0</span></div><div className="attempt-bars">{attempts.map((attempt,index)=><div className="attempt-bar-wrap" key={attempt.id} title={`Attempt ${index+1}: ${attempt.evaluation.overall}/100`}><div className="attempt-score">{attempt.evaluation.overall}</div><div className="attempt-bar-track"><i style={{height:`${attempt.evaluation.overall}%`}}></i></div><span>A{index+1}</span></div>)}</div></div>:<div className="empty-progress"><BarChart3/><b>Your progress will appear here</b><p>Complete your first practice attempt to create a baseline.</p></div>}
    </section>
      <section className="profile-patterns"><div className="section-head"><div><span>CURRENT FOCUS</span><h3>What your latest attempt shows</h3></div></div>{latest?<><div className="pattern good"><TrendingUp/><div><b>You did best: {plainLanguage(latest.evaluation.strongest)}</b><p>This is the strongest part of your speaking right now.</p></div></div><div className="pattern watch"><Target/><div><b>Change first: {plainLanguage(latest.evaluation.urgentCorrection?.area||latest.evaluation.weakness)}</b><p>{plainLanguage(latest.evaluation.urgentCorrection?.reason||latest.evaluation.suggestion)}</p></div></div><div className="pattern watch"><Gauge/><div><b>Next goal</b><p>{plainLanguage(latest.evaluation.retryGoal)}</p></div></div></>:<div className="empty-pattern">Complete an attempt to get a focus chosen for you.</div>}</section></div>
    <section className="attempt-history"><div className="section-head"><div><span>ATTEMPT HISTORY</span><h3>Compare every practice session</h3></div><Pill>{attempts.length} total</Pill></div>{attempts.length?<div className="history-list">{[...attempts].reverse().map((attempt,reverseIndex)=>{const index=attempts.length-1-reverseIndex;const previous=index>0?attempts[index-1]:undefined;const delta=previous?attempt.evaluation.overall-previous.evaluation.overall:null;return <div className="history-row" key={attempt.id}><div className="history-attempt"><span>A{index+1}</span><div><b>{modeLabel[attempt.mode]}</b><small>{new Date(attempt.createdAt).toLocaleString([], {day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'})}</small></div></div><div className="history-metric"><small>Score</small><b>{attempt.evaluation.overall}</b>{delta!==null&&<em className={delta>=0?'up':'down'}>{delta>=0?'+':''}{delta}</em>}</div><div className="history-metric"><small>Response</small><b>{attempt.evaluation.metrics.responseDelaySeconds==null?'N/A':`${attempt.evaluation.metrics.responseDelaySeconds.toFixed(1)}s`}</b></div><div className="history-metric"><small>Filler words</small><b>{attempt.evaluation.metrics.fillerCount}</b></div><div className="history-focus"><small>Change first</small><b>{plainLanguage(attempt.evaluation.urgentCorrection?.area||attempt.evaluation.weakness)}</b></div></div>})}</div>:<div className="empty-history">No attempts yet. Your completed sessions will be saved here automatically.</div>}</section>
    {latest&&<section className="tomorrow-card"><div><Pill tone="orange">NEXT FOCUS</Pill><h2>{plainLanguage(latest.evaluation.urgentCorrection?.buttonLabel||latest.evaluation.weakness)}</h2><p>{plainLanguage(latest.evaluation.retryGoal)}</p></div><button className="primary">Use this next time <ArrowRight/></button></section>}
  </div>
}

function ProfilePage({ user, attempts, onUserUpdated }: { user: User | null; attempts: Attempt[]; onUserUpdated: (updatedUser: User) => void }) {
  const [editing, setEditing] = useState(false)
  const [saving, setSaving] = useState(false)
  const [saveMessage, setSaveMessage] = useState('')
  const [profile, setProfile] = useState({ name: '', role: '', goal: '', language: '' })
  const displayName = user?.user_metadata?.profile_name || ''
  const dimensionLabels = Array.from(new Set(attempts.flatMap(attempt => Object.keys(attempt.evaluation.dimensions))))
  const dimensions = dimensionLabels.map(label => [label, Math.round(attempts.reduce((sum, attempt) => sum + (attempt.evaluation.dimensions[label] || 0), 0) / attempts.length)] as const)
  const latest = attempts[attempts.length - 1]
  const level = attempts.length ? (attempts.length >= 12 ? 3 : attempts.length >= 5 ? 2 : 1) : null

  useEffect(() => {
    setProfile({
      name: user?.user_metadata?.profile_name || '',
      role: user?.user_metadata?.role || '',
      goal: user?.user_metadata?.speaking_goal || '',
      language: user?.user_metadata?.preferred_language || '',
    })
    setEditing(false)
    setSaveMessage('')
  }, [user?.id, user?.user_metadata?.profile_name, user?.user_metadata?.role, user?.user_metadata?.speaking_goal, user?.user_metadata?.preferred_language])

  const saveProfile = async (event: FormEvent) => {
    event.preventDefault()
    if (!supabase || !user) return
    setSaving(true)
    setSaveMessage('')
    const cleaned = {
      name: profile.name.trim(),
      role: profile.role.trim(),
      goal: profile.goal.trim(),
      language: profile.language,
    }
    const { data, error } = await supabase.auth.updateUser({
      data: {
        profile_name: cleaned.name,
        role: cleaned.role,
        speaking_goal: cleaned.goal,
        preferred_language: cleaned.language,
      },
    })
    setSaving(false)
    if (error || !data.user) {
      setSaveMessage(error?.message || 'Profile could not be saved. Please try again.')
      return
    }
    setProfile(cleaned)
    onUserUpdated(data.user)
    setEditing(false)
    setSaveMessage('Profile saved.')
  }

  const cancelEdit = () => {
    setProfile({
      name: user?.user_metadata?.profile_name || '',
      role: user?.user_metadata?.role || '',
      goal: user?.user_metadata?.speaking_goal || '',
      language: user?.user_metadata?.preferred_language || '',
    })
    setEditing(false)
    setSaveMessage('')
  }

  return <div className="page-wrap profile-page">
    <Pill tone="purple"><UserRound size={13}/> YOUR SPEAKING PROFILE</Pill>
    <h1>Your profile and progress.</h1>
    <p className="lead">Your personal details and practice data are private to {user?.email || 'this device'}.</p>
    <div className="profile-board">
      <div className="profile-intro"><div className="big-avatar">{displayName ? displayName.slice(0,2).toUpperCase() : '?'}</div><div><h2>{displayName || 'Name not added'}</h2><p>{user?.user_metadata?.role || user?.email || 'No details added'}</p><div>{level ? <Pill tone="green">Level {level} · Building flow</Pill> : <Pill>NO PRACTICE DATA</Pill>}<Pill>{attempts.length} {attempts.length===1?'attempt':'attempts'}</Pill></div></div></div>
      <div className="skill-map"><h3>Your average scores</h3>{dimensions.length?dimensions.map(([label,value])=><div className="skill-row" key={label}><span>{plainLanguage(label)}</span><div><i style={{width:`${value}%`}}></i></div><b>{value}</b></div>):<div className="empty-pattern">No scores yet. Complete your first scored practice to build this section.</div>}</div>
    </div>
    <section className="profile-editor">
      <div className="profile-editor-head"><div><span>PERSONAL DETAILS</span><h2>About you</h2><p>These details help Pravaah keep your practice relevant. Empty fields stay empty.</p></div>{!editing&&<button className="secondary" onClick={()=>setEditing(true)}><PencilLine/> Edit profile</button>}</div>
      <form onSubmit={saveProfile}>
        <label><span>Name</span><input disabled={!editing} value={profile.name} onChange={event=>setProfile({...profile,name:event.target.value})} placeholder={editing?'Add your name':''}/></label>
        <label><span>Role or field</span><input disabled={!editing} value={profile.role} onChange={event=>setProfile({...profile,role:event.target.value})} placeholder={editing?'e.g. Student, product manager':''}/></label>
        <label className="profile-goal"><span>Main speaking goal</span><textarea disabled={!editing} value={profile.goal} onChange={event=>setProfile({...profile,goal:event.target.value})} placeholder={editing?'What would you like to become better at?':''}/></label>
        <label><span>Preferred language</span><select disabled={!editing} value={profile.language} onChange={event=>setProfile({...profile,language:event.target.value})}><option value="">Not selected</option><option>English</option><option>Hindi</option><option>Hinglish</option><option>English and Hindi</option></select></label>
        <label><span>Email</span><input disabled value={user?.email || ''}/></label>
        {editing&&<div className="profile-form-actions"><button type="button" className="secondary" onClick={cancelEdit}>Cancel</button><button type="submit" className="primary" disabled={saving}><Save/>{saving?'Saving…':'Save profile'}</button></div>}
        {saveMessage&&<p className={`profile-save-message ${saveMessage==='Profile saved.'?'success':'error'}`}>{saveMessage}</p>}
      </form>
    </section>
    <div className={`profile-note ${latest?'':'empty'}`}><Sparkles/><div><b>{latest?'Your current focus':'No current focus yet'}</b><p>{latest?plainLanguage(latest.evaluation.retryGoal):'Complete your first scored practice before Pravaah adds a focus or recommendation.'}</p></div></div>
  </div>
}

export default App
