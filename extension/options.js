const input = document.getElementById('url');
const status = document.getElementById('status');
chrome.storage.sync.get('postuloUrl').then(({ postuloUrl }) => (input.value = postuloUrl || 'http://localhost:5173'));
document.getElementById('save').addEventListener('click', async () => {
  const value = input.value.trim().replace(/\/$/, '');
  if (!/^https?:\/\//.test(value)) {
    status.textContent = 'Enter a full address (http:// or https://).';
    return;
  }
  await chrome.storage.sync.set({ postuloUrl: value });
  status.textContent = 'Saved.';
});
