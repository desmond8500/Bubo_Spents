import { createRouter, createWebHistory } from '@ionic/vue-router'
import type { RouteRecordRaw } from 'vue-router'
import TabsPage from '../views/TabsPage.vue'
import type { EntityKey } from '../services/entities'
import { session, sessionReady } from '../services/session'

const entityRoute = (path: string, entity: EntityKey): RouteRecordRaw => ({
  path,
  component: () => import('../views/EntityPage.vue'),
  props: { entity },
})

const routes: RouteRecordRaw[] = [
  { path: '/', redirect: '/tabs/resume' },
  { path: '/login', component: () => import('../views/LoginPage.vue'), meta: { public: true } },
  { path: '/forgot-password', component: () => import('../views/ForgotPasswordPage.vue'), meta: { public: true } },
  { path: '/recherche', component: () => import('../views/SearchPage.vue') },
  { path: '/settings', component: () => import('../views/SettingsPage.vue') },
  { path: '/settings/backups', component: () => import('../views/BackupPage.vue') },
  { path: '/settings/import', component: () => import('../views/ImportPage.vue') },
  { path: '/settings/users', component: () => import('../views/UsersPage.vue'), meta: { admin: true } },
  { path: '/settings/journal', component: () => import('../views/JournalPage.vue'), meta: { admin: true } },
  {
    path: '/tabs/',
    component: TabsPage,
    children: [
      { path: '', redirect: '/tabs/resume' },
      { path: 'resume', component: () => import('../views/SummaryPage.vue') },
      entityRoute('resume/budget', 'budgets'),
      { path: 'resume/stats', component: () => import('../views/StatsPage.vue') },
      entityRoute('depenses', 'depenses'),
      entityRoute('depenses/perso', 'depenses_personnelles'),
      entityRoute('depenses/evenements', 'evenements'),
      entityRoute('depenses/charges', 'charges'),
      entityRoute('revenus', 'revenus'),
      entityRoute('emprunts', 'emprunts'),
      entityRoute('emprunts/personnes', 'personnes'),
      entityRoute('emprunts/remboursements', 'remboursements'),
      { path: 'achats', component: () => import('../views/ShoppingPage.vue') },
      { path: 'catalogue', component: () => import('../views/CatalogPage.vue') },
      // Anciennes adresses (favoris, historique).
      { path: 'catalogue/achats', redirect: '/tabs/achats' },
      { path: 'catalogue/liste', redirect: '/tabs/catalogue' },
      // Téléphone : rubriques sans onglet. Les statistiques y ont leur adresse, pour que l'onglet Résumé ne les rouvre pas.
      { path: 'plus', component: () => import('../views/MorePage.vue') },
      { path: 'plus/stats', component: () => import('../views/StatsPage.vue'), props: { back: '/tabs/plus' } },
      entityRoute('catalogue/articles', 'articles'),
      entityRoute('catalogue/categories', 'categories'),
      entityRoute('catalogue/marques', 'marques'),
      entityRoute('catalogue/fournisseurs', 'fournisseurs'),
      { path: 'cuisine', component: () => import('../views/MenuPage.vue') },
      entityRoute('cuisine/recettes', 'recettes'),
    ],
  },
]

const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes,
})

router.beforeEach(async (to) => {
  await sessionReady
  if (!to.meta.public && !session.token) return '/login'
  if (to.path === '/login' && session.token) return '/tabs/resume'
  if (to.meta.admin && (session.user?.role ?? 'membre') !== 'admin') return '/tabs/resume'
})

export default router
