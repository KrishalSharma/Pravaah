export type ObjectiveMetrics = {
  wordCount: number
  fillerCount: number
  fillerRate: number
  repetitions: number
  repetitionRate: number
  sentenceRestarts: number
  sentenceRestartRate: number
  responseDelaySeconds: number | null
}

export type Evaluation = {
  overall: number
  dimensions: Record<string, number>
  metrics: ObjectiveMetrics
  strongest: string
  weakness: string
  suggestion: string
  retryGoal: string
  analysisNote?: string
  corrections?: Correction[]
  urgentCorrection?: UrgentCorrection
}

export type Correction = {
  area: string
  whereItHappened: string
  whatToChange: string
  betterExample: string
  whyItMatters: string
  priority: 'high' | 'medium' | 'low'
  observed?: string
  howToImprove?: string
}

export type UrgentCorrection = {
  area: string
  buttonLabel: string
  reason: string
}

export type QualitativeBand = 'emerging' | 'developing' | 'effective' | 'strong' | 'excellent'

export type QualitativeAnalysis = {
  canEvaluate: boolean
  reliabilityNote: string
  summary: string
  bands: {
    clarity: QualitativeBand
    structure: QualitativeBand
    relevance: QualitativeBand
    specificity: QualitativeBand
    confidenceSignals: QualitativeBand
    grammar: QualitativeBand
  }
  strongest: string
  weakness: string
  suggestion: string
  retryGoal: string
  recurringPatterns: string[]
  corrections: Correction[]
  urgentCorrection: UrgentCorrection
}

const fillers = ['um', 'uh', 'umm', 'uhh', 'basically', 'actually', 'literally', 'like', 'you know', 'matlab', 'i mean', 'sort of', 'kind of']
const restartMarkers = ['i mean', 'sorry', 'let me rephrase', 'rather', 'what i mean is', 'no,']

const clamp = (n: number, min = 0, max = 100) => Math.max(min, Math.min(max, Math.round(n)))

export function calculateMetrics(text: string, responseDelaySeconds: number | null): ObjectiveMetrics {
  const clean = text.toLowerCase().replace(/[^a-z0-9\u0900-\u097f\s'-]/g, ' ').replace(/\s+/g, ' ').trim()
  const words = clean ? clean.split(' ') : []
  const fillerCount = fillers.reduce((count, filler) => {
    const escaped = filler.replace(/ /g, '\\s+')
    return count + (clean.match(new RegExp(`\\b${escaped}\\b`, 'g')) || []).length
  }, 0)
  let repetitions = 0
  words.forEach((word, index) => {
    if (index > 0 && word.length > 2 && word === words[index - 1]) repetitions += 1
    if (index > 1 && word.length > 3 && word === words[index - 2]) repetitions += 1
  })
  const sentenceRestarts = restartMarkers.reduce((count, marker) => count + (clean.match(new RegExp(marker, 'g')) || []).length, 0)
  return {
    wordCount: words.length,
    fillerCount,
    fillerRate: words.length ? Number(((fillerCount / words.length) * 100).toFixed(1)) : 0,
    repetitions,
    repetitionRate: words.length ? Number(((repetitions / words.length) * 100).toFixed(1)) : 0,
    sentenceRestarts,
    sentenceRestartRate: words.length ? Number(((sentenceRestarts / words.length) * 100).toFixed(1)) : 0,
    responseDelaySeconds,
  }
}

export function scoreResponse(text: string, metrics: ObjectiveMetrics): Evaluation {
  const lower = text.toLowerCase()
  const sentenceCount = Math.max(1, text.split(/[.!?]+/).filter(Boolean).length)
  const hasStructure = /first|second|finally|because|therefore|however|for example|for instance|situation|task|action|result/i.test(text)
  const hasEvidence = /\d|percent|people|team|result|increased|reduced|won|built|created|managed|led|delivered|organised|organized/i.test(text)
  const hasConclusion = /so |therefore|overall|in short|that is why|finally/i.test(text)
  const lengthFit = Math.min(100, 42 + metrics.wordCount * 0.65)
  const fillerPenalty = Math.min(32, metrics.fillerRate * 4)
  const repeatPenalty = Math.min(20, metrics.repetitions * 4)

  const dimensions = {
    'Smooth speaking': clamp(86 - fillerPenalty - repeatPenalty / 2),
    'Easy to understand': clamp(58 + Math.min(18, sentenceCount * 3) + (hasEvidence ? 9 : 0) - fillerPenalty / 2),
    'Answer flow': clamp(48 + (hasStructure ? 25 : 0) + (hasConclusion ? 12 : 0) + Math.min(10, sentenceCount * 2)),
    Grammar: clamp(75 - Math.min(18, metrics.sentenceRestarts * 4)),
    'Answered the question': clamp(68 + Math.min(20, lengthFit / 6)),
    'Useful details': clamp(46 + (hasEvidence ? 34 : 0) + (lower.includes('because') ? 8 : 0)),
    'Sounded sure': clamp(70 - fillerPenalty - Math.min(15, (lower.match(/\b(maybe|perhaps|probably|i think|i guess)\b/g) || []).length * 4)),
  }
  const entries = Object.entries(dimensions)
  const [strongest] = entries.reduce((a, b) => a[1] > b[1] ? a : b)
  const [weakness] = entries.reduce((a, b) => a[1] < b[1] ? a : b)
  const suggestionMap: Record<string, string> = {
    'Smooth speaking': 'Pause quietly instead of using a filler word. Take one breath before your next idea.',
    'Easy to understand': 'Use shorter sentences: one main idea, followed by one helpful detail.',
    'Answer flow': 'Start with your answer, give one example, and finish with the result.',
    Grammar: 'Slow down slightly and finish each sentence before changing direction.',
    'Answered the question': 'Answer the question in your first sentence before adding background information.',
    'Useful details': 'Add one clear detail — a number, something you did, a result, or a real example.',
    'Sounded sure': 'Remove uncertain words such as “maybe” or “I guess.” Say your main point clearly, then explain it.',
  }
  const overall = clamp(entries.reduce((sum, [, value]) => sum + value, 0) / entries.length)
  const firstProblem = text.split(/(?<=[.!?])\s+/).find(sentence =>
    /\b(um|uh|umm|uhh|basically|actually|literally|like|you know|i mean|sort of|kind of|sorry|let me rephrase)\b/i.test(sentence),
  ) || text.split(/(?<=[.!?])\s+/)[0] || text
  const retryLabels: Record<string, string> = {
    'Smooth speaking': 'fewer filler words',
    'Easy to understand': 'shorter sentences',
    'Answer flow': 'better answer order',
    Grammar: 'complete sentences',
    'Answered the question': 'a direct answer',
    'Useful details': 'one clear result',
    'Sounded sure': 'a clear main point',
  }
  return {
    overall,
    dimensions,
    metrics,
    strongest,
    weakness,
    suggestion: suggestionMap[weakness],
    retryGoal: weakness === 'Useful details' ? 'Include one number and one clear result.' : weakness === 'Answer flow' ? 'Use Answer → Example → Result in under 90 seconds.' : `Improve ${weakness.toLowerCase()} with one clear change.`,
    corrections: [{
      area: weakness,
      whereItHappened: firstProblem.trim().slice(0, 220),
      whatToChange: suggestionMap[weakness],
      betterExample: weakness === 'Answer flow'
        ? 'My answer is ____. For example, ____. The result was ____.'
        : weakness === 'Useful details'
          ? 'I did ____. This helped us improve ____ by ____.'
          : 'Say the same idea once, in one complete sentence.',
      whyItMatters: 'This makes your answer easier to follow.',
      priority: 'high',
    }],
    urgentCorrection: {
      area: weakness,
      buttonLabel: retryLabels[weakness] || 'one clear change',
      reason: suggestionMap[weakness],
    },
  }
}

const bandScore: Record<QualitativeBand, number> = {
  emerging: 45,
  developing: 60,
  effective: 72,
  strong: 84,
  excellent: 94,
}

export function mergeQualitativeEvaluation(base: Evaluation, analysis: QualitativeAnalysis): Evaluation {
  if (!analysis.canEvaluate) return base
  const dimensions = {
    ...base.dimensions,
    'Easy to understand': bandScore[analysis.bands.clarity],
    'Answer flow': bandScore[analysis.bands.structure],
    Grammar: bandScore[analysis.bands.grammar],
    'Answered the question': bandScore[analysis.bands.relevance],
    'Useful details': bandScore[analysis.bands.specificity],
    'Sounded sure': bandScore[analysis.bands.confidenceSignals],
  }
  const overall = clamp(Object.values(dimensions).reduce((sum, score) => sum + score, 0) / Object.values(dimensions).length)
  return {
    ...base,
    overall,
    dimensions,
    strongest: analysis.strongest || base.strongest,
    weakness: analysis.weakness || base.weakness,
    suggestion: analysis.suggestion || base.suggestion,
    retryGoal: analysis.retryGoal || base.retryGoal,
    corrections: analysis.corrections,
    urgentCorrection: analysis.urgentCorrection,
  }
}
