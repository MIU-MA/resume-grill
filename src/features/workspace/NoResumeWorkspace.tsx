'use client'

import { useSettingsDialog } from '@/features/settings/hooks/use-settings-dialog'

import { MessagesSquare } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import type { Mode } from '@/application/types'
import type { SidebarBadges } from './WorkspaceSidebar'
import { AppShell } from './AppShell'

/** Entering practice without an active resume should explain itself, not bounce to upload. */
export function NoResumeWorkspace({ mode, badges, onNavigate, onHome }: {
  mode: Mode
  badges: SidebarBadges
  onNavigate: (mode: Mode) => void
  onHome: () => void
}) {
  const settingsDialog = useSettingsDialog()
  return <AppShell
    mode={mode}
    badges={badges}
    onNavigate={onNavigate}
    onOpenHistory={onHome}
    {...settingsDialog}
    header={<h1 className="m-0 text-title font-semibold">{mode === 'knowledge' ? '待复习' : '面试练习'}</h1>}
  >
    <div className="grid h-full place-items-center overflow-y-auto px-6 py-12">
      <div className="workspace-start max-w-md text-center">
        <MessagesSquare aria-hidden="true" />
        <h2 className="m-0 text-title font-semibold">先选一份简历开始练习</h2>
        <p className="mt-3 text-body leading-relaxed text-text-secondary">{mode === 'knowledge' ? '待复习的问题来自练习记录。先打开一份简历，再开始练习。' : '从简历库打开一份简历，选一段经历练习。还没写简历？可以试用示例简历，也可以先去「待复习」记下想练的问题。'}</p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <Button onClick={onHome}>打开简历库</Button>
          <Button variant="secondary" onClick={() => onNavigate('knowledge')}>打开待复习</Button>
        </div>
      </div>
    </div>
  </AppShell>
}
