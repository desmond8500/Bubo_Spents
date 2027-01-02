// Clic sur l'icône : ouvre le panneau et donne accès à la page affichée (permission « activeTab »).
browser.action.onClicked.addListener((tab) => {
  // À appeler sans attendre : Firefox n'accepte l'ouverture que pendant le clic.
  if (browser.sidebarAction) browser.sidebarAction.open()
  else browser.tabs.create({ url: browser.runtime.getURL(`panel.html?tab=${tab.id}`) })
  browser.runtime.sendMessage({ type: 'bubo:refresh' }).catch(() => {}) // panneau pas encore ouvert
})
