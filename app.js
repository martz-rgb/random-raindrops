const TOKEN_STORAGE_KEY = "raindrop_test_token";
const THEME_STORAGE_KEY = "raindrop_theme";
const VIEW_STORAGE_KEY = "raindrop_view_index";
const COUNT_STORAGE_KEY = "raindrop_count";
const API_URL = `https://api.raindrop.io/rest/v1/raindrops/0`  // 0 = All bookmarks

const VIEW_MODES = [
    { className: "", iconId: "icon-cards" },
    { className: "gallery-view", iconId: "icon-gallery" },
    { className: "list-view", iconId: "icon-list" }
];

const LIGHT_GRADIENTS = [
    ["#ff9a9e", "#fecfef"], // Soft Peach -> Pink
    ["#a1c4fd", "#c2e9fb"], // Sky Blue -> Ice
    ["#d4fc79", "#96e6a1"], // Mint -> Soft Lime
    ["#fccb90", "#d57eeb"], // Warm Apricot -> Lavender
    ["#e0c3fc", "#8ec5fc"]  // Lilac -> Periwinkle
];

const DARK_GRADIENTS = [
    ["#2b1e38", "#4a2545"], // Deep Plum -> Berry
    ["#16222a", "#3a6073"], // Midnight -> Slate Blue
    ["#132a24", "#245447"], // Dark Forest -> Emerald
    ["#2c1f2d", "#51344d"], // Dusk Aubergine -> Mauve
    ["#1b233a", "#2e3f66"]  // Deep Indigo -> Steel
];
const LIGHT_PLACEHOLDERS = LIGHT_GRADIENTS.map((_, i) => createGradientPlaceholder(LIGHT_GRADIENTS, i));
const DARK_PLACEHOLDERS = DARK_GRADIENTS.map((_, i) => createGradientPlaceholder(DARK_GRADIENTS, i));

const container = document.getElementById("cards-container");
const refreshBtn = document.getElementById("refresh-btn");
const countInput = document.getElementById("drop-count");
const viewBtn = document.getElementById("view-btn");
const tokenBtn = document.getElementById("token-btn");
const themeBtn = document.getElementById("theme-btn");

const themeMeta = document.getElementById("theme-color-meta");

let currentDrops = [];
let lastColCount = getColumnCount();
let resizeScheduled = false;

// Use saved choice if it exists; otherwise match iOS/desktop system preference
const savedTheme = localStorage.getItem(THEME_STORAGE_KEY);
const systemPrefersDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
let isDark = savedTheme ? savedTheme === "dark" : systemPrefersDark;

// Restore saved view index on startup (defaults to 0 if none or invalid)
const savedView = parseInt(localStorage.getItem(VIEW_STORAGE_KEY), 10);
let currentViewIndex = Number.isInteger(savedView) && savedView >= 0 && savedView < VIEW_MODES.length
    ? savedView
    : 0;

// Restore saved count (clamped safely between 1 and 10, defaulting to 3)
const savedCount = parseInt(localStorage.getItem(COUNT_STORAGE_KEY), 10);
if (Number.isInteger(savedCount)) {
    countInput.value = Math.min(10, Math.max(1, savedCount));
}

countInput.addEventListener("change", () => {
    const raw = parseInt(countInput.value, 10) || 3;
    const clamped = Math.min(10, Math.max(1, raw));
    countInput.value = clamped;
    localStorage.setItem(COUNT_STORAGE_KEY, clamped);
});

refreshBtn.addEventListener("click", loadRandomDrops);

themeBtn.addEventListener("click", () => {
    isDark = !isDark;
    localStorage.setItem(THEME_STORAGE_KEY, isDark ? "dark" : "light");
    applyTheme();
});

viewBtn.addEventListener("click", () => {
    currentViewIndex = (currentViewIndex + 1) % VIEW_MODES.length;
    localStorage.setItem(VIEW_STORAGE_KEY, currentViewIndex); // Save new choice
    applyViewMode();
});

tokenBtn.addEventListener("click", () => {
    const current = localStorage.getItem(TOKEN_STORAGE_KEY) || "";
    const updated = prompt("Enter a new Raindrop.io Test Token (or leave empty to clear):", current);
    if (updated === null) return; // User clicked Cancel

    if (updated.trim()) {
        localStorage.setItem(TOKEN_STORAGE_KEY, updated.trim());
        loadRandomDrops();
    } else {
        localStorage.removeItem(TOKEN_STORAGE_KEY);
        container.innerHTML = "<p>Token cleared. Click <strong>Pick Random</strong> or <strong>🔑 Token</strong> to enter a new one.</p>";
    }
});


window.addEventListener("resize", () => {
    if (resizeScheduled) return;
    resizeScheduled = true;

    requestAnimationFrame(() => {
        resizeScheduled = false;
        const isGallery = VIEW_MODES[currentViewIndex].className === "gallery-view";
        const newColCount = getColumnCount();

        if (isGallery && newColCount !== lastColCount) {
            lastColCount = newColCount;
            renderCards(currentDrops);
        }
    });
});

function applyTheme() {
    document.documentElement.setAttribute("data-theme", isDark ? "dark" : "light");
    const themeIconId = isDark ? "icon-sun" : "icon-moon";
    themeBtn.innerHTML = `<svg width="16" height="16"><use href="#${themeIconId}"/></svg>`;

    // Sync iOS Safari top status bar color with --bg
    if (themeMeta) {
        themeMeta.setAttribute("content", isDark ? "#0f1115" : "#f9f9fb");
    }

    if (currentDrops.length > 0) {
        renderCards(currentDrops); // Re-renders cards immediately so placeholder gradients swap too
    }
}

function applyViewMode() {
    VIEW_MODES.forEach(mode => {
        if (mode.className) container.classList.remove(mode.className);
    });

    const activeMode = VIEW_MODES[currentViewIndex];
    if (activeMode.className) container.classList.add(activeMode.className);
    viewBtn.innerHTML = `<svg width="16" height="16"><use href="#${activeMode.iconId}"/></svg>`;

    if (currentDrops.length > 0) {
        renderCards(currentDrops);
    }
}


async function loadRandomDrops() {
    const token = getToken();
    if (!token) {
        container.innerHTML = "<p>No API token provided. Click <strong>🔑 Token</strong> to set it.</p>";
        return;
    }

    container.innerHTML = "Loading...";
    const headers = { Authorization: `Bearer ${token}` };

    const rawCount = parseInt(countInput.value, 10) || 3;
    const requestedCount = Math.min(10, Math.max(1, rawCount)); // Clamps between 1 and 10
    countInput.value = requestedCount; // Updates the box if someone manually typed 0 or 99

    try {
        // 1. Load only 1 bookmark to get the total count
        const countRes = await fetch(`${API_URL}?perpage=1`, { headers });
        if (countRes.status === 401) {
            localStorage.removeItem(TOKEN_STORAGE_KEY);
            throw new Error("Invalid token (401). Click 🔑 Token to enter a valid one.");
        }
        if (!countRes.ok) throw new Error(`API Error: ${countRes.status}`);

        // 2. Extract actual count of bookmarks
        const countData = await countRes.json();
        const totalCount = countData.count || 0;

        if (totalCount === 0) {
            container.innerHTML = "<p>No bookmarks found.</p>";
            return;
        }

        // 3. Choose up to 3 unique random numbers in range [0, totalCount - 1]
        const targetSize = Math.min(requestedCount, totalCount);
        const randomPages = new Set();
        while (randomPages.size < targetSize) {
            randomPages.add(Math.floor(Math.random() * totalCount));
        }

        // 4. Make 3 parallel API calls with perpage=1 and page=chosenNumber
        const requests = Array.from(randomPages).map(page =>
            fetch(`${API_URL}?perpage=1&page=${page}`, { headers }).then(res => {
                if (!res.ok) throw new Error(`API Error: ${res.status}`);
                return res.json();
            })
        );

        const results = await Promise.all(requests);
        const randomThree = results.flatMap(data => data.items || []);

        currentDrops = randomThree;

        renderCards(randomThree);
    } catch (error) {
        container.innerHTML = `<p style="color: red;">Failed to load: ${error.message}</p>`;
    }
}

function renderCards(drops) {
    container.innerHTML = "";
    const isGallery = VIEW_MODES[currentViewIndex].className === "gallery-view";

    if (!isGallery) {
        drops.forEach((drop, index) => {
            container.appendChild(createCardElement(drop, index));
        });
        return;
    }

    // Create column containers and distribute cards left-to-right (0, 1, 2, 0, 1, 2...)
    const colCount = Math.min(getColumnCount(), drops.length || 1);
    const columns = Array.from({ length: colCount }, () => {
        const col = document.createElement("div");
        col.className = "masonry-column";
        container.appendChild(col);
        return col;
    });

    drops.forEach((drop, index) => {
        columns[index % colCount].appendChild(createCardElement(drop, index));
    });
}

function createCardElement(drop, index) {
    const activePlaceholders = isDark ? DARK_PLACEHOLDERS : LIGHT_PLACEHOLDERS;
    const fallbackImg = activePlaceholders[index % activePlaceholders.length];
    const coverImg = drop.cover || fallbackImg;
    const tagsHtml = (drop.tags || [])
        .map(tag => `<span class="tag">#${tag}</span>`)
        .join("");

    const card = document.createElement("div");
    card.className = "card";
    card.innerHTML = `
    <a class="card-media" href="${drop.link}" target="_blank" rel="noopener noreferrer">
      <img src="${coverImg}" alt="Preview" onerror="this.onerror=null; this.src='${fallbackImg}';">
    </a>
    <div class="card-body">
      <a class="card-title" href="${drop.link}" target="_blank" rel="noopener noreferrer">
        ${drop.title || drop.link}
      </a>
      <div class="tags">${tagsHtml}</div>
    </div>
  `;
    return card;
}

// Generates a gradient PNG for a given palette index
function createGradientPlaceholder(palette, index, width = 400, height = 240) {
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");

    const [color1, color2] = palette[index % palette.length];;
    const gradient = ctx.createLinearGradient(0, 0, width, height);
    gradient.addColorStop(0, color1);
    gradient.addColorStop(1, color2);

    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, width, height);

    return canvas.toDataURL("image/png");
}

function createAppleTouchIcon() {
    const iconLink = document.getElementById("apple-touch-icon");
    if (!iconLink) return;

    const size = 180;
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d");

    // Rich blue gradient background (iOS automatically applies rounded corners)
    const bg = ctx.createLinearGradient(0, 0, size, size);
    bg.addColorStop(0, "#0070f3");
    bg.addColorStop(1, "#3b82f6");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, size, size);

    // Draw a crisp centered white raindrop shape
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.moveTo(90, 34);
    ctx.bezierCurveTo(90, 34, 132, 80, 132, 106);
    ctx.arc(90, 106, 42, 0, Math.PI, false);
    ctx.bezierCurveTo(48, 80, 90, 34, 90, 34);
    ctx.closePath();
    ctx.fill();

    iconLink.href = canvas.toDataURL("image/png");
}


function getToken() {
    let token = localStorage.getItem(TOKEN_STORAGE_KEY);
    if (!token) {
        token = prompt("Paste your Raindrop.io Test Token (saved locally on this device):");
        if (token && token.trim()) {
            token = token.trim();
            localStorage.setItem(TOKEN_STORAGE_KEY, token);
        }
    }
    return token;
}

function getColumnCount() {
    const width = container.clientWidth;
    if (width >= 700) return 3;
    if (width >= 460) return 2;
    return 1;
}

// Use static image of icon instead
//createAppleTouchIcon();
applyTheme();
applyViewMode();

loadRandomDrops();