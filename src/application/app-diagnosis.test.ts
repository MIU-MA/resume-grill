// @vitest-environment jsdom
import { act, createElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import App from './App'
const state = vi.hoisted(() => ({ phase: 'workspace', mode: 'diagnosis', loaded: true, push: vi.fn(), replace: vi.fn(), analysis: { jobDescription: '投递岗位的 JD', jobContext: { applicationId: 'job' }, claims: [] } as unknown, check: vi.fn(), confirm: vi.fn() }))
vi.mock('./hooks/use-app-navigation', () => ({ useAppNavigation: () => ({ phase: state.phase, mode: state.mode, push: state.push, replace: state.replace }) }))
vi.mock('./hooks/use-resume-workspace', () => ({ useResumeWorkspace: () => ({ analysis: state.analysis, knowledgeItems: [], sessions: {}, masteredBlindSpotIds: [], preparedClaimIds: [], claimPriorityOverrides: {}, selected: null, stats: null, recovering: state.mode === 'diagnosis', workspaceLoaded: state.loaded, recoveredFromStorage: true, envConfigured: false, clientConfigured: false, refreshClientLlm: vi.fn() }) }))
vi.mock('./hooks/use-resume-analysis', () => ({ useResumeAnalysis: () => ({ handleConfirmText: state.confirm }) }))
vi.mock('./hooks/use-claim-actions', () => ({ useClaimActions: () => ({}) }))
vi.mock('../features/knowledge/hooks/use-knowledge-actions', () => ({ useKnowledgeActions: () => ({}) }))
vi.mock('@/features/interview/hooks/use-interview', () => ({ useInterview: () => ({ activeClaimSnapshot: null, answer: '', annotation: '', rounds: [], loading: false, reset: vi.fn() }) }))
vi.mock('../features/resume/ResumeCheckWorkspace', () => ({ ResumeCheckWorkspace: (props: unknown) => { state.check(props); return createElement('p', {}, '独立简历检查') } }))
vi.mock('@/features/applications/MailWorkbench', () => ({ MailWorkbench: ({ onNavigate }: { onNavigate: (mode: string) => void }) => createElement('div', {}, createElement('button', { onClick: () => onNavigate('diagnosis') }, '打开简历检查'), createElement('button', { onClick: () => onNavigate('audit') }, '面试练习')) }))
vi.mock('@/features/resume/ResumeImportView', () => ({ ResumeImportView: ({ onNavigate }: { onNavigate: (mode: string) => void }) => createElement('button', { onClick: () => onNavigate('audit') }, '面试练习') }))
let host: HTMLDivElement, root: Root
beforeEach(() => {
  vi.clearAllMocks(); vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true); vi.spyOn(window, 'scrollTo').mockImplementation(() => {})
  vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() }))
  state.phase = 'workspace'; state.loaded = true; state.mode = 'diagnosis'; state.analysis = { jobDescription: '投递岗位的 JD', jobContext: { applicationId: 'job' }, claims: [] }
  host = document.createElement('div'); document.body.append(host); root = createRoot(host)
})
afterEach(async () => { await act(async () => root.unmount()); host.remove(); vi.restoreAllMocks(); vi.unstubAllGlobals() })
it('直接打开检查路由时，即使正在恢复岗位面试，也进入独立文档工作区', async () => {
  await act(async () => root.render(createElement(App)))
  expect(host.textContent).toBe('独立简历检查')
  expect(state.check.mock.calls.at(-1)?.[0]).not.toHaveProperty('analysis')
  expect(state.check.mock.calls.at(-1)?.[0]).not.toHaveProperty('jobContext')
})
it('尚未建立面试记录时，从投递侧也能直接进入独立检查入口', async () => {
  state.mode = 'applications'; state.analysis = null
  await act(async () => root.render(createElement(App)))
  await act(async () => host.querySelector('button')!.click())
  expect(state.replace).toHaveBeenCalledWith('workspace', 'diagnosis')
  expect(state.push).not.toHaveBeenCalledWith('upload')
})

it('没有简历时进入面试地址显示空状态，不静默跳回简历库', async () => {
  state.mode = 'interview'; state.analysis = null; state.loaded = false
  await act(async () => root.render(createElement(App)))
  expect(state.replace).not.toHaveBeenCalled()
  state.loaded = true
  await act(async () => root.render(createElement(App)))
  expect(host.textContent).toContain('先选一份简历开始练习')
  expect(state.replace).not.toHaveBeenCalledWith('upload')
})

it.each([['upload', 'audit'], ['workspace', 'jobs']])('无简历时从 %s / %s 点击面试练习能进入引导页', async (phase, mode) => {
  state.phase = phase; state.mode = mode; state.analysis = null
  await act(async () => root.render(createElement(App)))
  await act(async () => [...host.querySelectorAll('button')].find(button => button.textContent === '面试练习')!.click())
  expect(state.replace).toHaveBeenCalledWith('workspace', 'audit')
  expect(state.push).not.toHaveBeenCalledWith('upload')
})
