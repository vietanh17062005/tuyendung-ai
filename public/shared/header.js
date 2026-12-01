(function() {
  const header = document.querySelector("[data-shared-header]");
  if (!header) return;

  const parts = {
    title: header.firstElementChild,
    search: header.querySelector(".tim-kiem, .tim-kiem-topbar"),
    ai: header.querySelector(".nut-ai"),
    notifications: header.querySelector(".thong-bao-wrap"),
    account: header.querySelector(".tai-khoan, .thong-tin-admin"),
  };

  header.classList.add("header-chung");
  header.innerHTML = `
    <div class="header-chung-title"></div>
    <div class="topbar-actions header-chung-actions">
      <div class="header-chung-search"></div>
      <div class="header-chung-ai"></div>
      <div class="header-chung-notifications"></div>
      <div class="header-chung-account"></div>
    </div>
  `;

  const slots = {
    title: ".header-chung-title",
    search: ".header-chung-search",
    ai: ".header-chung-ai",
    notifications: ".header-chung-notifications",
    account: ".header-chung-account",
  };

  Object.entries(parts).forEach(([name, element]) => {
    const slot = header.querySelector(slots[name]);
    if (element && slot) slot.appendChild(element);
    else if (slot) slot.remove();
  });
})();
