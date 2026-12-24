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
