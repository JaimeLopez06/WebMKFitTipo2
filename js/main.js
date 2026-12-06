const menuToggle = document.querySelector(".menu-toggle");
const primaryNav = document.querySelector("#primary-nav");

function closeMenu() {
  if (!menuToggle || !primaryNav) return;
  menuToggle.setAttribute("aria-expanded", "false");
  primaryNav.classList.remove("is-open");
  document.body.classList.remove("menu-open");
}

if (menuToggle && primaryNav) {
  menuToggle.addEventListener("click", () => {
    const isOpen = menuToggle.getAttribute("aria-expanded") === "true";
    menuToggle.setAttribute("aria-expanded", String(!isOpen));
    primaryNav.classList.toggle("is-open", !isOpen);
    document.body.classList.toggle("menu-open", !isOpen);
  });

  primaryNav.addEventListener("click", (event) => {
    if (event.target instanceof Element && event.target.closest("a")) closeMenu();
  });

  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") closeMenu();
  });
}

const revealElements = document.querySelectorAll(".reveal");
if ("IntersectionObserver" in window) {
  const revealObserver = new IntersectionObserver((entries, observer) => {
    entries.forEach((entry) => {
      if (entry.isIntersecting) {
        entry.target.classList.add("is-visible");
        observer.unobserve(entry.target);
      }
    });
  }, { threshold: 0.12 });
  revealElements.forEach((element) => revealObserver.observe(element));
} else {
  revealElements.forEach((element) => element.classList.add("is-visible"));
}

const contactForm = document.querySelector("#contact-form");
const feedback = document.querySelector("#form-feedback");
if (contactForm instanceof HTMLFormElement && feedback instanceof HTMLElement) {
  contactForm.addEventListener("submit", (event) => {
    event.preventDefault();
    feedback.classList.remove("is-error");

    const formData = new FormData(contactForm);
    const phone = String(formData.get("phone") || "").trim();
    const email = String(formData.get("email") || "").trim();
    if (!phone && !email) {
      feedback.textContent = "Añade un teléfono o un email para que podamos responderte.";
      feedback.classList.add("is-error");
      document.querySelector("#phone")?.focus();
      return;
    }

    if (!contactForm.reportValidity()) return;

    const subject = encodeURIComponent(`Solicitud de valoración MK Fit — ${formData.get("name")}`);
    const body = encodeURIComponent([
      `Nombre: ${formData.get("name")}`,
      `Teléfono / WhatsApp: ${phone || "No indicado"}`,
      `Email: ${email || "No indicado"}`,
      `Modalidad: ${formData.get("modality")}`,
      `Objetivo: ${formData.get("goal")}`,
      "",
      "Mensaje:",
      formData.get("message"),
    ].join("\n"));

    feedback.textContent = "Tu solicitud está preparada. Revisa el mensaje en tu aplicación de correo y pulsa Enviar.";
    window.location.href = `mailto:milikito98@gmail.com?subject=${subject}&body=${body}`;
  });
}

const currentYear = document.querySelector("#current-year");
if (currentYear) currentYear.textContent = String(new Date().getFullYear());
