/**
 * 会议预约 / 访客邀约 上游客户端（服务账号 + 可选转发门户 Auth token）
 */

const meetingTokenCache = { token: '', expiresAt: 0 }
const yaoyueTokenCache = { token: '', expiresAt: 0 }

function trimSlash(url) {
  return String(url || '').replace(/\/$/, '')
}

async function readJson(response) {
  const text = await response.text()
  try {
    return text ? JSON.parse(text) : {}
  } catch {
    return { raw: text }
  }
}

export function meetingConfigured(config) {
  return Boolean(config.meeting?.apiBase && config.meeting?.email && config.meeting?.password)
}

export function yaoyueBotConfigured(config) {
  return Boolean(config.yaoyue?.apiBase && config.yaoyue?.username && config.yaoyue?.password)
}

export async function fetchAuthUser(config, accessToken) {
  const base = trimSlash(config.unifiedAuth?.internalUrl || config.unifiedAuth?.issuer || '')
  if (!base || !accessToken) return null
  const response = await fetch(`${base}/me`, {
    headers: { Authorization: `Bearer ${accessToken}` },
    cache: 'no-store',
  })
  if (!response.ok) return null
  const claims = await response.json()
  if (!claims?.sub) return null
  return claims
}

async function meetingLogin(config) {
  const now = Date.now()
  if (meetingTokenCache.token && meetingTokenCache.expiresAt > now + 60_000) {
    return meetingTokenCache.token
  }
  const response = await fetch(`${trimSlash(config.meeting.apiBase)}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      email: config.meeting.email,
      password: config.meeting.password,
    }),
  })
  const data = await readJson(response)
  if (!response.ok || !data.access_token) {
    throw Object.assign(new Error(data.detail || data.message || '会议系统登录失败'), {
      status: response.status || 502,
      upstream: data,
    })
  }
  // 会议 token 默认不过期；本地缓存 6 小时后强制刷新
  meetingTokenCache.token = data.access_token
  meetingTokenCache.expiresAt = now + 6 * 60 * 60 * 1000
  return data.access_token
}

async function yaoyueLogin(config) {
  const now = Date.now()
  if (yaoyueTokenCache.token && yaoyueTokenCache.expiresAt > now + 60_000) {
    return yaoyueTokenCache.token
  }
  const response = await fetch(`${trimSlash(config.yaoyue.apiBase)}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      username: config.yaoyue.username,
      password: config.yaoyue.password,
    }),
  })
  const data = await readJson(response)
  if (!response.ok || !data.token) {
    throw Object.assign(new Error(data.error || data.message || '访客系统登录失败'), {
      status: response.status || 502,
      upstream: data,
    })
  }
  yaoyueTokenCache.token = data.token
  yaoyueTokenCache.expiresAt = now + 12 * 60 * 60 * 1000
  return data.token
}

export async function meetingFetch(config, path, { method = 'GET', body, portalToken } = {}) {
  const url = `${trimSlash(config.meeting.apiBase)}${path.startsWith('/') ? path : `/${path}`}`
  const attempts = []
  if (portalToken) attempts.push(portalToken)
  if (meetingConfigured(config)) attempts.push(await meetingLogin(config))
  if (!attempts.length) {
    throw Object.assign(new Error('会议系统未配置服务账号，且未提供可用登录态'), { status: 503 })
  }

  let lastError = null
  for (const token of attempts) {
    const response = await fetch(url, {
      method,
      headers: {
        Authorization: `Bearer ${token}`,
        ...(body ? { 'Content-Type': 'application/json' } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    })
    const data = await readJson(response)
    if (response.ok) return data
    lastError = Object.assign(new Error(
      (typeof data.detail === 'string' && data.detail)
      || data.message
      || (Array.isArray(data.detail?.messages) && data.detail.messages.join('；'))
      || `会议接口失败 (${response.status})`,
    ), { status: response.status, upstream: data })
    // 门户 token 未被会议接受时，继续尝试服务账号
    if (response.status === 401 || response.status === 403) continue
    throw lastError
  }
  throw lastError || Object.assign(new Error('会议接口不可用'), { status: 502 })
}

export async function yaoyueFetch(config, path, { method = 'GET', body, portalToken } = {}) {
  const url = `${trimSlash(config.yaoyue.apiBase)}${path.startsWith('/') ? path : `/${path}`}`
  const attempts = []
  if (portalToken) attempts.push(portalToken)
  if (yaoyueBotConfigured(config)) attempts.push(await yaoyueLogin(config))
  if (!attempts.length) {
    throw Object.assign(new Error('访客系统未配置，且未提供可用登录态'), { status: 503 })
  }

  let lastError = null
  for (const token of attempts) {
    const response = await fetch(url, {
      method,
      headers: {
        Authorization: `Bearer ${token}`,
        ...(body ? { 'Content-Type': 'application/json' } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    })
    const data = await readJson(response)
    if (response.ok) return data
    lastError = Object.assign(new Error(data.error || data.message || `访客接口失败 (${response.status})`), {
      status: response.status,
      upstream: data,
    })
    if (response.status === 401 || response.status === 403) continue
    throw lastError
  }
  throw lastError || Object.assign(new Error('访客接口不可用'), { status: 502 })
}

/** 本地时区墙钟 → 会议 API 使用的无时区 ISO */
export function toLocalIso(ms) {
  const date = new Date(ms)
  if (Number.isNaN(date.getTime())) return null
  const pad = (n) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}:00`
}

export function shanghaiDateKey(ms) {
  const date = new Date(ms)
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Shanghai',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date)
  const get = (type) => parts.find((item) => item.type === type)?.value
  return `${get('year')}-${get('month')}-${get('day')}`
}

export function shanghaiHourMinute(ms) {
  const date = new Date(ms)
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Shanghai',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(date)
  const get = (type) => parts.find((item) => item.type === type)?.value
  return `${get('hour')}:${get('minute')}`
}
