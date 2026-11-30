import {
  ArrowLeft, ArrowRight, BarChart3, BookOpen, Check, ChevronRight, CircleHelp, Clock3,
  Flame, Gauge, Headphones, Home, Languages, Mic2, Pause, Play, RotateCcw, Settings2,
  ShieldCheck, Sparkles, Square, Target, TrendingUp, UserRound, Volume2, VolumeX, WandSparkles,
} from 'lucide-react'
import type { ReactNode } from 'react'
import type { Evaluation } from './scoring'
import { plainLanguage } from './plainLanguage'

export const icons = { ArrowLeft, ArrowRight, BarChart3, BookOpen, Check, ChevronRight, CircleHelp, Clock3, Flame, Gauge, Headphones, Home, Languages, Mic2, Pause, Play, RotateCcw, Settings2, ShieldCheck, Sparkles, Square, Target, TrendingUp, UserRound, Volume2, VolumeX, WandSparkles }

export function Logo({ compact = false }: { compact?: boolean }) {
  return <div className="logo-wrap">
    <div className="logo-mark"><span></span><span></span><span></span></div>
    {!compact && <div><div className="logo-word">pravaah</div><div className="logo-sub">SPEAK • FLOW • GROW</div></div>}
  </div>
}

export function Pill({ children, tone = 'neutral' }: { children: ReactNode; tone?: 'neutral' | 'green' | 'orange' | 'purple' }) {
  return <span className={`pill ${tone}`}>{children}</span>
}

export function SetupModal({ onDone }: { onDone: () => void }) {
  return <div className="modal-backdrop">
    <div className="setup-modal">
      <div className="setup-art">
        <Logo />
        <div className="sound-orbit"><div className="orbit-dot"></div><Mic2 size={34} /></div>
        <p>Your words. Your voice.<br />More confident every day.</p>
      </div>
      <div className="setup-content">
        <Pill tone="green">ONE-TIME SETUP</Pill>
        <h2>Let’s hear the real you.</h2>
        <p className="muted">Before your first session, change these two settings in Wispr Flow. This lets Pravaah review your real speech without recording the coach’s voice.</p>
        <div className="setup-step">
          <div className="step-number">1</div>
          <div><b>Turn off Auto Cleanup</b><p>Open <strong>Wispr Flow → Style → Auto Cleanup</strong>, then select <strong>None</strong>. This keeps filler words, repeated words, mistakes and corrections in the written version of your speech.</p></div>
        </div>
        <div className="setup-step">
          <div className="step-number">2</div>
          <div><b>Mute other audio while speaking</b><p>Open <strong>Wispr Flow → Settings → System → Sound</strong>, then turn on <strong>Mute all audio while dictating</strong>. This stops Aara’s voice from appearing as part of your answer.</p></div>
        </div>
        <div className="privacy-note"><ShieldCheck size={18} /><span>Your accent is never scored. We evaluate how clearly your meaning comes through.</span></div>
        <button className="primary full" onClick={onDone}>I’ve set up Wispr Flow <ArrowRight size={18} /></button>
        <button className="text-btn" onClick={onDone}>I’ll do this later</button>
      </div>
    </div>
  </div>
}

export function ScoreRing({ score, size = 'large' }: { score: number; size?: 'large' | 'small' }) {
  const deg = score * 3.6
  return <div className={`score-ring ${size}`} style={{ background: `conic-gradient(var(--lime) ${deg}deg, var(--line) 0deg)` }}>
    <div><strong>{score}</strong><span>/100</span></div>
  </div>
}

function MetricCard({ label, value, detail, meter, previousValue, delta, deltaStatus = 'neutral', unavailable = false, tone = 'lime' }: {
  label: string
  value: string
  detail: string
  meter: number
  previousValue?: string
  delta?: string
  deltaStatus?: 'better' | 'worse' | 'neutral'
  unavailable?: boolean
  tone?: 'lime' | 'purple' | 'orange'
}) {
  return <div className={`objective-metric ${unavailable ? 'unavailable' : ''}`}>
    <div className="metric-label"><span>{label}</span>{previousValue && <em>{previousValue} → now</em>}</div>
    <div className="metric-value"><b>{value}</b>{delta && <small className={deltaStatus}>{delta}</small>}</div>
    <div className="metric-meter"><i className={tone} style={{ width: `${Math.max(0, Math.min(100, meter))}%` }}></i></div>
    <p>{detail}</p>
  </div>
}

export function EvaluationPanel({ evaluation, previous, attemptNumber = 1, onRetry, onClose }: { evaluation: Evaluation; previous?: Evaluation; attemptNumber?: number; onRetry: () => void; onClose: () => void }) {
  const metrics = evaluation.metrics
  const oldMetrics = previous?.metrics
  const repetitionRate = metrics.repetitionRate ?? (metrics.wordCount ? Number(((metrics.repetitions / metrics.wordCount) * 100).toFixed(1)) : 0)
  const restartRate = metrics.sentenceRestartRate ?? (metrics.wordCount ? Number(((metrics.sentenceRestarts / metrics.wordCount) * 100).toFixed(1)) : 0)
  const oldRepetitionRate = oldMetrics ? oldMetrics.repetitionRate ?? (oldMetrics.wordCount ? Number(((oldMetrics.repetitions / oldMetrics.wordCount) * 100).toFixed(1)) : 0) : undefined
  const oldRestartRate = oldMetrics ? oldMetrics.sentenceRestartRate ?? (oldMetrics.wordCount ? Number(((oldMetrics.sentenceRestarts / oldMetrics.wordCount) * 100).toFixed(1)) : 0) : undefined
  const signed = (value: number, suffix = '') => `${value > 0 ? '+' : ''}${Number(value.toFixed(1))}${suffix}`
  const corrections = evaluation.corrections?.length ? evaluation.corrections : [{ area: evaluation.weakness, whereItHappened: 'This pattern appeared in your answer.', whatToChange: evaluation.suggestion, betterExample: evaluation.retryGoal, whyItMatters: 'This change will make your answer easier to understand.', priority: 'high' as const }]
  const retryLabel = plainLanguage((evaluation.urgentCorrection?.buttonLabel || evaluation.weakness.toLowerCase()).replace(/^try again with\s+/i, ''))
  return <div className="evaluation-panel">
    <div className="evaluation-head">
      <div><Pill tone="green">ATTEMPT {attemptNumber} COMPLETE</Pill><h2>{previous ? 'See exactly what changed.' : 'Your measurable speaking snapshot.'}</h2><p>Calculated from your transcript and session timing using the same fixed rules every time.</p></div>
    </div>
    {evaluation.analysisNote && <div className="analysis-note"><CircleHelp size={18} /><span>{evaluation.analysisNote}</span></div>}
    {previous && <div className="comparison-banner"><TrendingUp size={20} /><span>Compared with attempt {attemptNumber - 1}</span><b>Same exercise</b><em>Changes shown on every measure</em></div>}
    <section className="objective-section">
      <div className="section-kicker"><div><span>OBJECTIVE FEEDBACK</span><h3>What the numbers show</h3></div><Pill tone="green">Fixed code · not AI opinion</Pill></div>
      <div className="objective-grid">
        <MetricCard label="Filler frequency" value={`${metrics.fillerRate}%`} detail={`${metrics.fillerCount} filler ${metrics.fillerCount === 1 ? 'word' : 'words'} · per 100 words`} meter={metrics.fillerRate * 10} tone={metrics.fillerRate > 5 ? 'orange' : 'lime'} previousValue={oldMetrics ? `${oldMetrics.fillerRate}%` : undefined} delta={oldMetrics ? signed(metrics.fillerRate - oldMetrics.fillerRate, ' pp') : undefined} deltaStatus={oldMetrics ? metrics.fillerRate <= oldMetrics.fillerRate ? 'better' : 'worse' : 'neutral'} />
        <MetricCard label="Repetition frequency" value={`${repetitionRate}%`} detail={`${metrics.repetitions} repeated ${metrics.repetitions === 1 ? 'word' : 'words'} · per 100 words`} meter={repetitionRate * 12} tone={repetitionRate > 4 ? 'orange' : 'lime'} previousValue={oldRepetitionRate !== undefined ? `${oldRepetitionRate}%` : undefined} delta={oldRepetitionRate !== undefined ? signed(repetitionRate - oldRepetitionRate, ' pp') : undefined} deltaStatus={oldRepetitionRate !== undefined ? repetitionRate <= oldRepetitionRate ? 'better' : 'worse' : 'neutral'} />
        <MetricCard label="Time to respond" value={metrics.responseDelaySeconds === null ? 'N/A' : `${metrics.responseDelaySeconds.toFixed(1)}s`} detail={metrics.responseDelaySeconds === null ? 'The prompt or first response time was not captured' : 'Coach prompt finished → first response text appeared'} meter={metrics.responseDelaySeconds === null ? 0 : metrics.responseDelaySeconds * 8} tone="purple" unavailable={metrics.responseDelaySeconds === null} previousValue={oldMetrics?.responseDelaySeconds != null ? `${oldMetrics.responseDelaySeconds.toFixed(1)}s` : undefined} delta={oldMetrics?.responseDelaySeconds != null && metrics.responseDelaySeconds !== null ? signed(metrics.responseDelaySeconds - oldMetrics.responseDelaySeconds, 's') : undefined} deltaStatus={oldMetrics?.responseDelaySeconds != null && metrics.responseDelaySeconds !== null ? metrics.responseDelaySeconds <= oldMetrics.responseDelaySeconds ? 'better' : 'worse' : 'neutral'} />
        <MetricCard label="Word count" value={String(metrics.wordCount)} detail="Exact words in the submitted transcript" meter={(metrics.wordCount / 150) * 100} tone="purple" previousValue={oldMetrics ? String(oldMetrics.wordCount) : undefined} delta={oldMetrics ? signed(metrics.wordCount - oldMetrics.wordCount) : undefined} />
        <MetricCard label="Sentence restarts" value={`${restartRate}%`} detail={`${metrics.sentenceRestarts} restart ${metrics.sentenceRestarts === 1 ? 'marker' : 'markers'} · per 100 words`} meter={restartRate * 15} tone={restartRate > 3 ? 'orange' : 'lime'} previousValue={oldRestartRate !== undefined ? `${oldRestartRate}%` : undefined} delta={oldRestartRate !== undefined ? signed(restartRate - oldRestartRate, ' pp') : undefined} deltaStatus={oldRestartRate !== undefined ? restartRate <= oldRestartRate ? 'better' : 'worse' : 'neutral'} />
      </div>
    </section>
    <section className="subjective-section">
      <div className="subjective-head"><div><span>AI COACH JUDGMENT</span><h3>How your answer came across</h3><p>This is Aara’s interpretation of your meaning, order, detail, and clarity.</p></div><div className="coach-score"><ScoreRing score={evaluation.overall} size="small" /><span>Coach score</span></div></div>
      <div className="dimension-list">
        {Object.entries(evaluation.dimensions).map(([label, score]) => <div className="dimension" key={label}>
          <span>{plainLanguage(label)}</span><div className="bar"><i style={{ width: `${score}%` }}></i></div><b>{score}</b>
          {previous && <small>{score - (previous.dimensions[label] || 0) >= 0 ? '+' : ''}{score - (previous.dimensions[label] || 0)}</small>}
        </div>)}
      </div>
      <div className="insight-row">
        <div className="insight good"><span>What you did best</span><b>{plainLanguage(evaluation.strongest)}</b><p>This part of your answer worked well.</p></div>
        <div className="insight focus"><span>Main area to improve</span><b>{plainLanguage(evaluation.weakness)}</b><p>{plainLanguage(evaluation.suggestion)}</p></div>
      </div>
    </section>
    <div className="corrections-section">
      <div className="report-heading"><div><span>EXACT CORRECTIONS</span><h3>Where it went wrong—and what to say instead</h3></div><Pill>{corrections.length} {corrections.length === 1 ? 'change' : 'changes'}</Pill></div>
      <div className="correction-list">{corrections.map((item, index) => <div className="correction-item" key={`${item.area}-${index}`}>
        <div className={`priority-number ${item.priority}`}>{index + 1}</div>
        <div className="correction-copy"><div><b>{plainLanguage(item.area)}</b><span className={`priority-tag ${item.priority}`}>{item.priority} priority</span></div><div className="mistake-quote"><span>Your exact words</span><mark>“{item.whereItHappened || item.observed || 'This pattern appeared in your answer.'}”</mark></div><p><strong>How to improve it:</strong> {plainLanguage(item.whatToChange || item.howToImprove || evaluation.suggestion)}</p><p><strong>Why this helps:</strong> {plainLanguage(item.whyItMatters)}</p><p className="how"><strong>Try saying:</strong> “{plainLanguage(item.betterExample || item.howToImprove || evaluation.retryGoal)}”</p></div>
      </div>)}</div>
    </div>
    <div className="retry-goal urgent"><Target size={26} /><div><span>MOST IMPORTANT CORRECTION</span><b>{plainLanguage(evaluation.urgentCorrection?.area || evaluation.weakness)}</b><p>{plainLanguage(evaluation.urgentCorrection?.reason || evaluation.suggestion)}</p><small>Measurable goal: {plainLanguage(evaluation.retryGoal)}</small></div><button className="primary retry-action" onClick={onRetry}><RotateCcw size={17} /> Try again, but this time with {retryLabel}</button></div>
    <div className="actions"><button className="secondary" onClick={onClose}>View and compare all attempts</button></div>
  </div>
}
