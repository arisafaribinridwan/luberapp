const protectedPrefixes = ['/dashboard', '/members', '/transactions', '/transfers', '/profile', '/admin']

export default defineNuxtRouteMiddleware(async (to) => {
  if (!protectedPrefixes.some(prefix => to.path === prefix || to.path.startsWith(`${prefix}/`))) return

  const { ready, loggedIn, user, fetchSession } = useUserSession()
  if (!ready.value) await fetchSession()
  if (!loggedIn.value) return navigateTo('/?expired=1')

  const adminOnly = ['/admin']
  if (adminOnly.some(prefix => to.path === prefix || to.path.startsWith(`${prefix}/`)) && user.value?.role !== 'admin') {
    return navigateTo('/403')
  }
})
