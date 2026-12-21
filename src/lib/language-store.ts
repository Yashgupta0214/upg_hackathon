import type { Language } from "@/lib/translations";

const storageKey = "safesos-language";
const changeEvent = "safesos-language-change";

export function subscribeToLanguage(onChange: () => void) {
  window.addEventListener("storage", onChange);
  window.addEventListener(changeEvent, onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener(changeEvent, onChange);
  };
}

export function getLanguageSnapshot(): Language {
  try {
    const stored = window.localStorage.getItem(storageKey);
    return stored === "hi" || stored === "mr" ? stored : "en";
  } catch {
    return "en";
  }
}

export function getLanguageServerSnapshot(): Language {
  return "en";
}

export function saveLanguage(language: Language) {
  try {
    window.localStorage.setItem(storageKey, language);
  } catch {
    return;
  }
  window.dispatchEvent(new Event(changeEvent));
}
