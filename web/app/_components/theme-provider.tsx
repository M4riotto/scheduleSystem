"use client";

import React, { createContext, useContext, useEffect, useSyncExternalStore } from "react";

type Theme = "dark" | "light";

interface ThemeContextType {
  theme: Theme;
  toggleTheme: () => void;
  setTheme: (theme: Theme) => void;
}

const ThemeContext = createContext<ThemeContextType | undefined>(undefined);

const THEME_STORAGE_KEY = "theme";
const themeChangeListeners = new Set<() => void>();

/** Aplica o tema no <html> (classe, data-theme e color-scheme) */
function applyThemeToDocument(themeToApply: Theme) {
  const rootElement = document.documentElement;
  const oppositeTheme: Theme = themeToApply === "dark" ? "light" : "dark";
  rootElement.classList.add(themeToApply);
  rootElement.classList.remove(oppositeTheme);
  rootElement.setAttribute("data-theme", themeToApply);
  rootElement.style.colorScheme = themeToApply;
}

/** Tema salvo no navegador (padrão: claro — azul com off-white) */
function readStoredTheme(): Theme {
  return localStorage.getItem(THEME_STORAGE_KEY) === "dark" ? "dark" : "light";
}

/** No servidor não existe localStorage: renderiza sempre o tema padrão */
function readServerTheme(): Theme {
  return "light";
}

function subscribeToThemeChanges(onThemeChange: () => void) {
  themeChangeListeners.add(onThemeChange);
  // Mantém abas abertas sincronizadas
  window.addEventListener("storage", onThemeChange);
  return () => {
    themeChangeListeners.delete(onThemeChange);
    window.removeEventListener("storage", onThemeChange);
  };
}

function saveTheme(newTheme: Theme) {
  localStorage.setItem(THEME_STORAGE_KEY, newTheme);
  applyThemeToDocument(newTheme);
  themeChangeListeners.forEach((notifyListener) => notifyListener());
}

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const theme = useSyncExternalStore(subscribeToThemeChanges, readStoredTheme, readServerTheme);

  // Sincroniza o DOM com o tema salvo (sem setState dentro do efeito)
  useEffect(() => {
    applyThemeToDocument(theme);
  }, [theme]);

  function toggleTheme() {
    saveTheme(theme === "dark" ? "light" : "dark");
  }

  return (
    <ThemeContext.Provider value={{ theme, toggleTheme, setTheme: saveTheme }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  const context = useContext(ThemeContext);
  if (!context) {
    throw new Error("useTheme must be used within a ThemeProvider");
  }
  return context;
}
