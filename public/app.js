(() => {
  "use strict";

  const SVG_NS = "http://www.w3.org/2000/svg";

  const state = {
    greetings: [],
    current: 0,
    activeTab: "text",
    selectedFile: null,
    filePreviewUrl: null,
    submitting: false,
    lastFocused: null,
    adminAuthenticated: false,
    adminLastFocused: null,
    adminConfirmingId: null,
    adminDeletingId: null,
  };

  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector));

  const track = $("[data-track]");
  const stage = $("[data-stage]");
  const dots = $("[data-dots]");
  const loader = $("[data-loader]");
  const empty = $("[data-empty]");
  const emptyButton = $("[data-empty-action]");
  const currentCounter = $("[data-current]");
  const totalCounter = $("[data-total-slides]");
  const prevButton = $("[data-prev]");
  const nextButton = $("[data-next]");

  const modal = $("[data-modal]");
  const modalDialog = $(".modal__dialog", modal);
  const form = $("[data-form]");
  const formError = $("[data-form-error]");
  const submitButton = $("[data-submit]");
  const submitLabel = $("[data-submit-label]");
  const spinner = $("[data-spinner]");
  const authorInput = form.elements.author;
  const relationInput = form.elements.relation;
  const textInput = form.elements.text;
  const videoInput = form.elements.video;
  const countLabel = $("[data-count]");
  const dropzone = $("[data-dropzone]");
  const filePreview = $("[data-file-preview]");
  const fileVideo = $("[data-file-video]");
  const fileName = $("[data-file-name]");
  const fileSize = $("[data-file-size]");
  const removeFileButton = $("[data-remove-file]");
  const tabs = $$("[data-tab]");
  const panels = $$("[data-panel]");

  const toast = $("[data-toast]");
  const toastTitle = $("strong", toast);
  const toastText = $("[data-toast-text]");
  const celebration = $("[data-celebration]");
  const heroAvatars = $("[data-hero-avatars]");
  const heroNote = $("[data-hero-note]");

  const adminModal = $("[data-admin-modal]");
  const adminDialog = $(".modal__dialog", adminModal);
  const adminLoginView = $("[data-admin-login]", adminModal);
  const adminPanelView = $("[data-admin-panel]", adminModal);
  const adminLoginForm = $("[data-admin-login-form]", adminModal);
  const adminPasswordInput = adminLoginForm.elements.password;
  const adminError = $("[data-admin-error]", adminModal);
  const adminLoginButton = $("[data-admin-login-submit]", adminModal);
  const adminLoginLabel = $("[data-admin-login-label]", adminModal);
  const adminSpinner = $("[data-admin-spinner]", adminModal);
  const adminCount = $("[data-admin-count]", adminModal);
  const adminList = $("[data-admin-list]", adminModal);
  const adminEmpty = $("[data-admin-empty]", adminModal);
  const adminLogout = $("[data-admin-logout]", adminModal);

  const MAX_FILE_SIZE = 150 * 1024 * 1024;
  const VIDEO_EXTENSIONS = [".mp4", ".webm", ".ogg", ".ogv", ".mov", ".m4v"];
  let toastTimer = null;
  let adminConfirmTimer = null;
  let adminFocusTimer = null;
  let swipeStart = null;

  function icon(name) {
    const svg = document.createElementNS(SVG_NS, "svg");
    svg.setAttribute("class", "icon");
    svg.setAttribute("aria-hidden", "true");
    const use = document.createElementNS(SVG_NS, "use");
    use.setAttribute("href", `#icon-${name}`);
    svg.appendChild(use);
    return svg;
  }

  function pad(number) {
    return String(number).padStart(2, "0");
  }

  function formatDate(value) {
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return "";

    const today = new Date();
    const sameDay =
      date.getDate() === today.getDate() &&
      date.getMonth() === today.getMonth() &&
      date.getFullYear() === today.getFullYear();

    if (sameDay) return "сегодня";

    return date.toLocaleDateString("ru-RU", {
      day: "numeric",
      month: "long",
    });
  }

  function formatBytes(bytes) {
    if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} КБ`;
    return `${(bytes / (1024 * 1024)).toFixed(1).replace(".", ",")} МБ`;
  }

  function createSignature(greeting) {
    const signature = document.createElement("div");
    signature.className = "card__signature";

    const avatar = document.createElement("span");
    avatar.className = "signature__avatar";
    avatar.setAttribute("aria-hidden", "true");
    avatar.textContent = Array.from(greeting.author.trim())[0]?.toUpperCase() || "♥";

    const info = document.createElement("div");
    info.className = "signature__info";

    const author = document.createElement("div");
    author.className = "signature__author";
    author.textContent = greeting.author;

    const relation = document.createElement("div");
    relation.className = "signature__relation";
    relation.textContent = greeting.relation || "с любовью";

    info.append(author, relation);

    const date = document.createElement("time");
    date.className = "signature__date";
    date.dateTime = greeting.createdAt;
    date.textContent = formatDate(greeting.createdAt);

    signature.append(avatar, info, date);
    return signature;
  }

  function createCard(greeting, index) {
    const card = document.createElement("article");
    card.className = `greeting-card greeting-card--${greeting.type}`;
    card.dataset.position = "far";
    card.dataset.id = greeting.id;
    card.setAttribute("role", "group");
    card.setAttribute("aria-roledescription", "слайд");
    card.setAttribute("aria-label", `${index + 1} из ${state.greetings.length}: ${greeting.author}`);

    const head = document.createElement("div");
    head.className = "card__head";

    const tag = document.createElement("span");
    tag.className = "card__tag";
    tag.append(
      icon(greeting.type === "video" ? "video" : "pen"),
      document.createTextNode(greeting.type === "video" ? "Видеопослание" : "Тёплые слова"),
    );

    const number = document.createElement("span");
    number.className = "card__number";
    number.setAttribute("aria-hidden", "true");
    number.textContent = pad(index + 1);

    head.append(tag, number);
    card.appendChild(head);

    if (greeting.type === "video" && greeting.videoMissing) {
      const missing = document.createElement("div");
      missing.className = "card__missing";

      const badge = document.createElement("span");
      badge.className = "card__missing-icon";
      badge.appendChild(icon("video"));

      const title = document.createElement("strong");
      title.textContent = "Видео временно недоступно";

      const note = document.createElement("span");
      note.textContent = "Файл не найден на сервере.";

      missing.append(badge, title, note);
      card.appendChild(missing);
    } else if (greeting.type === "video") {
      const media = document.createElement("div");
      media.className = "card__media";

      const video = document.createElement("video");
      video.controls = true;
      video.playsInline = true;
      video.preload = "metadata";
      video.src = greeting.videoUrl;
      video.setAttribute("aria-label", `Видеопоздравление от ${greeting.author}`);

      media.appendChild(video);
      card.appendChild(media);
    } else {
      const body = document.createElement("div");
      body.className = "card__body";

      const quote = document.createElement("span");
      quote.className = "card__quote-mark";
      quote.setAttribute("aria-hidden", "true");
      quote.textContent = "“";

      const text = document.createElement("p");
      text.className = "card__text";
      if (greeting.text.length > 580) {
        text.classList.add("card__text--xlong");
      } else if (greeting.text.length > 330) {
        text.classList.add("card__text--long");
      }
      text.textContent = greeting.text;

      body.append(quote, text);
      card.appendChild(body);
    }

    card.appendChild(createSignature(greeting));
    return card;
  }

  function renderDots() {
    dots.innerHTML = "";

    state.greetings.forEach((greeting, index) => {
      const dot = document.createElement("button");
      dot.type = "button";
      dot.setAttribute("aria-label", `Показать поздравление ${index + 1}: ${greeting.author}`);
      if (index === state.current) {
        dot.classList.add("is-active");
        dot.setAttribute("aria-current", "true");
      }
      dot.addEventListener("click", () => setCurrent(index));
      dots.appendChild(dot);
    });
  }

  function updateHeroNote() {
    const total = state.greetings.length;
    const variants = ["avatar--one", "avatar--two", "avatar--three", "avatar--four"];
    heroAvatars.innerHTML = "";

    if (!total) {
      const avatar = document.createElement("span");
      avatar.className = "avatar avatar--four";
      avatar.appendChild(icon("heart"));
      heroAvatars.appendChild(avatar);
      heroNote.innerHTML = "Пока здесь тихо —<br />оставь первое поздравление";
      return;
    }

    state.greetings.slice(0, 4).forEach((greeting, index) => {
      const avatar = document.createElement("span");
      avatar.className = `avatar ${variants[index]}`;
      avatar.textContent = Array.from(greeting.author.trim())[0]?.toUpperCase() || "♥";
      heroAvatars.appendChild(avatar);
    });

    const tail =
      total === 1
        ? "тёплое<br />послание для Оли"
        : total < 5
          ? "тёплых<br />послания для Оли"
          : "тёплых<br />посланий для Оли";

    heroNote.innerHTML = `Здесь уже <strong>${total}</strong> ${tail}`;
  }

  function updateCounts() {
    const total = state.greetings.length;
    const videos = state.greetings.filter(
      (greeting) => greeting.type === "video" && !greeting.videoMissing,
    ).length;

    $$("[data-total]").forEach((element) => {
      element.textContent = String(total);
    });
    $$("[data-video-count]").forEach((element) => {
      element.textContent = String(videos);
    });
    totalCounter.textContent = pad(total);
    currentCounter.textContent = pad(total ? state.current + 1 : 0);
    updateHeroNote();
  }

  function updateCarousel() {
    const total = state.greetings.length;
    const cards = $$(".greeting-card", track);

    cards.forEach((card, index) => {
      let difference = index - state.current;
      if (difference > total / 2) difference -= total;
      if (difference < -total / 2) difference += total;

      let position = "far";
      if (difference === 0) position = "0";
      else if (difference === -1) position = "-1";
      else if (difference === 1) position = "1";

      card.dataset.position = position;
      card.setAttribute("aria-hidden", position === "0" ? "false" : "true");
      card.inert = position !== "0";

      if (position !== "0") {
        const video = $("video", card);
        if (video && !video.paused) video.pause();
      }
    });

    $$(".carousel-dots button", dots).forEach((dot, index) => {
      const active = index === state.current;
      dot.classList.toggle("is-active", active);
      if (active) dot.setAttribute("aria-current", "true");
      else dot.removeAttribute("aria-current");
    });

    const activeDot = $(".carousel-dots button.is-active", dots);
    if (activeDot) {
      const left = activeDot.offsetLeft - (dots.clientWidth - activeDot.offsetWidth) / 2;
      dots.scrollTo({ left: Math.max(0, left), behavior: "smooth" });
    }

    updateCounts();
  }

  function setCurrent(index) {
    const total = state.greetings.length;
    if (!total) return;
    state.current = ((index % total) + total) % total;
    updateCarousel();
  }

  function renderGreetings() {
    track.innerHTML = "";
    loader.hidden = true;

    if (!state.greetings.length) {
      empty.hidden = false;
      emptyButton.dataset.action = "open";
      emptyButton.textContent = "Добавить поздравление";
      updateCounts();
      return;
    }

    empty.hidden = true;
    state.greetings.forEach((greeting, index) => {
      track.appendChild(createCard(greeting, index));
    });
    renderDots();
    updateCarousel();
  }

  function showLoadError() {
    track.innerHTML = "";
    loader.hidden = true;
    empty.hidden = false;
    emptyButton.dataset.action = "retry";
    emptyButton.textContent = "Попробовать снова";
    const message = $("p", empty);
    if (message) {
      message.textContent = "Не удалось загрузить поздравления. Проверьте, что сайт запущен.";
    }
    updateCounts();
  }

  async function loadGreetings(options = {}) {
    const { silent = false } = options;
    if (!silent) {
      loader.hidden = false;
      empty.hidden = true;
      track.innerHTML = "";
    }

    try {
      const response = await fetch("/api/greetings", {
        headers: { Accept: "application/json" },
        cache: "no-store",
      });

      if (!response.ok) throw new Error(`HTTP ${response.status}`);

      const data = await response.json();
      if (!Array.isArray(data.greetings)) throw new Error("Invalid greeting data");

      const currentId = state.greetings[state.current]?.id;
      state.greetings = data.greetings;

      if (currentId) {
        const index = state.greetings.findIndex((greeting) => greeting.id === currentId);
        state.current = index >= 0 ? index : 0;
      } else {
        state.current = 0;
      }

      if (state.current >= state.greetings.length) state.current = 0;
      renderGreetings();

      const message = $("p", empty);
      if (message) {
        message.textContent = "Здесь пока тихо. Стань первым, кто поздравит Олю.";
      }
    } catch (error) {
      console.error("Не удалось загрузить поздравления:", error);
      showLoadError();
    }
  }

  function showToast(message, title = "Спасибо!") {
    toastTitle.textContent = title;
    toastText.textContent = message;
    toast.classList.add("is-visible");
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => {
      toast.classList.remove("is-visible");
    }, 5200);
  }

  function celebrate() {
    const pieces = 30;
    const chars = ["♥", "✦", "✧", "•"];
    const colors = ["#ff9ed6", "#ffc0e4", "#c795ff", "#e47dff", "#ffb6e7"];

    for (let index = 0; index < pieces; index += 1) {
      const piece = document.createElement("span");
      piece.className = "celebration__piece";
      piece.textContent = chars[index % chars.length];
      piece.style.color = colors[index % colors.length];
      piece.style.setProperty("--delay", `${Math.random() * 0.18}s`);
      piece.style.setProperty("--duration", `${1.2 + Math.random() * 1.25}s`);
      piece.style.setProperty("--x", `${(Math.random() - 0.5) * 76}vw`);
      piece.style.setProperty("--y", `${(Math.random() - 0.5) * 72}vh`);
      piece.style.setProperty("--r", `${Math.random() * 500 - 250}deg`);
      piece.style.fontSize = `${10 + Math.random() * 12}px`;
      celebration.appendChild(piece);
      window.setTimeout(() => piece.remove(), 2900);
    }
  }

  /* ── Modal ─────────────────────────────────── */

  function getFocusableElements(container = modalDialog) {
    return $$(
      'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), textarea:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])',
      container,
    ).filter((element) => element.offsetParent !== null);
  }

  function syncBodyScroll() {
    const open = modal.classList.contains("is-open") || adminModal.classList.contains("is-open");
    document.body.classList.toggle("modal-open", open);
  }

  function openModal() {
    state.lastFocused = document.activeElement;
    modal.classList.add("is-open");
    modal.setAttribute("aria-hidden", "false");
    syncBodyScroll();
    clearError();

    window.setTimeout(() => {
      authorInput.focus({ preventScroll: true });
    }, 220);
  }

  function closeModal() {
    if (!modal.classList.contains("is-open")) return;
    modal.classList.remove("is-open");
    modal.setAttribute("aria-hidden", "true");
    syncBodyScroll();

    if (state.lastFocused instanceof HTMLElement) {
      state.lastFocused.focus({ preventScroll: true });
    }
  }

  /* ── Admin ─────────────────────────────────── */

  function pluralizeGreetings(count) {
    const mod10 = count % 10;
    const mod100 = count % 100;
    if (mod10 === 1 && mod100 !== 11) return `${count} поздравление`;
    if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) {
      return `${count} поздравления`;
    }
    return `${count} поздравлений`;
  }

  function showAdminError(message) {
    adminError.textContent = message;
    adminError.hidden = false;
  }

  function clearAdminError() {
    adminError.hidden = true;
    adminError.textContent = "";
    adminPasswordInput.removeAttribute("aria-invalid");
  }

  function setAdminView(authenticated) {
    state.adminAuthenticated = authenticated;
    adminLoginView.hidden = authenticated;
    adminPanelView.hidden = !authenticated;
    window.clearTimeout(adminFocusTimer);

    if (authenticated) {
      renderAdminList();
      adminFocusTimer = window.setTimeout(() => {
        const firstControl = getFocusableElements(adminPanelView)[0];
        if (firstControl) firstControl.focus({ preventScroll: true });
      }, 180);
    } else {
      adminList.innerHTML = "";
      adminCount.textContent = pluralizeGreetings(0);
      adminEmpty.hidden = true;
      window.clearTimeout(adminConfirmTimer);
      state.adminConfirmingId = null;
      adminFocusTimer = window.setTimeout(() => {
        adminPasswordInput.focus({ preventScroll: true });
      }, 180);
    }
  }

  function openAdminModal() {
    state.adminLastFocused = document.activeElement;
    adminModal.classList.add("is-open");
    adminModal.setAttribute("aria-hidden", "false");
    syncBodyScroll();
    clearAdminError();
    adminPasswordInput.value = "";
    setAdminView(false);

    fetch("/api/admin/session", {
      headers: { Accept: "application/json" },
      credentials: "same-origin",
      cache: "no-store",
    })
      .then((response) => {
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        return response.json();
      })
      .then((data) => {
        if (!data.authenticated || !adminModal.classList.contains("is-open")) return;
        setAdminView(true);
      })
      .catch((error) => {
        console.error("Не удалось проверить сессию администратора:", error);
      });
  }

  function closeAdminModal() {
    if (!adminModal.classList.contains("is-open")) return;
    adminModal.classList.remove("is-open");
    adminModal.setAttribute("aria-hidden", "true");
    window.clearTimeout(adminFocusTimer);
    adminPasswordInput.value = "";
    clearAdminError();
    resetAdminConfirmations();
    syncBodyScroll();

    if (state.adminLastFocused instanceof HTMLElement) {
      state.adminLastFocused.focus({ preventScroll: true });
    }
  }

  function renderAdminList() {
    adminList.innerHTML = "";
    window.clearTimeout(adminConfirmTimer);
    state.adminConfirmingId = null;

    const total = state.greetings.length;
    adminCount.textContent = pluralizeGreetings(total);
    adminEmpty.hidden = total > 0;
    adminList.hidden = total === 0;

    state.greetings.forEach((greeting) => {
      const item = document.createElement("article");
      item.className = "admin-item";
      if (greeting.type === "video") item.classList.add("admin-item--video");

      const type = document.createElement("span");
      type.className = "admin-item__type";
      type.setAttribute("aria-hidden", "true");
      type.appendChild(icon(greeting.type === "video" ? "video" : "pen"));

      const content = document.createElement("div");
      content.className = "admin-item__content";

      const author = document.createElement("strong");
      author.textContent =
        greeting.type === "video" ? `${greeting.author} · видео` : greeting.author;

      const meta = document.createElement("span");
      meta.className = "admin-item__meta";
      meta.textContent = `${greeting.relation || "с любовью"} · ${formatDate(greeting.createdAt)}`;

      const preview = document.createElement("p");
      preview.className = "admin-item__preview";
      if (greeting.type === "video") {
        preview.classList.add("admin-item__preview--video");
        preview.textContent = greeting.videoMissing
          ? "Видеофайл не найден — запись можно удалить"
          : "Видеопоздравление";
      } else {
        preview.textContent = greeting.text;
      }

      content.append(author, meta, preview);

      const remove = document.createElement("button");
      remove.type = "button";
      remove.className = "admin-delete";
      remove.dataset.deleteId = greeting.id;
      remove.setAttribute(
        "aria-label",
        `Удалить поздравление от ${greeting.author}`,
      );

      const label = document.createElement("span");
      label.textContent = "Удалить";
      remove.append(icon("trash"), label);

      item.append(type, content, remove);
      adminList.appendChild(item);
    });
  }

  function resetAdminConfirmations() {
    window.clearTimeout(adminConfirmTimer);
    state.adminConfirmingId = null;

    $$("[data-delete-id]", adminList).forEach((button) => {
      button.classList.remove("is-confirming");
      const label = $("span", button);
      if (label) label.textContent = "Удалить";
    });
  }

  async function deleteGreeting(id, button) {
    if (state.adminDeletingId) return;

    state.adminDeletingId = id;
    window.clearTimeout(adminConfirmTimer);
    state.adminConfirmingId = null;
    button.disabled = true;
    const label = $("span", button);
    if (label) label.textContent = "Удаляем…";

    try {
      const response = await fetch(`/api/greetings/${encodeURIComponent(id)}`, {
        method: "DELETE",
        headers: { Accept: "application/json" },
        credentials: "same-origin",
      });

      let payload = {};
      try {
        payload = await response.json();
      } catch {
        payload = {};
      }

      if (response.status === 401) {
        setAdminView(false);
        showAdminError("Сессия истекла. Войдите снова.");
        showToast("Сессия истекла. Войдите снова.", "Сессия истекла");
        return;
      }

      if (!response.ok) {
        throw new Error(payload.error || "Не удалось удалить поздравление.");
      }

      state.greetings = state.greetings.filter((greeting) => greeting.id !== id);
      if (state.current >= state.greetings.length) state.current = 0;
      renderGreetings();
      renderAdminList();
      showToast("Поздравление удалено.", "Готово");
    } catch (error) {
      console.error("Ошибка удаления поздравления:", error);
      showToast(
        error.message || "Не удалось удалить поздравление. Попробуйте ещё раз.",
        "Не получилось",
      );
      resetAdminConfirmations();
      const currentButton = $$("[data-delete-id]", adminList).find(
        (item) => item.dataset.deleteId === id,
      );
      if (currentButton) {
        currentButton.disabled = false;
        const currentLabel = $("span", currentButton);
        if (currentLabel) currentLabel.textContent = "Удалить";
      }
    } finally {
      state.adminDeletingId = null;
    }
  }

  async function submitAdminLogin(event) {
    event.preventDefault();
    if (adminLoginButton.disabled) return;

    const password = adminPasswordInput.value;
    if (!password) {
      adminPasswordInput.setAttribute("aria-invalid", "true");
      adminPasswordInput.focus();
      showAdminError("Введите пароль.");
      return;
    }

    clearAdminError();
    adminLoginButton.disabled = true;
    adminSpinner.hidden = false;
    adminLoginLabel.textContent = "Проверяем…";

    try {
      const response = await fetch("/api/admin/login", {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ password }),
      });

      let payload = {};
      try {
        payload = await response.json();
      } catch {
        payload = {};
      }

      if (!response.ok) {
        throw new Error(payload.error || "Неверный пароль.");
      }

      adminPasswordInput.value = "";
      setAdminView(true);
      showToast("Добро пожаловать в панель управления.", "Вход выполнен");
    } catch (error) {
      showAdminError(error.message || "Неверный пароль.");
      adminPasswordInput.setAttribute("aria-invalid", "true");
      adminPasswordInput.focus();
    } finally {
      adminLoginButton.disabled = false;
      adminSpinner.hidden = true;
      adminLoginLabel.textContent = "Войти";
    }
  }

  async function logoutAdmin() {
    adminLogout.disabled = true;

    try {
      await fetch("/api/admin/logout", {
        method: "POST",
        headers: { Accept: "application/json" },
        credentials: "same-origin",
      });
    } catch (error) {
      console.error("Не удалось выйти из панели управления:", error);
    } finally {
      adminLogout.disabled = false;
      setAdminView(false);
      showToast("Вы вышли из панели управления.", "Выход выполнен");
    }
  }

  function setTab(tabName) {
    state.activeTab = tabName;
    tabs.forEach((tab) => {
      const active = tab.dataset.tab === tabName;
      tab.classList.toggle("is-active", active);
      tab.setAttribute("aria-selected", String(active));
      tab.tabIndex = active ? 0 : -1;
    });
    panels.forEach((panel) => {
      panel.hidden = panel.dataset.panel !== tabName;
    });
    submitLabel.textContent =
      tabName === "video" ? "Отправить видеопоздравление" : "Отправить поздравление";
    clearError();
  }

  function showError(message) {
    formError.textContent = message;
    formError.hidden = false;
    formError.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }

  function clearError() {
    formError.hidden = true;
    formError.textContent = "";
    [authorInput, textInput, videoInput].forEach((field) => {
      field.removeAttribute("aria-invalid");
    });
  }

  /* ── Video upload ──────────────────────────── */

  function releaseSelectedFile() {
    if (state.filePreviewUrl) {
      URL.revokeObjectURL(state.filePreviewUrl);
      state.filePreviewUrl = null;
    }
    state.selectedFile = null;
    videoInput.value = "";
    fileVideo.removeAttribute("src");
    fileVideo.load();
    filePreview.hidden = true;
    dropzone.hidden = false;
  }

  function setSelectedFile(file) {
    if (!file) return;

    clearError();
    const extension = `.${file.name.split(".").pop().toLowerCase()}`;

    if (!VIDEO_EXTENSIONS.includes(extension)) {
      showError("Поддерживаются видео MP4, WebM, OGG, MOV и M4V.");
      videoInput.value = "";
      return;
    }

    if (file.size > MAX_FILE_SIZE) {
      showError("Видео слишком большое. Максимальный размер — 150 МБ.");
      videoInput.value = "";
      return;
    }

    if (state.filePreviewUrl) URL.revokeObjectURL(state.filePreviewUrl);

    state.selectedFile = file;
    state.filePreviewUrl = URL.createObjectURL(file);
    fileVideo.src = state.filePreviewUrl;
    fileName.textContent = file.name;
    fileSize.textContent = formatBytes(file.size);
    filePreview.hidden = false;
    dropzone.hidden = true;
    dropzone.classList.remove("is-dragover");
  }

  /* ── Form ──────────────────────────────────── */

  function validateForm() {
    clearError();
    const author = authorInput.value.trim();
    const text = textInput.value.trim();

    if (author.length < 2) {
      authorInput.setAttribute("aria-invalid", "true");
      authorInput.focus();
      showError("Напишите, от кого поздравление.");
      return false;
    }

    if (state.activeTab === "text" && text.length < 3) {
      textInput.setAttribute("aria-invalid", "true");
      textInput.focus();
      showError("Добавьте хотя бы несколько тёплых слов.");
      return false;
    }

    if (state.activeTab === "video" && !state.selectedFile) {
      showError("Выберите видеофайл для поздравления.");
      dropzone.scrollIntoView({ block: "nearest", behavior: "smooth" });
      return false;
    }

    return true;
  }

  async function submitForm(event) {
    event.preventDefault();
    if (state.submitting || !validateForm()) return;

    state.submitting = true;
    submitButton.disabled = true;
    spinner.hidden = false;
    submitLabel.textContent = "Отправляем…";

    const formData = new FormData();
    formData.append("type", state.activeTab);
    formData.append("author", authorInput.value.trim());
    formData.append("relation", relationInput.value.trim());

    if (state.activeTab === "text") {
      formData.append("text", textInput.value.trim());
    } else if (state.selectedFile) {
      formData.append("video", state.selectedFile, state.selectedFile.name);
    }

    try {
      const response = await fetch("/api/greetings", {
        method: "POST",
        body: formData,
        headers: { Accept: "application/json" },
      });

      let payload = {};
      try {
        payload = await response.json();
      } catch {
        payload = {};
      }

      if (!response.ok || !payload.greeting) {
        throw new Error(payload.error || "Не удалось отправить поздравление.");
      }

      state.greetings.unshift(payload.greeting);
      state.current = 0;
      renderGreetings();
      form.reset();
      releaseSelectedFile();
      countLabel.textContent = "0";
      setTab("text");
      closeModal();
      showToast("Твоё поздравление уже в общей карусели.");
      celebrate();

      window.setTimeout(() => {
        $("#greetings").scrollIntoView({ behavior: "smooth", block: "start" });
      }, 360);
    } catch (error) {
      console.error("Ошибка отправки:", error);
      showError(error.message || "Не удалось отправить поздравление. Попробуйте ещё раз.");
    } finally {
      state.submitting = false;
      submitButton.disabled = false;
      spinner.hidden = true;
      submitLabel.textContent =
        state.activeTab === "video" ? "Отправить видеопоздравление" : "Отправить поздравление";
    }
  }

  /* ── Event listeners ───────────────────────── */

  document.addEventListener("click", (event) => {
    if (event.target.closest("[data-open-modal]")) {
      event.preventDefault();
      openModal();
    }
    if (event.target.closest("[data-close-modal]")) {
      closeModal();
    }
    if (event.target.closest("[data-open-admin]")) {
      event.preventDefault();
      openAdminModal();
    }
    if (event.target.closest("[data-close-admin]")) {
      closeAdminModal();
    }
  });

  prevButton.addEventListener("click", () => setCurrent(state.current - 1));
  nextButton.addEventListener("click", () => setCurrent(state.current + 1));

  emptyButton.addEventListener("click", () => {
    if (emptyButton.dataset.action === "retry") {
      loadGreetings();
    } else {
      openModal();
    }
  });

  tabs.forEach((tab) => {
    tab.addEventListener("click", () => setTab(tab.dataset.tab));
  });

  textInput.addEventListener("input", () => {
    countLabel.textContent = String(textInput.value.length);
    textInput.removeAttribute("aria-invalid");
  });

  [authorInput, relationInput].forEach((input) => {
    input.addEventListener("input", () => input.removeAttribute("aria-invalid"));
  });

  form.addEventListener("submit", submitForm);

  adminLoginForm.addEventListener("submit", submitAdminLogin);
  adminPasswordInput.addEventListener("input", clearAdminError);
  adminLogout.addEventListener("click", logoutAdmin);

  adminList.addEventListener("click", (event) => {
    const button = event.target.closest("[data-delete-id]");
    if (!button || state.adminDeletingId) return;

    const id = button.dataset.deleteId;
    if (state.adminConfirmingId !== id) {
      resetAdminConfirmations();
      state.adminConfirmingId = id;
      button.classList.add("is-confirming");
      const label = $("span", button);
      if (label) label.textContent = "Точно удалить";
      adminConfirmTimer = window.setTimeout(resetAdminConfirmations, 4000);
      return;
    }

    deleteGreeting(id, button);
  });

  dropzone.addEventListener("click", (event) => {
    if (event.target.closest("input")) return;
    videoInput.click();
  });

  dropzone.addEventListener("keydown", (event) => {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      videoInput.click();
    }
  });

  dropzone.setAttribute("tabindex", "0");
  dropzone.setAttribute("role", "button");
  dropzone.setAttribute("aria-label", "Выбрать видеофайл");

  videoInput.addEventListener("change", () => {
    setSelectedFile(videoInput.files?.[0]);
  });

  ["dragenter", "dragover"].forEach((eventName) => {
    dropzone.addEventListener(eventName, (event) => {
      event.preventDefault();
      event.stopPropagation();
      dropzone.classList.add("is-dragover");
    });
  });

  ["dragleave", "drop"].forEach((eventName) => {
    dropzone.addEventListener(eventName, (event) => {
      event.preventDefault();
      event.stopPropagation();
      dropzone.classList.remove("is-dragover");
    });
  });

  dropzone.addEventListener("drop", (event) => {
    const file = event.dataTransfer?.files?.[0];
    if (!file) return;

    try {
      const transfer = new DataTransfer();
      transfer.items.add(file);
      videoInput.files = transfer.files;
    } catch {
      /* The selected file is still submitted from state. */
    }
    setSelectedFile(file);
  });

  removeFileButton.addEventListener("click", releaseSelectedFile);

  document.addEventListener("keydown", (event) => {
    const activeModal = adminModal.classList.contains("is-open")
      ? adminModal
      : modal.classList.contains("is-open")
        ? modal
        : null;

    if (activeModal) {
      if (event.key === "Escape") {
        event.preventDefault();
        if (activeModal === adminModal) closeAdminModal();
        else closeModal();
        return;
      }

      if (event.key === "Tab") {
        const dialog = $(".modal__dialog", activeModal);
        const focusable = getFocusableElements(dialog);
        if (!focusable.length) return;
        const first = focusable[0];
        const last = focusable[focusable.length - 1];

        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }
      return;
    }

    const tag = event.target.tagName;
    if (
      ["INPUT", "TEXTAREA", "SELECT", "VIDEO"].includes(tag) ||
      event.target.isContentEditable ||
      event.metaKey ||
      event.ctrlKey ||
      event.altKey
    ) {
      return;
    }

    if (event.key === "ArrowLeft") {
      event.preventDefault();
      setCurrent(state.current - 1);
    } else if (event.key === "ArrowRight") {
      event.preventDefault();
      setCurrent(state.current + 1);
    }
  });

  stage.addEventListener("pointerdown", (event) => {
    if (event.button !== 0) return;
    if (event.target.closest("video, button, a, input, textarea")) return;

    swipeStart = {
      x: event.clientX,
      y: event.clientY,
      pointerId: event.pointerId,
    };
  });

  stage.addEventListener("pointerup", (event) => {
    if (!swipeStart) return;

    const dx = event.clientX - swipeStart.x;
    const dy = event.clientY - swipeStart.y;
    swipeStart = null;

    if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy) * 1.25) {
      setCurrent(state.current + (dx < 0 ? 1 : -1));
    }
  });

  stage.addEventListener("pointercancel", () => {
    swipeStart = null;
  });

  stage.addEventListener("dragstart", (event) => event.preventDefault());

  /* ── Reveal animations ─────────────────────── */

  $$(".hero__copy .reveal").forEach((element, index) => {
    element.style.transitionDelay = `${index * 90}ms`;
  });
  $$(".hero-art.reveal").forEach((element) => {
    element.style.transitionDelay = "330ms";
  });

  if ("IntersectionObserver" in window) {
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          entry.target.classList.add("is-visible");
          observer.unobserve(entry.target);
        });
      },
      { threshold: 0.12, rootMargin: "0px 0px -34px" },
    );
    $$(".reveal").forEach((element) => observer.observe(element));
  } else {
    $$(".reveal").forEach((element) => element.classList.add("is-visible"));
  }

  $$(".carousel-arrow, .carousel-dots, .carousel-hint").forEach((element) => {
    element.classList.add("reveal", "is-visible");
  });

  $("[data-year]").textContent = String(new Date().getFullYear());

  window.addEventListener("beforeunload", () => {
    if (state.filePreviewUrl) URL.revokeObjectURL(state.filePreviewUrl);
  });

  loadGreetings();
})();
