// North Roast — minimal theme runtime.
// Patterns:
//  - motion: subtle (IO reveals only; no scroll-pin / GSAP)
//  - interactions: hover-color-shift on links, no card-lift
//  - cart: drawer, custom element
//  - form: AJAX add-to-cart, magazine-style feedback

// --- Reveal on scroll ---
(function () {
  if (!("IntersectionObserver" in window)) return;
  const io = new IntersectionObserver((entries) => {
    for (const e of entries) {
      if (e.isIntersecting) {
        e.target.classList.add("nr-reveal--shown");
        io.unobserve(e.target);
      }
    }
  }, { rootMargin: "0px 0px -8% 0px", threshold: 0.04 });
  document.querySelectorAll(".nr-reveal").forEach((el) => io.observe(el));
})();

// --- Cart store ---
const cart = {
  data: null,
  listeners: new Set(),
  async refresh() {
    try {
      const res = await fetch("/cart.js", { headers: { Accept: "application/json" } });
      this.data = await res.json();
      this.listeners.forEach((fn) => fn(this.data));
    } catch (e) { console.warn("[margin] cart refresh failed", e); }
    return this.data;
  },
  subscribe(fn) { this.listeners.add(fn); return () => this.listeners.delete(fn); },
};
window.Margin = Object.freeze({ cart });
cart.refresh();

// --- Cart drawer ---
class NrCartDrawer extends HTMLElement {
  connectedCallback() {
    this.innerHTML = `
      <div class="nr-cart-drawer__scrim" data-close></div>
      <aside class="nr-cart-drawer__panel" role="dialog" aria-label="Cart">
        <header class="nr-cart-drawer__head">
          <span class="nr-eyebrow">Your basket</span>
          <button data-close aria-label="Close" class="nr-link">close</button>
        </header>
        <ul class="nr-cart-drawer__items"></ul>
        <footer class="nr-cart-drawer__foot">
          <div style="display:flex;justify-content:space-between;">
            <span class="nr-eyebrow">Subtotal</span>
            <strong class="nr-h3" data-subtotal>—</strong>
          </div>
          <a href="/checkout" class="nr-btn">Checkout</a>
        </footer>
      </aside>
    `;
    this.querySelectorAll("[data-close]").forEach((el) =>
      el.addEventListener("click", () => this.close()));
    this.unsubscribe = cart.subscribe((c) => this.render(c));
    if (cart.data) this.render(cart.data);
    document.addEventListener("margin:open-cart", () => this.open());
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && this.classList.contains("is-open")) this.close();
    });
  }
  disconnectedCallback() { this.unsubscribe?.(); }
  open()  { this.classList.add("is-open"); document.body.style.overflow = "hidden"; }
  close() { this.classList.remove("is-open"); document.body.style.overflow = ""; }
  render(c) {
    if (!c) return;
    const list = this.querySelector(".nr-cart-drawer__items");
    if (c.item_count === 0) {
      list.innerHTML = `<li style="padding:1.5rem;color:var(--nr-ink-muted);">Empty for now. <a class="nr-link" href="/collections/all">Browse the catalogue</a></li>`;
    } else {
      list.innerHTML = c.items.map((i) => `
        <li class="nr-cart-drawer__item" data-key="${i.key}">
          ${i.image ? `<img src="${i.image}" alt="">` : ""}
          <div>
            <a href="${i.url}" class="nr-h3" style="font-size:1rem;">${i.product_title}</a>
            <small style="color:var(--nr-ink-muted);font-size:0.75rem;display:block;margin-top:4px;">${i.variant_title === "Default Title" ? "" : i.variant_title}</small>
            <div style="margin-top:0.5rem;display:flex;gap:0.5rem;align-items:center;font-size:0.875rem;">
              <button data-q="-" style="border:1px solid var(--nr-rule);width:22px;height:22px;">−</button>
              <span>${i.quantity}</span>
              <button data-q="+" style="border:1px solid var(--nr-rule);width:22px;height:22px;">+</button>
              <button data-q="0" style="margin-left:auto;text-decoration:underline;color:var(--nr-ink-muted);font-size:0.75rem;">remove</button>
            </div>
          </div>
          <strong style="font-family:var(--nr-serif);">${(i.line_price / 100).toFixed(2)}</strong>
        </li>
      `).join("");
    }
    this.querySelector("[data-subtotal]").textContent =
      `${(c.total_price / 100).toFixed(2)} ${c.currency}`;
    list.querySelectorAll(".nr-cart-drawer__item").forEach((row) => {
      row.querySelectorAll("button[data-q]").forEach((btn) => {
        btn.addEventListener("click", async () => {
          const key = row.dataset.key;
          const current = c.items.find((x) => x.key === key)?.quantity || 0;
          const op = btn.dataset.q;
          const qty = op === "0" ? 0 : op === "+" ? current + 1 : current - 1;
          await fetch("/cart/change.js", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ id: key, quantity: qty }),
          });
          await cart.refresh();
        });
      });
    });
  }
}
customElements.define("nr-cart-drawer", NrCartDrawer);

// --- Product form ---
class NrProductForm extends HTMLElement {
  connectedCallback() {
    const form = this.querySelector("form[action$='/cart/add']");
    if (!form) return;
    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      const fd = new FormData(form);
      const btn = form.querySelector("[type=submit]");
      btn?.setAttribute("disabled", "");
      try {
        const res = await fetch("/cart/add.js", { method: "POST", body: fd, headers: { Accept: "application/json" } });
        if (!res.ok) throw await res.json();
        await cart.refresh();
        document.dispatchEvent(new CustomEvent("margin:open-cart"));
      } catch (err) {
        console.warn("[margin] add-to-cart failed", err);
        alert(err?.description || err?.message || "Could not add to basket.");
      } finally {
        btn?.removeAttribute("disabled");
      }
    });
  }
}
customElements.define("nr-product-form", NrProductForm);

// --- Cart toggle ---
document.addEventListener("click", (e) => {
  const t = e.target.closest("[data-cart-toggle]");
  if (t) {
    e.preventDefault();
    document.dispatchEvent(new CustomEvent("margin:open-cart"));
  }
});
