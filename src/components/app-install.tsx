"use client";

import { useEffect, useState } from "react";

type InstallPrompt = Event & { prompt: () => Promise<void> };

export function AppInstall() {
  const [prompt, setPrompt] = useState<InstallPrompt>();
  const [online, setOnline] = useState(true);

  useEffect(() => {
    function offer(event: Event) {
      event.preventDefault();
      setPrompt(event as InstallPrompt);
    }
    function syncConnection() { setOnline(navigator.onLine); }
    function clearPrompt() { setPrompt(undefined); }

    syncConnection();
    window.addEventListener("online", syncConnection);
    window.addEventListener("offline", syncConnection);
    window.addEventListener("beforeinstallprompt", offer);
    window.addEventListener("appinstalled", clearPrompt);
    if (process.env.NODE_ENV === "production" && "serviceWorker" in navigator) {
      void navigator.serviceWorker.register("/tilik-sw.js").catch(() => {});
    }

    return () => {
      window.removeEventListener("online", syncConnection);
      window.removeEventListener("offline", syncConnection);
      window.removeEventListener("beforeinstallprompt", offer);
      window.removeEventListener("appinstalled", clearPrompt);
    };
  }, []);

  return <div className="app-tools">
    {!online && <span role="status">Offline. Sambungkan kembali untuk mengirim perubahan.</span>}
    {prompt && <button type="button" className="text-button" onClick={async () => {
      try { await prompt.prompt(); } finally { setPrompt(undefined); }
    }}>Pasang Tilik</button>}
  </div>;
}
