import { useEffect, useState } from "react";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

// O evento `beforeinstallprompt` dispara cedo; guardamos aqui para a tela de Perfil usar depois.
let deferred: BeforeInstallPromptEvent | null = null;
let installed = false;
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((l) => l());

function isStandalone() {
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

/** Registra o service worker (só em produção) e escuta o evento de instalação. */
export function initPwa() {
  if (typeof window === "undefined") return;

  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    deferred = e as BeforeInstallPromptEvent;
    notify();
  });
  window.addEventListener("appinstalled", () => {
    deferred = null;
    installed = true;
    notify();
  });

  if (import.meta.env.PROD && "serviceWorker" in navigator) {
    const register = () => void navigator.serviceWorker.register("/sw.js").catch(() => undefined);
    if (document.readyState === "complete") register();
    else window.addEventListener("load", register, { once: true });
  }
}

export function useInstall() {
  const [, force] = useState(0);
  const [env, setEnv] = useState({ standalone: false, ios: false });

  useEffect(() => {
    const ua = navigator.userAgent;
    const ios =
      /iphone|ipad|ipod/i.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
    setEnv({ standalone: isStandalone(), ios });
    const l = () => force((n) => n + 1);
    listeners.add(l);
    return () => void listeners.delete(l);
  }, []);

  const hidden = env.standalone || installed;
  return {
    /** Android/Chrome: dá para abrir o diálogo nativo de instalação. */
    canPrompt: !hidden && deferred !== null,
    /** iPhone/iPad: só há instalação manual pelo menu Compartilhar. */
    showIosHint: !hidden && env.ios && deferred === null,
    install: async () => {
      if (!deferred) return;
      await deferred.prompt();
      await deferred.userChoice;
      deferred = null;
      notify();
    },
  };
}
