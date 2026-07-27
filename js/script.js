const grid = document.querySelector("#card-grid");
const filters = document.querySelector(".filters");
const sortSelect = document.querySelector("#sort");
const caseTotal = document.querySelector("#case-total");
const listTotal = document.querySelector("#list-total");
const menuButton = document.querySelector(".menu-toggle");
const nav = document.querySelector(".main-nav");
const siteHeader = document.querySelector(".site-header");
let siteData = window.BRAND_MATCHING_DATA || { tags: [], cases: [] };
let activeFilter = "all";

function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function updateHeaderSize() {
  siteHeader.classList.toggle("is-compact", window.scrollY > 32);
}

function renderFilters() {
  filters.querySelectorAll('[data-filter]:not([data-filter="all"])').forEach((button) => button.remove());
  siteData.tags.forEach((tag) => {
    const button = document.createElement("button");
    button.type = "button";
    button.dataset.filter = tag.id;
    button.setAttribute("aria-pressed", "false");
    button.textContent = tag.label;
    filters.appendChild(button);
  });
}

async function refreshSiteData() {
  if (location.protocol === "file:") return;
  try {
    const response = await fetch("/api/state", { cache: "no-store" });
    if (!response.ok) return;
    siteData = await response.json();
    if (activeFilter !== "all" && !siteData.tags.some((tag) => tag.id === activeFilter)) activeFilter = "all";
    renderFilters();
    const activeButton = filters.querySelector(`[data-filter="${activeFilter}"]`) || filters.querySelector('[data-filter="all"]');
    selectFilter(activeButton);
  } catch {
    // The static site remains usable when the local manager is not running.
  }
}

function renderCards() {
  const direction = sortSelect.value === "latest" ? -1 : 1;
  const tagLabels = new Map(siteData.tags.map((tag) => [tag.id, tag.label]));
  const visibleCases = siteData.cases
    .filter((item) => activeFilter === "all" || item.category === activeFilter)
    .sort((a, b) => a.date.localeCompare(b.date) * direction);

  caseTotal.textContent = String(siteData.cases.length);
  listTotal.setAttribute("aria-label", `총 ${siteData.cases.length}개의 제작 사례`);

  grid.innerHTML = visibleCases.map((item) => {
    const href = item.url || "#";
    const linkAttrs = item.url ? ' target="_blank" rel="noopener noreferrer"' : ' aria-disabled="true"';
    return `<a class="case-card" data-category="${escapeHtml(item.category)}" data-date="${escapeHtml(item.date)}" href="${escapeHtml(href)}"${linkAttrs}>
      <div class="case-image"><img src="${escapeHtml(item.thumbnail)}" alt="${escapeHtml(item.exhibition)} 화면"></div>
      <div class="card-meta"><time>${escapeHtml(item.date.replace("-", "."))}</time><span>${escapeHtml(tagLabels.get(item.category) || item.category)}</span></div>
      <h3>${escapeHtml(item.exhibition)}</h3><p>${escapeHtml(item.service)}</p>
    </a>`;
  }).join("");

  if (!visibleCases.length) {
    grid.innerHTML = '<p class="empty-cases">등록된 제작 사례가 없습니다.</p>';
  }
}

function selectFilter(button) {
  filters.querySelectorAll("[data-filter]").forEach((item) => {
    const selected = item === button;
    item.classList.toggle("active", selected);
    item.setAttribute("aria-pressed", String(selected));
  });
  activeFilter = button.dataset.filter;
  renderCards();
}

window.addEventListener("scroll", updateHeaderSize, { passive: true });
window.addEventListener("focus", refreshSiteData);
filters.addEventListener("click", (event) => {
  const button = event.target.closest("[data-filter]");
  if (button) selectFilter(button);
});
sortSelect.addEventListener("change", renderCards);

menuButton.addEventListener("click", () => {
  const isOpen = menuButton.getAttribute("aria-expanded") === "true";
  menuButton.setAttribute("aria-expanded", String(!isOpen));
  nav.classList.toggle("open", !isOpen);
});

nav.addEventListener("click", (event) => {
  if (event.target.matches("a")) {
    menuButton.setAttribute("aria-expanded", "false");
    nav.classList.remove("open");
  }
});

sortSelect.value = "latest";
renderFilters();
renderCards();
updateHeaderSize();
