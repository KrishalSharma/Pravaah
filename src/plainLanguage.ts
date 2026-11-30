const replacements: Array<[RegExp, string]> = [
  [/\bhedging\b/gi, 'uncertain words'],
  [/\bspecificity\b/gi, 'useful details'],
  [/\brelevance\b/gi, 'how well you answered the question'],
  [/\bfluency\b/gi, 'smooth speaking'],
  [/\bconfidence signals\b/gi, 'how sure you sounded'],
  [/\bqualitative analysis\b/gi, 'review of your answers'],
  [/\bclaim(s)?\b/gi, 'statement$1'],
  [/\bevidence\b/gi, 'examples or results'],
  [/\belaborat(e|ion|ing)\b/gi, 'add more useful detail'],
  [/\bconcrete\b/gi, 'clear'],
  [/\bconcise\b/gi, 'short and clear'],
  [/\bphrasing\b/gi, 'wording'],
  [/\bcompetency\b/gi, 'skill'],
  [/\bcompetencies\b/gi, 'skills'],
  [/\bprofessionalism\b/gi, 'being professional'],
  [/\bcontextual\b/gi, 'based on your answer'],
]

export function plainLanguage(text: string) {
  return replacements.reduce((result, [pattern, replacement]) => result.replace(pattern, replacement), text)
}
