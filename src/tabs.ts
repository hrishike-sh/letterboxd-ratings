const netflix = "https://www.netflix.com/*";
const attaching = new Map<number, Promise<void>>();

async function connect(tabId: number) {
  try {
    if (await chrome.tabs.sendMessage(tabId, { type: "ping" })) return;
  } catch { /* The tab predates this installation. */ }
  const target = { tabId };
  await chrome.scripting.insertCSS({ target, files: ["content.css"] });
  await chrome.scripting.executeScript({ target, files: ["netflix.js"] });
}

export function attach(tabId: number) {
  const active = attaching.get(tabId);
  if (active) return active;
  const task = connect(tabId).finally(() => attaching.delete(tabId));
  attaching.set(tabId, task);
  return task;
}

export function registerTabs() {
  const restore = async () => {
    const tabs = await chrome.tabs.query({ url: netflix });
    await Promise.allSettled(tabs.filter(tab => tab.id && !tab.discarded).map(tab => attach(tab.id!)));
  };
  chrome.runtime.onInstalled.addListener(restore);
  chrome.runtime.onStartup.addListener(restore);
  chrome.tabs.onActivated.addListener(async ({ tabId }) => {
    const tab = await chrome.tabs.get(tabId).catch(() => undefined);
    if (tab?.url?.startsWith("https://www.netflix.com/")) await attach(tabId).catch(() => {});
  });
}
