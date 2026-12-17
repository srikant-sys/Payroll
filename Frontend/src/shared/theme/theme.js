const THEME_STORAGE_KEY = "ihrms-theme";
const DEFAULT_THEME = "blue";
const VALID_THEMES = new Set(["blue", "green"]);

export function getTheme() {
  if (typeof window === "undefined") return DEFAULT_THEME;
  const stored = window.localStorage.getItem(THEME_STORAGE_KEY);
  return VALID_THEMES.has(stored) ? stored : DEFAULT_THEME;
}

export function setTheme(theme) {
  const nextTheme = VALID_THEMES.has(theme) ? theme : DEFAULT_THEME;
  document.documentElement.dataset.theme = nextTheme;
  window.localStorage.setItem(THEME_STORAGE_KEY, nextTheme);
  return nextTheme;
}

export function initTheme() {
  const theme = getTheme();
  document.documentElement.dataset.theme = theme;
  return theme;
}

export const availableThemes = ["blue", "green"];
