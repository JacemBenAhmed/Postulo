// Postulo browser extension: opens Postulo's "New application" page with the current job offer.
// Postulo then imports the page from its link (or uses the selected text, when there is some).

const DEFAULT_URL = 'http://localhost:5173';

async function postuloUrl() {
  const { postuloUrl } = await chrome.storage.sync.get('postuloUrl');
  return (postuloUrl || DEFAULT_URL).replace(/\/$/, '');
}

async function selectedText(tabId) {
  try {
    const [res] = await chrome.scripting.executeScript({ target: { tabId }, func: () => String(window.getSelection() ?? '') });
    return (res?.result || '').trim();
  } catch {
    return ''; // pages the extension can't read (chrome://, the web store…)
  }
}

async function sendToPostulo(tab, text) {
  if (!tab?.url || !/^https?:/.test(tab.url)) return;
  const params = new URLSearchParams({ url: tab.url });
  // Long selections are cut so the address stays under browser limits; Postulo can still read the page itself.
  if (text && text.length >= 40) params.set('text', text.slice(0, 12000));
  chrome.tabs.create({ url: `${await postuloUrl()}/new?${params}` });
}

chrome.action.onClicked.addListener(async (tab) => sendToPostulo(tab, await selectedText(tab.id)));

chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.create({ id: 'postulo-save', title: 'Save this job to Postulo', contexts: ['page', 'selection', 'link'] });
});

chrome.contextMenus.onClicked.addListener((info, tab) => {
  if (info.menuItemId !== 'postulo-save') return;
  const target = info.linkUrl ? { ...tab, url: info.linkUrl } : tab;
  void sendToPostulo(target, info.linkUrl ? '' : info.selectionText || '');
});
