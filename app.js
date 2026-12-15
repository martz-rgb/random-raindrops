const TOKEN_STORAGE_KEY = "raindrop_test_token";
const THEME_STORAGE_KEY = "raindrop_theme";
const API_URL = `https://api.raindrop.io/rest/v1/raindrops/0`  // 0 = All bookmarks

const VIEW_MODES = [
    { className: "", label: "⊞ Cards" },
    { className: "gallery-view", label: "🖼️ Gallery" },
    { className: "list-view", label: "☰ List" }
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
let currentViewIndex = 0;

// Use saved choice if it exists; otherwise match iOS/desktop system preference
const savedTheme = localStorage.getItem(THEME_STORAGE_KEY);
const systemPrefersDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
let isDark = savedTheme ? savedTheme === "dark" : systemPrefersDark;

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

function applyTheme() {
    document.documentElement.setAttribute("data-theme", isDark ? "dark" : "light");
    themeBtn.textContent = isDark ? "☀️" : "🌙";

    // Sync iOS Safari top status bar color with --bg
    if (themeMeta) {
        themeMeta.setAttribute("content", isDark ? "#0f1115" : "#f9f9fb");
    }

    if (currentDrops.length > 0) {
        renderCards(currentDrops); // Re-renders cards immediately so placeholder gradients swap too
    }
}

themeBtn.addEventListener("click", () => {
    isDark = !isDark;
    localStorage.setItem(THEME_STORAGE_KEY, isDark ? "dark" : "light");
    applyTheme();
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

viewBtn.addEventListener("click", () => {
    // Remove previous mode class if one was active
    const prevClass = VIEW_MODES[currentViewIndex].className;
    if (prevClass) container.classList.remove(prevClass);

    currentViewIndex = (currentViewIndex + 1) % VIEW_MODES.length;

    // Apply new mode class and update button label
    const nextMode = VIEW_MODES[currentViewIndex];
    if (nextMode.className) container.classList.add(nextMode.className);
    viewBtn.textContent = nextMode.label;

    renderCards(currentDrops)
});

let lastColCount = getColumnCount();
let resizeScheduled = false;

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

function getColumnCount() {
    const width = container.clientWidth;
    if (width >= 700) return 3;
    if (width >= 460) return 2;
    return 1;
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

refreshBtn.addEventListener("click", loadRandomDrops);
applyTheme();
loadRandomDrops();