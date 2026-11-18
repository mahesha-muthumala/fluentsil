
export type MistakeType =
  | 'past_tense'
  | 'subject_verb_agreement'
  | 'articles'
  | 'prepositions'
  | 'word_order'
  | 'vocabulary'
  | 'pluralization'
  | 'other'

export interface MistakeRecord {
  id: string
  type: MistakeType
  example: string
  incorrectPhrase: string
  correctedPhrase: string
  originalSentence: string
  date: string
  topic: string
}

export interface PracticeSession {
  id: string
  startedAt: string
  endedAt: string
  topic: string
  level: string
  speakingAttempts: number
  correctionsReceived: number
  correctionsMastered: number
}

export interface LearningData {
  mistakes: MistakeRecord[]
  sessions: PracticeSession[]
}
