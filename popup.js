const DEFAULTS = { weight: "lb", volume: "fl oz" };

chrome.storage.sync.get(DEFAULTS, (s) => {
  for (const key of Object.keys(DEFAULTS)) {
    const select = document.getElementById(key);
    select.value = s[key];
    select.addEventListener("change", () => chrome.storage.sync.set({ [key]: select.value }));
  }
});
