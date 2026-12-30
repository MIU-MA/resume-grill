import { describe, expect, it } from 'vitest'
import { emptyApplicationProgress } from '@/domain/application-progress'
import { applicationAgenda, matchingTime } from './application-agenda'

const now = new Date('2026-12-30T09:00').getTime()
const record = {
  ...emptyApplicationProgress(),
  interviewAt: '2026-12-30T17:30',
  followUpAt: '2026-12-29T08:00',
  nextAction: '  联系招聘负责人  ',
}

describe('投递日程', () => {
  it('同一岗位同时有到期跟进和未来面试时，按匹配的事件取时间', () => {
    const agenda = applicationAgenda(record, now)
    expect(agenda.nextAction).toBe('联系招聘负责人')
    expect(matchingTime(agenda, 'due')).toBe(Date.parse(record.followUpAt))
    expect(matchingTime(agenda, 'today')).toBe(Date.parse(record.interviewAt))
    expect(matchingTime(agenda, 'week')).toBe(Date.parse(record.interviewAt))
  })

  it('按本地日历跨年，今天的面试不误判为逾期跟进，超过七天的安排不算近期', () => {
    const agenda = applicationAgenda({ ...record, interviewAt: '2026-12-30T00:00', followUpAt: '2027-01-06T09:00' }, now)
    expect(matchingTime(agenda, 'today')).toBe(Date.parse('2026-12-30T00:00'))
    expect(matchingTime(agenda, 'due')).toBeUndefined()
    expect(matchingTime(agenda, 'week')).toBe(Date.parse('2027-01-06T09:00'))
    expect(matchingTime(applicationAgenda({ ...record, interviewAt: '', followUpAt: '2027-01-06T09:01' }, now), 'week')).toBeUndefined()
  })

  it('过往面试、无效日期和已经结束的岗位不再提示，保留原记录', () => {
    expect(applicationAgenda({ ...record, interviewAt: '2026-12-29T23:59', followUpAt: 'bad-date' }, now).appointments).toEqual([])
    for (const stage of ['withdrawn', 'rejected'] as const) {
      expect(applicationAgenda({ ...record, stage }, now)).toEqual({ appointments: [], nextAction: '' })
    }
    expect(record.interviewAt).toBe('2026-12-30T17:30')
  })
})
