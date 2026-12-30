import type { Dispatch, SetStateAction } from 'react'
import type { ResumeAnalysis, TestPriority } from '@/domain/resume-schema'
import type { InterviewSession } from '@/domain/interview-schema'
import type { ExtractedText } from '@/features/resume/lib/pdf'
import type { KnowledgeItem } from '@/domain/knowledge'
import type { SavedRecord } from '@/lib/storage'
import type { ResumeDocument, ResumeRevisionDraft } from '@/features/resume/lib/resume-library'
import type { JobContext } from '@/domain/job-context'
import type { JobPreparationIntent } from '@/domain/job-preparation'
import type { ResumeReviewSubmission } from '@/domain/resume-review'
import type { ResumePhoto } from '@/domain/resume-photo'
import type { ResumeTemplateId } from '@/domain/resume-template'

export type Mode = 'boss' | 'diagnosis' | 'audit' | 'interview' | 'report' | 'knowledge' | 'jobs' | 'applications' | 'careers' | 'application-history'

export type AppNavigation = {
  push: (phase: 'upload' | 'review' | 'workspace', mode?: Mode) => void
  replace: (phase: 'upload' | 'review' | 'workspace', mode?: Mode) => void
}

import type { ResumeStyle } from '@/domain/resume-style'
export type PendingResume = { extracted: ExtractedText; sourceFile: string; demo?: boolean; documentId?: string; initialReview?: ResumeReviewSubmission; autoDiagnose?: boolean; jobContext?: JobContext; preparationIntent?: JobPreparationIntent; revisionId?: string; pdfTemplate?: ResumeTemplateId; pdfStyle?: ResumeStyle; photo?: ResumePhoto; revisionDraft?: ResumeRevisionDraft; hasAttachment?: boolean }

export type UseResumeWorkspace = {
  envConfigured: boolean
  clientConfigured: boolean
  refreshClientLlm: () => void

  analysis: ResumeAnalysis | null
  setAnalysis: Dispatch<SetStateAction<ResumeAnalysis | null>>
  pendingExtracted: PendingResume | null
  setPendingExtracted: Dispatch<
    SetStateAction<PendingResume | null>
  >
  selectedIndex: number
  setSelectedIndex: Dispatch<SetStateAction<number>>
  sessions: Record<string, InterviewSession[]>
  setSessions: Dispatch<SetStateAction<Record<string, InterviewSession[]>>>
  preparedClaimIds: string[]
  setPreparedClaimIds: Dispatch<SetStateAction<string[]>>
  masteredBlindSpotIds: string[]
  setMasteredBlindSpotIds: Dispatch<SetStateAction<string[]>>
  knowledgeItems: KnowledgeItem[]
  setKnowledgeItems: Dispatch<SetStateAction<KnowledgeItem[]>>
  dismissedKnowledgeItemIds: string[]
  setDismissedKnowledgeItemIds: Dispatch<SetStateAction<string[]>>
  recordId: string | null
  setRecordId: Dispatch<SetStateAction<string | null>>
  recovering: boolean
  recoveredFromStorage: boolean
  setRecoveredFromStorage: Dispatch<SetStateAction<boolean>>
  savedDocuments: ResumeDocument[]
  setSavedDocuments: Dispatch<SetStateAction<ResumeDocument[]>>
  savedRecords: SavedRecord[]
  setSavedRecords: Dispatch<SetStateAction<SavedRecord[]>>
  loadingRecords: boolean
  toast: string
  setToast: Dispatch<SetStateAction<string>>
  showToast: (m: string, d?: number) => void
  error: string | null
  setError: Dispatch<SetStateAction<string | null>>

  selected: ResumeAnalysis['claims'][number] | null
  completedClaimCount: number
  claimPriorityOverrides: Record<string, TestPriority>
  setClaimPriorityOverrides: Dispatch<SetStateAction<Record<string, TestPriority>>>
  refreshSavedRecords: () => void
  handleSessionSaved: (claimId: string, session: InterviewSession) => void
}
