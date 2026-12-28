// Reveals the eye buttons, which stay hidden when JavaScript is off.
for (const button of document.querySelectorAll("[data-toggle-password]")) {
  const input = document.getElementById(button.getAttribute("aria-controls"));

  const setVisible = (isVisible) => {
    const action = isVisible ? "Ocultar" : "Mostrar";
    input.type = isVisible ? "text" : "password";
    button.dataset.visible = String(isVisible);
    button.setAttribute("aria-label", `${action}: ${button.dataset.togglePassword}`);
  };

  button.addEventListener("click", () => {
    setVisible(input.type === "password");
  });

  // Browsers only offer to save the password, and never list it as plain text, for password fields.
  input.form.addEventListener("submit", () => {
    setVisible(false);
  });

  setVisible(false);
  button.hidden = false;
}

const pixelsForm = document.querySelector("[data-pixels-form]");

if (pixelsForm) {
  const notice = pixelsForm.querySelector("[data-unsaved-notice]");
  // data-saved holds the saved value, which differs from the initial one after a refused save.
  const fields = [...pixelsForm.querySelectorAll("[data-saved]")];
  const switchTexts = {
    state: { on: "Ligado", off: "Pausado" },
    access: { on: "A cliente vê e troca", off: "A cliente não vê" },
  };
  let isSaving = false;

  const currentValue = (field) => {
    if (field.type === "checkbox") return field.checked ? field.value : "";
    return field.value.trim();
  };
  const hasChanges = () => fields.some((field) => currentValue(field) !== field.dataset.saved);

  const refresh = () => {
    for (const text of pixelsForm.querySelectorAll("[data-switch-text]")) {
      const { on, off } = switchTexts[text.dataset.switchText];
      text.textContent = text.parentElement.querySelector("input").checked ? on : off;
    }
    const message = hasChanges()
      ? "Alterações não salvas. Toque em Salvar pixels para valer na página."
      : "";
    // Writing the same text again would make screen readers repeat it on every key.
    if (notice.textContent !== message) notice.textContent = message;
  };

  pixelsForm.addEventListener("input", refresh);
  pixelsForm.addEventListener("submit", () => {
    isSaving = true;
  });
  // Coming back with the browser button may restore the page as it was left.
  window.addEventListener("pageshow", () => {
    isSaving = false;
    refresh();
  });
  window.addEventListener("beforeunload", (event) => {
    if (!isSaving && hasChanges()) event.preventDefault();
  });

  refresh();
}
