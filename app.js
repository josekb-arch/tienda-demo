(function () {
  const menuBtn = document.querySelector(".menu-btn");
  const nav = document.querySelector("#menu");
  if (menuBtn && nav) {
    menuBtn.addEventListener("click", () => {
      const open = nav.classList.toggle("is-open");
      menuBtn.setAttribute("aria-expanded", open ? "true" : "false");
      menuBtn.setAttribute("aria-label", open ? "Cerrar menú" : "Abrir menú");
    });
    nav.querySelectorAll("a").forEach((a) => {
      a.addEventListener("click", () => {
        nav.classList.remove("is-open");
        menuBtn.setAttribute("aria-expanded", "false");
      });
    });
  }

  const modal = document.getElementById("modal");
  if (!modal) return;
  const img = document.getElementById("modal-img");
  const title = document.getElementById("modal-title");
  const typ = document.getElementById("modal-type");
  const price = document.getElementById("modal-price");
  const desc = document.getElementById("modal-desc");
  const link = document.getElementById("modal-link");

  function close() {
    modal.hidden = true;
    document.body.style.overflow = "";
  }
  function openFrom(card) {
    title.textContent = card.dataset.title || "";
    typ.textContent = card.dataset.type || "";
    price.textContent = card.dataset.price || "";
    desc.textContent = card.dataset.desc || "Sin descripción en Shopify.";
    img.src = card.dataset.img || "";
    img.alt = card.dataset.alt || card.dataset.title || "";
    link.href = card.dataset.url || "#";
    modal.hidden = false;
    document.body.style.overflow = "hidden";
    modal.querySelector(".modal-close").focus();
  }

  document.querySelectorAll(".card").forEach((card) => {
    card.querySelector(".card-hit").addEventListener("click", () => openFrom(card));
  });
  modal.querySelectorAll("[data-close]").forEach((el) => el.addEventListener("click", close));
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && !modal.hidden) close();
  });
})();
