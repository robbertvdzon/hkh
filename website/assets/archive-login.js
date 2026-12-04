// Both archive entry points use the same Google login and preserve anonymous questions.
async function renderArchiveLogin(container, onLogin) {
  container.textContent = "Google-login wordt geladen…";
  try {
    const config = await (await fetch("/assets/google.json")).json();
    if (!window.google?.accounts?.id) {
      await new Promise((resolve, reject) => {
        const script = document.createElement("script");
        script.src = "https://accounts.google.com/gsi/client";
        script.onload = resolve;
        script.onerror = reject;
        document.head.append(script);
      });
    }
    google.accounts.id.initialize({
      client_id: config.googleClientId,
      callback: async ({ credential }) => {
        try {
          const response = await fetch(apiUrl("/api/auth/google"), {
            method: "POST",
            credentials: "include",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ idToken: credential }),
          });
          if (!response.ok) throw Error();
          const { token } = await response.json();
          if (!token) throw Error();
          sessionStorage.setItem("archief-account", token);
          try {
            await fetch(apiUrl("/api/ai-search/sessions/claim"), {
              method: "POST",
              credentials: "include",
              headers: { Authorization: "Bearer " + token },
            });
          } finally {
            updateAccountLink();
            await onLogin();
          }
        } catch {
          if (!sessionStorage.getItem("archief-account")) {
            showRetry("Inloggen is niet gelukt.");
          }
        }
      },
    });
    container.replaceChildren();
    google.accounts.id.renderButton(container, { locale: "nl", size: "large" });
  } catch {
    showRetry("Google-login is momenteel niet bereikbaar.");
  }
  function showRetry(message) {
    const retry = document.createElement("button");
    retry.textContent = "Opnieuw proberen";
    retry.className = "secondary";
    retry.onclick = () => renderArchiveLogin(container, onLogin);
    container.replaceChildren(document.createTextNode(message + " "), retry);
  }
}
