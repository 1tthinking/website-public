// Decrypt a single archived article locally. Neither the code nor the key is sent to a server.
(() => {
  const form = document.getElementById("course-unlock");
  const field = document.getElementById("course-passcode");
  const submit = form.querySelector("button");
  const keep = document.getElementById("keep-course");
  const status = document.getElementById("unlock-status");
  const archive = JSON.parse(document.getElementById("course-archive").textContent);
  const decode = text => Uint8Array.from(atob(text), c => c.charCodeAt(0));
  const encoder = new TextEncoder();
  const storageKey = "course:" + archive.salt;
  form.hidden = false;

  if (!window.crypto?.subtle) {
    field.disabled = submit.disabled = keep.disabled = true;
    status.textContent = "Open this page over HTTPS or on localhost to unlock the course.";
    return;
  }

  async function deriveKey(passcode) {
    const base = await crypto.subtle.importKey("raw", encoder.encode(passcode), "PBKDF2", false, ["deriveBits"]);
    const bits = await crypto.subtle.deriveBits({
      name: "PBKDF2", hash: "SHA-256", salt: decode(archive.salt), iterations: archive.iterations
    }, base, 256);
    return new Uint8Array(bits);
  }

  async function openArticle(bytes) {
    const key = await crypto.subtle.importKey("raw", bytes, "AES-GCM", false, ["decrypt"]);
    const html = await crypto.subtle.decrypt({
      name: "AES-GCM", iv: decode(archive.iv), additionalData: encoder.encode(archive.path)
    }, key, decode(archive.ciphertext));
    const doc = new DOMParser().parseFromString(new TextDecoder().decode(html), "text/html");
    const article = doc.getElementById("content");
    if (!article) throw new Error("Missing course content");
    field.value = "";
    document.getElementById("content").replaceWith(article);
    article.focus({ preventScroll: true });
    document.getElementById(location.hash.slice(1))?.scrollIntoView();
  }

  form.addEventListener("submit", async event => {
    event.preventDefault();
    submit.disabled = true;
    field.removeAttribute("aria-invalid");
    status.textContent = "Unlocking…";
    try {
      const key = await deriveKey(field.value.trim());
      await openArticle(key);
      if (keep.checked) {
        try { sessionStorage.setItem(storageKey, btoa(String.fromCharCode(...key))); }
        catch { /* Storage can be disabled. The current page is already open. */ }
      }
    } catch {
      status.textContent = "That passcode didn’t unlock this course. Check the course and term, then try again.";
      field.setAttribute("aria-invalid", "true");
      field.focus();
      field.select();
    } finally {
      submit.disabled = false;
    }
  });

  // A course and its assignments share a salt, so one opt-in unlock covers both.
  try {
    const saved = sessionStorage.getItem(storageKey);
    if (saved) openArticle(decode(saved)).catch(() => sessionStorage.removeItem(storageKey));
  } catch {
    keep.parentElement.hidden = true;
  }
})();
