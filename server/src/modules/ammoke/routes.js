import { Router } from 'express'
import { config } from '../../config.js'
import { db } from '../../lib/store.js'
import {
  fetchAuthUser,
  meetingConfigured,
  meetingFetch,
  shanghaiDateKey,
  shanghaiHourMinute,
  toLocalIso,
  yaoyueBotConfigured,
  yaoyueFetch,
} from './clients.js'

export const publicAmmokeRouter = Router()

function bearer(request) {
  const header = request.headers.authorization || request.headers.Authorization || ''
  const match = String(header).match(/^Bearer\s+(.+)$/i)
  return match?.[1]?.trim() || ''
}

async function requirePortalUser(request, response) {
  const token = bearer(request)
  if (!token) {
    response.status(401).json({ error: 'login_required', message: '请先登录安托未来账号' })
    return null
  }
  const user = await fetchAuthUser(config, token)
  if (!user) {
    response.status(401).json({ error: 'login_expired', message: '登录已过期，请重新登录' })
    return null
  }
  return { token, user }
}

function lookupColleague(id) {
  const key = String(id || '')
  return (db().adminUsers || []).find((user) => {
    if (!user?.enabled || user.disabledReason === 'left') return false
    const candidates = [user.dingtalkUserId, user.dingtalkUnionId, user.id, user.email]
    return candidates.some((item) => item && String(item) === key)
  }) || null
}

function matchMeetingUserIds(meetingUsers, people) {
  const ids = []
  const unmatched = []
  for (const person of people) {
    const colleague = lookupColleague(person.id) || person
    const name = String(colleague.name || person.name || '').trim()
    const email = String(colleague.email || '').trim().toLowerCase()
    const dingIds = [colleague.dingtalkUserId, colleague.dingtalkUnionId, person.id]
      .filter(Boolean)
      .map(String)

    let hit = null
    if (email) {
      hit = meetingUsers.find((user) => String(user.email || '').toLowerCase() === email)
    }
    if (!hit && dingIds.length) {
      hit = meetingUsers.find((user) => {
        const im = String(user.im_user_id || '')
        return dingIds.some((id) => im === id || im.split(',').includes(id))
      })
    }
    if (!hit && name) {
      const same = meetingUsers.filter((user) => String(user.name || '').trim() === name)
      if (same.length === 1) hit = same[0]
    }
    if (hit?.id) ids.push(Number(hit.id))
    else unmatched.push(name || String(person.id || ''))
  }
  return { ids: [...new Set(ids.filter(Boolean))], unmatched }
}

function mapRoom(room) {
  return {
    id: String(room.id),
    name: room.name,
    seats: Number(room.capacity || room.seats || 0) || 0,
    floor: room.floor || '',
    status: room.status || '',
  }
}

function summarizeTimeline(blocks = [], now = Date.now()) {
  const active = (blocks || []).filter((block) => {
    const start = new Date(block.start_time).getTime()
    const end = new Date(block.end_time).getTime()
    return Number.isFinite(start) && Number.isFinite(end) && end > now - 60_000
  })
  const current = active.find((block) => {
    const start = new Date(block.start_time).getTime()
    const end = new Date(block.end_time).getTime()
    return start <= now && end > now
  })
  const next = active
    .filter((block) => new Date(block.start_time).getTime() > now)
    .sort((a, b) => new Date(a.start_time) - new Date(b.start_time))[0]

  const fmt = (iso) => {
    const date = new Date(iso)
    if (Number.isNaN(date.getTime())) return ''
    return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`
  }

  if (current) {
    return {
      status: 'busy',
      current: `${current.title || '会议中'} · 至 ${fmt(current.end_time)}`,
      next: next ? `${fmt(next.start_time)} ${next.title || '下一场'}` : '今天暂无后续排期',
    }
  }
  return {
    status: 'free',
    current: '空闲',
    next: next ? `${fmt(next.start_time)} ${next.title || '下一场'}` : '今天暂无排期',
  }
}

publicAmmokeRouter.get('/status', (_request, response) => {
  response.setHeader('Cache-Control', 'no-store')
  response.json({
    meeting: {
      configured: meetingConfigured(config),
      apiBase: config.meeting.apiBase,
    },
    visitor: {
      configured: Boolean(config.yaoyue.apiBase),
      botConfigured: yaoyueBotConfigured(config),
      apiBase: config.yaoyue.apiBase,
      authBridgePreferred: true,
    },
  })
})

publicAmmokeRouter.get('/rooms', async (request, response) => {
  response.setHeader('Cache-Control', 'no-store')
  try {
    const portalToken = bearer(request)
    const rooms = await meetingFetch(config, '/rooms', { portalToken })
    const list = Array.isArray(rooms) ? rooms.map(mapRoom) : []
    response.json({ rooms: list, source: 'meeting' })
  } catch (error) {
    response.status(Number(error.status) || 502).json({
      error: 'meeting_rooms_failed',
      message: error.message || '无法获取会议室',
    })
  }
})

publicAmmokeRouter.get('/rooms/status', async (request, response) => {
  response.setHeader('Cache-Control', 'no-store')
  try {
    const portalToken = bearer(request)
    const today = shanghaiDateKey(Date.now())
    const timeline = await meetingFetch(config, `/rooms/timeline?target_date=${encodeURIComponent(today)}`, {
      portalToken,
    })
    const rooms = (Array.isArray(timeline) ? timeline : []).map((row) => {
      const room = mapRoom(row.room || {})
      const summary = summarizeTimeline(row.blocks || [])
      return { ...room, ...summary }
    })
    response.json({ rooms, date: today, source: 'meeting' })
  } catch (error) {
    response.status(Number(error.status) || 502).json({
      error: 'meeting_status_failed',
      message: error.message || '无法获取会议室状态',
    })
  }
})

publicAmmokeRouter.post('/meetings', async (request, response) => {
  response.setHeader('Cache-Control', 'no-store')
  const portal = await requirePortalUser(request, response)
  if (!portal) return

  try {
    const title = String(request.body?.title || '').trim()
    const roomId = Number(request.body?.roomId)
    const startAt = Number(request.body?.startAt)
    const endAt = Number(request.body?.endAt)
    const people = Array.isArray(request.body?.people) ? request.body.people : []

    if (!title) return response.status(400).json({ error: 'invalid_title', message: '请填写会议主题' })
    if (!Number.isFinite(roomId) || roomId <= 0) {
      return response.status(400).json({ error: 'invalid_room', message: '请选择会议室' })
    }
    if (!Number.isFinite(startAt) || !Number.isFinite(endAt) || endAt <= startAt) {
      return response.status(400).json({ error: 'invalid_time', message: '会议时间无效' })
    }

    const startIso = toLocalIso(startAt)
    const endIso = toLocalIso(endAt)
    if (!startIso || !endIso) {
      return response.status(400).json({ error: 'invalid_time', message: '会议时间无效' })
    }

    let attendeeIds = []
    let unmatched = []
    if (people.length) {
      const meetingUsers = await meetingFetch(config, '/users', { portalToken: portal.token })
      const mapped = matchMeetingUserIds(Array.isArray(meetingUsers) ? meetingUsers : [], people)
      attendeeIds = mapped.ids
      unmatched = mapped.unmatched
    }

    const actorName = String(portal.user.name || portal.user.preferred_username || '').trim() || '门户用户'
    const meeting = await meetingFetch(config, '/meetings', {
      method: 'POST',
      portalToken: portal.token,
      body: {
        title,
        meeting_type: 'internal',
        room_id: roomId,
        start_time: startIso,
        end_time: endIso,
        attendee_count: Math.max(1, attendeeIds.length + 1),
        attendee_ids: attendeeIds,
        publish: true,
        send_im: true,
        remark: `安墨客智能体代 ${actorName} 发起${unmatched.length ? `；未匹配参会人：${unmatched.join('、')}` : ''}`,
      },
    })

    response.status(201).json({
      id: meeting.id,
      title: meeting.title,
      code: meeting.id ? `MTG-${meeting.id}` : '',
      status: meeting.status,
      roomName: meeting.room_name || '',
      startTime: meeting.start_time,
      endTime: meeting.end_time,
      meetingPageUrl: meeting.meeting_page_url || (meeting.id ? `https://meeting.atuofuture.com/pages/meeting-detail.html?id=${meeting.id}` : ''),
      unmatchedAttendees: unmatched,
      source: 'meeting',
    })
  } catch (error) {
    response.status(Number(error.status) || 502).json({
      error: 'meeting_create_failed',
      message: error.message || '创建会议失败',
      upstream: error.upstream || undefined,
    })
  }
})

publicAmmokeRouter.get('/campuses', async (request, response) => {
  response.setHeader('Cache-Control', 'no-store')
  try {
    const portalToken = bearer(request)
    const data = await yaoyueFetch(config, '/api/campuses', { portalToken })
    response.json({
      campuses: Array.isArray(data.campuses) ? data.campuses : [],
      source: 'yaoyue',
    })
  } catch (error) {
    response.status(Number(error.status) || 502).json({
      error: 'campuses_failed',
      message: error.message || '无法获取园区',
    })
  }
})

publicAmmokeRouter.post('/visitors', async (request, response) => {
  response.setHeader('Cache-Control', 'no-store')
  const portal = await requirePortalUser(request, response)
  if (!portal) return

  try {
    const visitorName = String(request.body?.visitorName || '').trim()
    const visitorPhone = String(request.body?.visitorPhone || '').trim()
    const startAt = Number(request.body?.startAt)
    const endAt = Number(request.body?.endAt || startAt + 60 * 60 * 1000)
    const purpose = String(request.body?.purpose || request.body?.reasonLabel || '商务拜访').trim()
    let campusId = Number(request.body?.campusId || config.yaoyue.defaultCampusId || 0)

    if (!visitorName) return response.status(400).json({ error: 'invalid_name', message: '请填写访客姓名' })
    if (!/^1\d{10}$/.test(visitorPhone)) {
      return response.status(400).json({ error: 'invalid_phone', message: '请填写 11 位手机号' })
    }
    if (!Number.isFinite(startAt)) {
      return response.status(400).json({ error: 'invalid_time', message: '到访时间无效' })
    }

    if (!Number.isFinite(campusId) || campusId <= 0) {
      const campusData = await yaoyueFetch(config, '/api/campuses', { portalToken: portal.token })
      const first = (campusData.campuses || [])[0]
      campusId = Number(first?.id || 0)
    }
    if (!Number.isFinite(campusId) || campusId <= 0) {
      return response.status(400).json({ error: 'invalid_campus', message: '暂无可用园区，请先在访客系统配置' })
    }

    const appointmentDate = shanghaiDateKey(startAt)
    const startHm = shanghaiHourMinute(startAt)
    const endHm = shanghaiHourMinute(endAt)
    const actorName = String(portal.user.name || '').trim() || '安墨客用户'
    const actorId = String(portal.user.sub || '')

    const created = await yaoyueFetch(config, '/api/appointments', {
      method: 'POST',
      portalToken: portal.token,
      body: {
        visitorName,
        visitorPhone,
        visitorCount: 1,
        visitorType: 'visit',
        visitObject: actorName,
        visitPurpose: purpose,
        appointmentDate,
        appointmentTime: `${startHm}-${endHm}`,
        accessArea: 'visitor_zone',
        campusId,
        applicantId: actorId,
        applicantName: actorName,
        notes: '安墨客智能体创建',
      },
    })

    const inviteToken = created.inviteToken || created.appointment?.inviteToken || ''
    const inviteCode = created.inviteCode || created.appointment?.inviteCode || ''
    const inviteUrl = created.inviteUrl
      || (inviteToken ? `${trimSlash(config.yaoyue.apiBase)}/invite/${inviteToken}` : '')

    response.status(201).json({
      id: created.id || created.appointment?.id,
      inviteCode,
      inviteToken,
      inviteUrl,
      status: created.status || created.appointment?.status || '',
      source: 'yaoyue',
    })
  } catch (error) {
    response.status(Number(error.status) || 502).json({
      error: 'visitor_create_failed',
      message: error.message || '创建访客邀约失败',
      upstream: error.upstream || undefined,
    })
  }
})

function trimSlash(url) {
  return String(url || '').replace(/\/$/, '')
}
