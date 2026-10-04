// Com Side Panel (Chrome/Edge/Brave recentes), o clique no ícone abre o painel
// fixo à direita, dividindo a tela com o Google Maps. Sem suporte, abre uma janela.
if (chrome.sidePanel && chrome.sidePanel.setPanelBehavior) {
  chrome.sidePanel
    .setPanelBehavior({ openPanelOnActionClick: true })
    .catch((err) => console.error('sidePanel behavior error:', err));
} else {
  chrome.action.onClicked.addListener(async (tab) => {
    const newWindow = await chrome.windows.create({
      url: chrome.runtime.getURL('src/window/window.html'),
      type: 'normal', width: 1200, height: 800, focused: true,
    });
    chrome.storage.session.set({ [`window_${newWindow.id}_originalTab`]: tab.id });
  });

  chrome.windows.onRemoved.addListener((windowId) => {
    chrome.storage.session.remove(`window_${windowId}_originalTab`);
  });
}
