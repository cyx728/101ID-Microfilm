// Run before styles load, including on the file:// preview.
(() => {
  const key = '101id-microfilm-appearance';
  const root = document.documentElement;
  const chrome = document.querySelector('meta[name="theme-color"]');
  const system = matchMedia('(prefers-color-scheme: dark)');
  let choice = 'system';
  function apply(value) {
    choice = value === 'dark' || value === 'light' ? value : 'system';
    const dark = choice === 'system' ? system.matches : choice === 'dark';
    root.dataset.appearance = choice;
    root.dataset.theme = dark ? 'dark' : 'light';
    chrome.content = dark ? '#100e13' : '#190b0b';
    document.querySelectorAll('[data-theme-choice]').forEach(button => {
      button.setAttribute('aria-pressed', String(button.dataset.themeChoice === choice));
    });
  }
  try { choice = localStorage.getItem(key); } catch { /* Use system settings when storage is unavailable. */ }
  apply(choice);
  system.addEventListener('change', () => { if (choice === 'system') apply(choice); });
  window.addEventListener('storage', event => {
    if (event.key === key || event.key === null) apply(event.newValue);
  });
  document.addEventListener('click', event => {
    const button = event.target.closest('[data-theme-choice]');
    if (!button) return;
    apply(button.dataset.themeChoice);
    try {
      if (choice === 'system') localStorage.removeItem(key);
      else localStorage.setItem(key, choice);
    } catch { /* Still usable for this visit. */ }
  });
})();
