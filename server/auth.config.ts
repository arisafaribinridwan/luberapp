import { defineServerAuth } from '@nuxtjs/better-auth/config'
import { drizzleAdapter } from '@better-auth/drizzle-adapter/relations-v2'
import { admin } from 'better-auth/plugins'
import { db } from './database'
import * as schema from './database/schema/auth'
import { ac, adminRoles, defaultRole, roles } from '../shared/auth/permissions'
import { auditAuthEvent } from './services/audit-auth-hooks'
import { eq } from 'drizzle-orm'
import { member } from './database/schema/member'
import { createError } from 'h3'

// Hook "after" berjalan untuk SETIAP pemanggilan endpoint better-auth, termasuk
// get-session yang dipanggil requireUserSession di tiap request API. Audit hanya
// event yang bermakna.
const AUDITED_PREFIXES = ['/sign-in', '/sign-out', '/admin', '/change-password', '/reset-password']

export default defineServerAuth({
  appName: 'Luber',
  database: drizzleAdapter(db, { provider: 'sqlite', schema }),
  emailAndPassword: {
    enabled: true,
    disableSignUp: true
  },
  session: {
    expiresIn: 60 * 60, // 1 jam
    updateAge: 60 * 5,
    // Menghindari query sesi+user ke DB di setiap request. Konsekuensi: ban/ubah role
    // baru berlaku maksimal setelah maxAge (di sini 1 menit). Sesuaikan kebutuhan.
    cookieCache: { enabled: true, maxAge: 60 }
  },
  hooks: {
    before: async (context) => {
      const authContext = context as unknown as { path?: string, body?: { email?: unknown } }
      if (authContext.path !== '/sign-in/email' || typeof authContext.body?.email !== 'string') return
      const [linked] = await db.select({ status: member.status }).from(member)
        .innerJoin(schema.user, eq(member.userId, schema.user.id))
        .where(eq(schema.user.email, authContext.body.email.toLowerCase()))
        .limit(1)
      if (linked?.status === 'INACTIVE') throw createError({ statusCode: 403, statusMessage: 'Akun tidak aktif' })
    },
    after: async (context) => {
      const path = (context as unknown as { path?: string }).path
      if (!AUDITED_PREFIXES.some(prefix => path?.startsWith(prefix))) return {}
      // Jangan blokir response karena penulisan audit; kegagalan audit tidak boleh menggagalkan login.
      void auditAuthEvent(context).catch(error => console.error('[audit] gagal mencatat event auth', error))
      return {}
    }
  },
  plugins: [admin({ ac, roles, defaultRole, adminRoles })]
})
