import 'dotenv/config'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const here = path.dirname(fileURLToPath(import.meta.url))

export const config = {
  port: Number(process.env.PORT || 8787),
  host: process.env.HOST || '127.0.0.1',
  nodeEnv: process.env.NODE_ENV || 'development',
  cookieSecure: String(process.env.COOKIE_SECURE || '').toLowerCase() === 'true',
  jwtSecret: process.env.JWT_SECRET || 'change-this-secret-before-production',
  adminEmail: process.env.ADMIN_EMAIL || 'admin@atuofuture.com',
  adminPassword: process.env.ADMIN_PASSWORD || 'ChangeMe123!',
  dataFile: process.env.DATA_FILE || path.resolve(here, '../data/store.json'),
  uploadDir: process.env.UPLOAD_DIR || path.resolve(here, '../uploads'),
  /** 对外分享/二维码用正式域名；勿写成内网 IP，否则扫码会打开数字链接 */
  publicBaseUrl: (() => {
    const raw = String(process.env.PUBLIC_BASE_URL || 'https://www.atuofuture.com').trim().replace(/\/$/, '')
    if (!raw) return 'https://www.atuofuture.com'
    try {
      const host = new URL(raw).hostname
      if (/^\d{1,3}(\.\d{1,3}){3}$/.test(host) || host === 'localhost' || host === '127.0.0.1') {
        return 'https://www.atuofuture.com'
      }
    } catch {
      return 'https://www.atuofuture.com'
    }
    return raw
  })(),
  versionSourceUrl: process.env.VERSION_SOURCE_URL || 'https://file.atuofuture.com/release/version',
  releaseBaseUrl: process.env.RELEASE_BASE_URL || 'https://file.atuofuture.com/release',
  versionCacheMs: Number(process.env.VERSION_CACHE_MS || 120000),
  /** 钉钉企业内部应用凭证，与统一认证共用；后台用它同步通讯录 */
  dingtalk: {
    clientId: String(process.env.AUTH_DINGTALK_CLIENT_ID || '').trim(),
    clientSecret: String(process.env.AUTH_DINGTALK_CLIENT_SECRET || ''),
  },
  /** 后台钉钉登录：作为统一认证的 website-admin 客户端，服务端直连 Auth 换取令牌 */
  unifiedAuth: {
    internalUrl: String(process.env.AUTH_INTERNAL_URL
      || `http://127.0.0.1:${process.env.AUTH_PORT || 8788}/${String(process.env.AUTH_BASE_PATH || 'auth').replace(/^\/+|\/+$/g, '')}`).replace(/\/$/, ''),
    issuer: String(process.env.AUTH_ISSUER || '').replace(/\/$/, ''),
    portalOrigins: String(process.env.AUTH_PORTAL_ORIGINS || process.env.AUTH_PORTAL_ORIGIN || 'http://127.0.0.1:5173')
      .split(',').map((origin) => origin.trim().replace(/\/$/, '')).filter(Boolean),
  },
  /** Aspace One → AI 画报统一登录：与画报服务 ASO_SSO_SECRET 保持一致 */
  posterSsoSecret: process.env.ASO_POSTER_SSO_SECRET || process.env.ASO_SSO_SECRET || '',
  posterAppOrigin: (process.env.POSTER_APP_ORIGIN || 'http://47.103.102.65:5173').replace(/\/$/, ''),
  posterSsoTtlMs: Number(process.env.POSTER_SSO_TTL_MS || 120000),
  /** Aspace One → AAP：默认走门户同端口 /aso-aap 反代（18181 外网未放行） */
  aapAppOrigin: (process.env.AAP_APP_ORIGIN || 'http://47.103.102.65:18180/aso-aap').replace(/\/$/, ''),
  aapUpstreamOrigin: (process.env.AAP_UPSTREAM_ORIGIN || 'https://zc.atuofuture.com').replace(/\/$/, ''),
  aapGatewayPath: String(process.env.AAP_GATEWAY_PATH || '/aso-aap').replace(/\/$/, '') || '/aso-aap',
  aapSsoTenantId: String(process.env.AAP_SSO_TENANT_ID || 'bkws').trim(),
  aapSsoUsername: String(process.env.AAP_SSO_USERNAME || '').trim(),
  aapSsoPassword: String(process.env.AAP_SSO_PASSWORD || ''),
  /** 可选：直接复用已登录会话 Cookie（name=value; 可多条逗号分隔），用于暂无上游 SSO 时静默进入 */
  aapSsoSessionCookie: String(process.env.AAP_SSO_SESSION_COOKIE || '').trim(),
  /** 安墨客智能体 → 会议预约（优先转发门户 Auth；无 bridge 时用服务账号） */
  meeting: {
    apiBase: String(process.env.MEETING_API_BASE || 'https://meeting.atuofuture.com/api/v1').replace(/\/$/, ''),
    email: String(process.env.MEETING_BOT_EMAIL || '').trim(),
    password: String(process.env.MEETING_BOT_PASSWORD || ''),
  },
  /** 安墨客智能体 → 访客邀约（优先门户 Auth bridge；可选服务账号兜底） */
  yaoyue: {
    apiBase: String(process.env.YAOYUE_API_BASE || 'https://yaoyue.atuofuture.com').replace(/\/$/, ''),
    username: String(process.env.YAOYUE_BOT_USERNAME || '').trim(),
    password: String(process.env.YAOYUE_BOT_PASSWORD || ''),
    defaultCampusId: Number(process.env.YAOYUE_DEFAULT_CAMPUS_ID || 0) || 0,
  },

  oss: {
    region: process.env.OSS_REGION || 'oss-cn-shanghai',
    accessKeyId: process.env.OSS_ACCESS_KEY_ID,
    accessKeySecret: process.env.OSS_ACCESS_KEY_SECRET,
    bucket: process.env.OSS_BUCKET,
    endpoint: process.env.OSS_ENDPOINT,
    /** 桶内一级目录；官网新闻图用 website/，其它业务可改 meeting/ 等 */
    prefix: process.env.OSS_PREFIX || 'website/',
    useHttps: String(process.env.OSS_USE_HTTPS || 'true').toLowerCase() !== 'false',
    /** 可选：CDN / 自定义域名，如 https://file.atuofuture.com ；不填则用 bucket.endpoint 默认公网地址 */
    publicBaseUrl: process.env.OSS_PUBLIC_BASE_URL || '',
  },
}
