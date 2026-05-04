chrome.action.onClicked.addListener(async tab => {
  const newWindow = await chrome.windows.create({
    url: chrome.runtime.getURL('src/window/window.html'),
    type: 'normal', width: 1200, height: 800, focused: true,
  });
  chrome.storage.session.set({ [`window_${newWindow.id}_originalTab`]: tab.id });
});

chrome.windows.onRemoved.addListener(windowId => {
  chrome.storage.session.remove(`window_${windowId}_originalTab`);
});

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.type === 'CHECK_AUTH') {
    sendResponse({ authenticated: true });
    return true;
  }
});

chrome.runtime.onStartup.addListener(() => { console.log('Extension started'); });
chrome.runtime.onInstalled.addListener(e => {
  if (e.reason === 'install') console.log('Extension installed');
  else if (e.reason === 'update') console.log('Extension updated');
});
