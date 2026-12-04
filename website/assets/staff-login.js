(async () => {
  const panel = document.querySelector("#staff");
  const key = "archief-account";
  async function api(path, body) {
    const headers = {};
    const token = sessionStorage.getItem(key);
    if (token) headers.Authorization = "Bearer " + token;
    if (body) headers["Content-Type"] = "application/json";
    const response = await fetch(apiUrl(path), {
      method: body ? "POST" : "GET",
      headers,
      body: body ? JSON.stringify(body) : undefined,
    });
    if (response.status === 401) {
      sessionStorage.removeItem(key);
      throw Error(
        "Uw sessie is verlopen. Laad de pagina opnieuw om in te loggen.",
      );
    }
    const result = await response.json();
    if (!response.ok)
      throw Error(result.error || "Het archief is tijdelijk niet bereikbaar.");
    return result;
  }
  const logout = document.querySelector("#staff-logout");
  logout.onclick = async () => {
    logout.disabled = true;
    try {
      await api("/api/auth/logout", {});
    } finally {
      sessionStorage.removeItem(key);
      location.reload();
    }
  };
  async function showResearch() {
    logout.hidden = false;
    await mountStaffResearch(panel, api, location.origin);
  }
  if (sessionStorage.getItem(key)) {
    await showResearch();
    return;
  }
  const login = document.createElement("div");
  panel.append(login);
  try {
    const config = await (await fetch("/assets/google.json")).json();
    await new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = "https://accounts.google.com/gsi/client";
      script.onload = resolve;
      script.onerror = reject;
      document.head.append(script);
    });
    google.accounts.id.initialize({
      client_id: config.googleClientId,
      callback: async ({ credential }) => {
        try {
          const user = await api("/api/auth/google", { idToken: credential });
          sessionStorage.setItem(key, user.token);
          await showResearch();
        } catch (error) {
          login.textContent = error.message;
        }
      },
    });
    google.accounts.id.renderButton(login, { locale: "nl", size: "large" });
  } catch {
    login.textContent =
      "Google-login is momenteel niet bereikbaar. Probeer het later opnieuw.";
  }
})();
