import type { CapacitorConfig } from '@capacitor/cli'

const config: CapacitorConfig = {
  appId: 'com.bubo.spents',
  appName: 'Bubo Spents',
  webDir: 'dist',
  plugins: {
    // Rappels : voir src/services/reminders.ts ; l'icône vient de assets/android-res.
    LocalNotifications: { smallIcon: 'ic_stat_bubo', iconColor: '#4340A6' },
  },
}

export default config
