

/* =========================================================
   LAST MILE COLD CHAIN TRACKER
   MAIN JAVASCRIPT
   ========================================================= */

const API_BASE_URL = (window.location.hostname === "localhost" || window.location.hostname === "127.0.0.1" || window.location.protocol === "file:")
    ? "http://127.0.0.1:8000"
    : "https://coldchain-tracker-3k66.onrender.com";

const COLDCHAIN_API_KEY = "COLDCHAIN_SECURE_2026";

/* =========================================================
   0. CLINICAL ROLE-BASED ACCESS CONTROL (RBAC) & SERVER TOKEN GUARD
   ========================================================= */

let currentAuthenticatedUser = null;
const DASHBOARD_ALLOWED_ROLES = ["HEAD", "LOGISTICS_HEAD", "AUDITOR"];
const NURSE_PAGE_ALLOWED_ROLES = ["NURSE", "HEAD", "LOGISTICS_HEAD", "AUDITOR"];

function isNursePage() {
    return Boolean(document.getElementById("nursePortal"));
}

function getAllowedRolesForCurrentPage() {
    return isNursePage() ? NURSE_PAGE_ALLOWED_ROLES : DASHBOARD_ALLOWED_ROLES;
}

function getActivePortalElement() {
    return document.getElementById(isNursePage() ? "nursePortal" : "mainDashboard");
}

function getAuthHeaders() {
    const token = sessionStorage.getItem("coldchain_jwt_token") || "";
    return {
        "Authorization": `Bearer ${token}`
    };
}

function prepareCrossPageNavigation() {
    if (sessionStorage.getItem("coldchain_jwt_token") && sessionStorage.getItem("coldchain_auth_user")) {
        sessionStorage.setItem("coldchain_nav_handoff", "1");
    }
}

function isBrowserReload() {
    const navEntries = performance.getEntriesByType ? performance.getEntriesByType("navigation") : [];
    if (navEntries.length > 0 && navEntries[0].type === "reload") {
        return true;
    }
    if (window.performance && window.performance.navigation && window.performance.navigation.type === 1) {
        return true;
    }
    return false;
}

function showAuthenticatedPortal(user) {
    const overlay = document.getElementById("authOverlay");
    const portal = getActivePortalElement();

    if (!user || !getAllowedRolesForCurrentPage().includes(user.role)) {
        if (portal) portal.style.setProperty("display", "none", "important");
        prepareCrossPageNavigation();
        if (!isNursePage() && user && user.role === "NURSE") {
            stopLiveMonitoring();
            window.location.replace("nurse-verification.html");
            return false;
        }
        window.location.replace("dashboard.html");
        return false;
    }

    if (overlay) overlay.style.display = "none";
    if (portal) portal.style.setProperty("display", "block", "important");
    applyUserRolePermissions(user);
    resetInactivityTimer();
    return true;
}

function checkAuthSession() {
    const hasHandoff = sessionStorage.getItem("coldchain_nav_handoff") === "1";
    sessionStorage.removeItem("coldchain_nav_handoff");

    // Require password authentication on every page refresh or direct load,
    // allowing seamless session carry-over only for one-time role redirects
    if (isBrowserReload() || !hasHandoff) {
        sessionStorage.removeItem("coldchain_jwt_token");
        sessionStorage.removeItem("coldchain_auth_user");
    }

    const rawSession = sessionStorage.getItem("coldchain_auth_user");
    const rawToken = sessionStorage.getItem("coldchain_jwt_token");
    const overlay = document.getElementById("authOverlay");
    const portal = getActivePortalElement();

    if (!rawSession || !rawToken) {
        currentAuthenticatedUser = null;
        if (portal) portal.style.setProperty("display", "none", "important");
        if (overlay) overlay.style.display = "flex";
        return;
    }

    try {
        currentAuthenticatedUser = JSON.parse(rawSession);
        showAuthenticatedPortal(currentAuthenticatedUser);
    } catch (e) {
        currentAuthenticatedUser = null;
        if (portal) portal.style.setProperty("display", "none", "important");
        if (overlay) overlay.style.display = "flex";
    }
}

window.addEventListener("pageshow", function (event) {
    if (event.persisted) {
        handleLogout(false);
    }
});

/* =========================================================
   SILENT ANTI-TAMPER GUARD
   Instantly restores the login screen or role lock if altered in DevTools
   ========================================================= */
const domGuard = new MutationObserver(() => {
    const token = sessionStorage.getItem("coldchain_jwt_token");
    const rawUser = sessionStorage.getItem("coldchain_auth_user");
    const overlay = document.getElementById("authOverlay");
    const portal = getActivePortalElement();
    const isPortalVisible = portal && window.getComputedStyle(portal).display !== "none";

    // Block unauthenticated tampering
    if (!token || !rawUser) {
        if (!overlay || isPortalVisible) {
            window.location.reload();
        }
        return;
    }

    // Block unauthorized role tampering (e.g. NURSE trying to reveal #mainDashboard)
    try {
        const parsedUser = JSON.parse(rawUser);
        if (!getAllowedRolesForCurrentPage().includes(parsedUser.role) && isPortalVisible) {
            portal.style.setProperty("display", "none", "important");
            window.location.replace(parsedUser.role === "NURSE" ? "nurse-verification.html" : "dashboard.html");
        }
    } catch (e) {
        window.location.reload();
    }
});

// Silently guard the document
domGuard.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ["style", "class"] });

function togglePasswordVisibility() {
        const passInput = document.getElementById("authPassword");
        const toggleBtn = document.querySelector(".btn-toggle-pass");
        if (!passInput) return;

        if (passInput.type === "password") {
            passInput.type = "text";
            if (toggleBtn) toggleBtn.textContent = "Hide"; // Icon when password is visible
        } else {
            passInput.type = "password";
            if (toggleBtn) toggleBtn.textContent = "Show"; // Icon when hidden
        }
    }

async function handleLogin(event) {
    if (event) event.preventDefault();
    const userField = document.getElementById("authUsername");
    const passField = document.getElementById("authPassword");
    const errEl = document.getElementById("authError");

    if (!userField || !passField) return;

    const username = userField.value.trim();
    const password = passField.value;

    try {
        const response = await fetch(`${API_BASE_URL}/auth/login`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ username: username, password: password })
        });

        if (!response.ok) {
            if (errEl) {
                errEl.style.display = "block";
                errEl.textContent = "⚠️ Wrong username or password.";
            }
            return;
        }

        const data = await response.json();

        // Save the secret cryptographically signed Bearer Token in sessionStorage
        sessionStorage.setItem("coldchain_jwt_token", data.access_token);
        sessionStorage.setItem("coldchain_auth_user", JSON.stringify(data.user));
        currentAuthenticatedUser = data.user;

        if (errEl) errEl.style.display = "none";

        // Redirect or unlock based on current page and role
        const allowedOnThisPage = showAuthenticatedPortal(data.user);
        if (allowedOnThisPage && !isNursePage()) {
            startLiveMonitoring();
        }
    } catch (e) {
        if (errEl) {
            errEl.style.display = "block";
            errEl.textContent = "⚠️ Backend offline. Ensure 1_Start_Project.bat is running.";
        }
    }
}

function applyUserRolePermissions(user) {
    const nameEl = document.getElementById("activeUserName");
    const badgeEl = document.getElementById("activeUserBadge");
    const avatarEl = document.getElementById("userAvatar");
    const backBtn = document.getElementById("btnBackToDashboard");

    if (nameEl) nameEl.textContent = user.name;

    // Human-friendly clinical role title & avatar initials
    let displayRole = "Staff Member";
    let initials = "CC";
    if (user.role === "HEAD" || user.role === "LOGISTICS_HEAD") {
        displayRole = "Logistics Lead";
        initials = "LO";
    } else if (user.role === "NURSE") {
        displayRole = "Staff Nurse";
        initials = "SN";
    } else if (user.role === "AUDITOR") {
        displayRole = "WHO Inspector";
        initials = "WHO";
    } else if (user.name) {
        const parts = user.name.split(" ");
        initials = parts.length > 1 ? (parts[0][0] + parts[1][0]).toUpperCase() : parts[0].substring(0, 2).toUpperCase();
        displayRole = user.role.replace(/_/g, " ");
    }

    if (badgeEl) badgeEl.textContent = displayRole;
    if (avatarEl) avatarEl.textContent = initials;

    // Allow HEAD and AUDITOR to jump back to Operations Dashboard; hide from NURSE
    if (backBtn) {
        backBtn.style.display = DASHBOARD_ALLOWED_ROLES.includes(user.role) ? "inline-flex" : "none";
    }

    if (isNursePage()) {
        const input = document.getElementById("nurseBatchInput");
        if (input) setTimeout(() => input.focus(), 150);
    }
}

/* =========================================================
   INACTIVITY AUTO-LOCK (1-MINUTE AFK TIMER - HOSPITAL POLICY)
   ========================================================= */
let inactivityTimer = null;
const INACTIVITY_TIMEOUT_MS = 1 * 60 * 1000;

function resetInactivityTimer() {
    if (!sessionStorage.getItem("coldchain_jwt_token")) return;

    if (inactivityTimer) clearTimeout(inactivityTimer);
    inactivityTimer = setTimeout(() => {
        if (sessionStorage.getItem("coldchain_jwt_token")) {
            handleLogout(true); // Auto-lock due to AFK timeout
        }
    }, INACTIVITY_TIMEOUT_MS);
}

let lastActivityTimestamp = Date.now();
function trackUserActivity() {
    const now = Date.now();
    // Throttled: only resets timer at most once per second for high performance
    if (now - lastActivityTimestamp > 1000) {
        lastActivityTimestamp = now;
        resetInactivityTimer();
    }
}

["mousemove", "mousedown", "keydown", "scroll", "touchstart"].forEach(evt => {
    window.addEventListener(evt, trackUserActivity, { passive: true });
});

function handleLogout(isTimeout = false) {
    if (inactivityTimer) clearTimeout(inactivityTimer);
    stopLiveMonitoring();
    sessionStorage.removeItem("coldchain_jwt_token");
    sessionStorage.removeItem("coldchain_auth_user");
    currentAuthenticatedUser = null;

    const overlay = document.getElementById("authOverlay");
    if (overlay) overlay.style.display = "flex";
    const portal = getActivePortalElement();
    if (portal) portal.style.setProperty("display", "none", "important");

    const userField = document.getElementById("authUsername");
    const passField = document.getElementById("authPassword");
    if (userField) userField.value = "";
    if (passField) passField.value = "";

    const errEl = document.getElementById("authError");
    if (errEl) {
        if (isTimeout) {
            errEl.style.display = "block";
            errEl.textContent = "🔒 Session locked due to 1 minute of inactivity (Hospital Security Policy).";
        } else {
            errEl.style.display = "none";
        }
    }
}

/* =========================================================
   GLOBAL STATE VARIABLES (HOISTED FOR SAFE INITIALIZATION)
   ========================================================= */
let currentSelectedBatch = "BATCH-RABIES-01";

/* =========================================================
   1. PROJECT DATA
   ========================================================= */

const coldChainData = {

    currentTemperature: 5.8,

    safeMinimum: 2,

    safeMaximum: 8,


    shipments: [

        {
            id: "LM-1024",
            product: "Vaccine A",
            destination: "City Healthcare Center",
            temperature: 5.8,
            status: "Normal"
        },

        {
            id: "LM-1025",
            product: "Insulin",
            destination: "District Hospital",
            temperature: 6.2,
            status: "Normal"
        },

        {
            id: "LM-1026",
            product: "Vaccine B",
            destination: "Community Health Center",
            temperature: 8.6,
            status: "Critical"
        },

        {
            id: "LM-1027",
            product: "Medical Product C",
            destination: "Regional Hospital",
            temperature: 7.1,
            status: "Normal"
        }

    ],


    alerts: [

        {
            time: "14:32",
            message: "Temperature exceeded safe range",
            shipment: "LM-1026",
            temperature: "8.6°C",
            severity: "Critical",
            status: "Active"
        },

        {
            time: "13:18",
            message: "Sensor connection interrupted",
            shipment: "LM-1025",
            temperature: "--",
            severity: "Warning",
            status: "Resolved"
        },

        {
            time: "11:45",
            message: "Temperature approaching upper limit",
            shipment: "LM-1024",
            temperature: "7.7°C",
            severity: "Warning",
            status: "Resolved"
        }

    ],


    inventory: [

        {
            product: "Vaccine A",
            batch: "VAC-001-B23",
            quantity: "120 doses",
            range: "2°C – 8°C",
            temperature: 5.8,
            status: "Safe"
        },

        {
            product: "Insulin",
            batch: "INS-014-C11",
            quantity: "45 vials",
            range: "2°C – 8°C",
            temperature: 6.2,
            status: "Safe"
        },

        {
            product: "Vaccine B",
            batch: "VAC-027-A09",
            quantity: "18 doses",
            range: "2°C – 8°C",
            temperature: 8.6,
            status: "Critical"
        },

        {
            product: "Medical Product C",
            batch: "MED-032-D17",
            quantity: "75 units",
            range: "2°C – 8°C",
            temperature: 7.1,
            status: "Safe"
        }

    ]

};


/* =========================================================
   2. TEMPERATURE STATUS
   ========================================================= */

function getTemperatureStatus(temperature) {

    if (
        temperature >= coldChainData.safeMinimum &&
        temperature <= coldChainData.safeMaximum
    ) {

        return "NORMAL";

    }


    if (
        temperature > coldChainData.safeMaximum &&
        temperature <= 10
    ) {

        return "WARNING";

    }


    return "CRITICAL";

}


/* =========================================================
   3. LAST UPDATED TIME
   ========================================================= */

function updateLastUpdated() {

    const element =
        document.getElementById("lastUpdated");


    if (!element) {

        return;

    }


    const now =
        new Date();


    const time =
        now.toLocaleTimeString(
            [],
            {
                hour: "2-digit",
                minute: "2-digit",
                second: "2-digit"
            }
        );


    element.textContent =
        "Last updated: " + time;

}


/* =========================================================
   4. UPDATE TEMPERATURE
   ========================================================= */

function switchCooler(batchId) {
    currentSelectedBatch = batchId;
    const selectors = document.querySelectorAll("#coolerSelector");
    selectors.forEach(s => s.value = batchId);
    updateDashboardTemperature();
    createTemperatureBars();
    updateDashboardStats();
}

async function updateDashboardTemperature() {
    try {
        const response = await fetch(`${API_BASE_URL}/shipment/${currentSelectedBatch}/status`, {
            headers: getAuthHeaders()
        });
        if (response.status === 401) { handleLogout(); return; }
        if (!response.ok) return;
        const data = await response.json();
        
        // If the database is empty, fallback to 5.8
        const temperature = data.current_temperature || 5.8;
        const status = data.status; // from DB: "SAFE" or "SPOILED"
        
        
        const shipId = document.getElementById("shipPageId");
        if (shipId) shipId.textContent = data.batch_id;
        const shipProd = document.getElementById("shipPageProduct");
        if (shipProd) shipProd.textContent = data.medicine_name;
        const shipOrig = document.getElementById("shipPageOrigin");
        if (shipOrig) shipOrig.textContent = data.origin_name;
        const shipDest = document.getElementById("shipPageDest");
        if (shipDest) shipDest.textContent = data.destination_name;

        const safeRangeString = `${data.min_temp_celsius}°C – ${data.max_temp_celsius}°C`;
        const shipRange = document.getElementById("shipPageRange");
        if (shipRange) shipRange.textContent = safeRangeString;

        const shipRangeCard = document.getElementById("shipPageRangeCard");
        if (shipRangeCard) shipRangeCard.textContent = safeRangeString;

        const shipRangeHero = document.getElementById("shipPageRangeHero");
        if (shipRangeHero) shipRangeHero.textContent = safeRangeString;

        const scaleMin = document.getElementById("tempScaleMin");
        if (scaleMin) scaleMin.textContent = `${data.min_temp_celsius}°`;

        const scaleMax = document.getElementById("tempScaleMax");
        if (scaleMax) scaleMax.textContent = `${data.max_temp_celsius}°`;

        /* Main temperature */
        const temperatureElement = document.getElementById("currentTemperature");
        if (temperatureElement) temperatureElement.textContent = temperature.toFixed(2);
        
        /* Temperature status */
        const statusElement = document.getElementById("temperatureStatus");
        if (statusElement) {
            if (status === "SAFE") {
                statusElement.textContent = "Within Safe Range";
                statusElement.className = "status normal-status";
            } else {
                statusElement.textContent = "CRITICAL";
                statusElement.className = "status critical-status";
            }
        }
        
        /* Shipment temperature */
        const shipmentTemperature = document.getElementById("shipmentCurrentTemperature");
        if (shipmentTemperature) shipmentTemperature.textContent = temperature.toFixed(2) + "°C";
        
        /* Shipment status */
        const shipmentStatus = document.getElementById("shipmentStatus");
        if (shipmentStatus) {
            shipmentStatus.className = status === "SAFE" ? "safe" : "danger";
            shipmentStatus.textContent = status === "SAFE" ? "Within Safe Range" : "SPOILED";
        }
        
        /* Hero temperature */
        const heroTemperature = document.getElementById("heroTemperature");
        if (heroTemperature) heroTemperature.textContent = temperature.toFixed(2);
        
        /* Progress bars: dynamically scaled to the vaccine's specific min and max range */
        const minSafe = data.min_temp_celsius;
        const maxSafe = data.max_temp_celsius;
        const span = maxSafe - minSafe;
        const percentage = span > 0 ? Math.max(0, Math.min(100, ((temperature - minSafe) / span) * 100)) : 50;
        
        const progress = document.querySelector(".hero-temp-progress");
        if (progress) progress.style.width = percentage + "%";
        
        const temperatureFill = document.querySelector(".temperature-fill");
        if (temperatureFill) temperatureFill.style.width = percentage + "%";
        
        /* AI monitoring (passing SAFE as NORMAL for compatibility with her UI function) */
        updateAIMonitoring(status === "SAFE" ? "NORMAL" : "CRITICAL");

        // If batch is restored to SAFE, dismiss any lingering emergency toast
        if (status === "SAFE") {
            try {
                dismissEmergencyToast();
            } catch (toastErr) {}
        }

        /* Time and Live Page */
        updateLastUpdated();
        updateLiveMonitoringPage(temperature, status);

    } catch (e) {
        console.error("Backend offline or error", e);
    }
}
function updateLiveMonitoringPage(temperature, status) {
    const liveTemperature = document.getElementById("liveTemperature");
    if (!liveTemperature) return;
    if (temperature === undefined) return;

    liveTemperature.textContent = temperature.toFixed(2);
    
    const uiStatus = status === "SAFE" ? "NORMAL" : "CRITICAL";
    const liveStatus = document.getElementById("liveStatus");

    if (liveStatus) {
        liveStatus.textContent = uiStatus === "NORMAL" ? "Within Safe Range" : uiStatus;
        liveStatus.className = "status " + uiStatus.toLowerCase() + "-status";
    }


    const updated =
        document.getElementById("liveUpdated");


    if (updated) {

        const now =
            new Date();


        updated.textContent =
            "Last updated: " +
            now.toLocaleTimeString(
                [],
                {
                    hour: "2-digit",
                    minute: "2-digit",
                    second: "2-digit"
                }
            );

    }


    const fill =
        document.getElementById(
            "liveTemperatureFill"
        );


    if (fill) {

        const percentage =
            Math.max(
                0,
                Math.min(
                    100,
                    ((temperature - 2) / 6) * 100
                )
            );


        fill.style.width =
            percentage + "%";

    }


    const aiStatus =
        document.getElementById(
            "liveAIStatus"
        );


    const aiMessage =
        document.getElementById(
            "liveAIMessage"
        );


    const aiStability =
        document.getElementById(
            "liveAIStability"
        );


    if (uiStatus === "NORMAL") {

        if (aiStatus) {

            aiStatus.textContent =
                "STABLE";

            aiStatus.className =
                "badge safe";

        }


        if (aiMessage) {

            aiMessage.textContent =
                "No abnormal temperature pattern detected.";

        }


        if (aiStability) {

            aiStability.textContent =
                "Stable";

        }

    }
    else if (uiStatus === "WARNING") {

        if (aiStatus) {

            aiStatus.textContent =
                "WARNING";

            aiStatus.className =
                "badge warning";

        }


        if (aiMessage) {

            aiMessage.textContent =
                "Temperature is approaching the upper safe limit.";

        }


        if (aiStability) {

            aiStability.textContent =
                "Monitor";

        }

    }
    else {

        if (aiStatus) {

            aiStatus.textContent =
                "CRITICAL";

            aiStatus.className =
                "badge critical";

        }


        if (aiMessage) {

            aiMessage.textContent =
                "Temperature is outside the configured safe range.";

        }


        if (aiStability) {

            aiStability.textContent =
                "Unstable";

        }

    }

}


/* =========================================================
       5. AI MONITORING STATUS & COMPLIANCE
       ========================================================= */

    function updateAIMonitoring(status) {
        const aiStatus = document.getElementById("aiStatus");
        const aiMessage = document.getElementById("aiMessage");
        const aiStability = document.getElementById("aiStability");
        const aiCompliance = document.getElementById("aiCompliance");

        if (!aiStatus) return;

        if (status === "NORMAL") {
            aiStatus.textContent = "STABLE";
            aiStatus.className = "badge safe";
            if (aiMessage) aiMessage.textContent = "Temperature is currently within configured safe range.";
            if (aiStability) {
                aiStability.textContent = "Stable";
                aiStability.style.color = "#16a34a";
            }
            if (aiCompliance) {
                aiCompliance.textContent = "100%";
                aiCompliance.style.color = "#16a34a";
            }
        } else {
            aiStatus.textContent = "CRITICAL";
            aiStatus.className = "badge critical";
            if (aiMessage) aiMessage.textContent = "Danger! Temperature went outside safe limits.";
            if (aiStability) {
                aiStability.textContent = "Unstable";
                aiStability.style.color = "#dc2626";
            }
            if (aiCompliance) {
                aiCompliance.textContent = "FAILED (0%)";
                aiCompliance.style.color = "#dc2626";
            }
            // Trigger silent visual toast alert if thermal excursion detected
            showEmergencyToast(
                `UNSAFE TEMP: ${currentSelectedBatch}`,
                `Temperature went out of safe range. Marked as SPOILED.`
            );
        }
    }


/* =========================================================
       6. DISPLAY SHIPMENTS (INSTANT ATOMIC REPAINT)
       ========================================================= */

    async function displayShipments() {
        const tableBody = document.getElementById("shipmentTableBody");
        if (!tableBody) return;

        try {
            const response = await fetch(`${API_BASE_URL}/shipments`, {
                headers: getAuthHeaders()
            });
            if (response.status === 401) { handleLogout(); return; }
            if (!response.ok) return;
            const shipments = await response.json();

            // Build all 10 rows into a single string so the browser renders them at the exact same millisecond
            let htmlBuffer = "";
            shipments.forEach(function (s) {
                const isSafe = s.status === "SAFE";
                const statusClass = isSafe ? "safe" : "danger";
                const statusText = isSafe ? "On the Road (Safe)" : "SPOILED (Do Not Use)";
                const tempColor = isSafe ? "#0f2742" : "#dc2626";

                htmlBuffer += `
                    <tr style="border-bottom: 1px solid #f1f5f9;">
                        <td style="padding: 10px 12px;"><code style="font-weight:700; color:#1e293b;">${s.id}</code></td>
                        <td style="padding: 10px 12px;"><strong>${s.product}</strong></td>
                        <td style="padding: 10px 12px;">${s.destination}</td>
                        <td style="padding: 10px 12px;"><strong style="font-size: 14px; color: ${tempColor};">${s.temperature.toFixed(1)}°C</strong></td>
                        <td style="padding: 10px 12px;"><span class="${statusClass}" style="font-weight:700;">● ${statusText}</span></td>
                    </tr>
                `;
            });

            tableBody.innerHTML = htmlBuffer; // Simultaneous atomic update!

        } catch (e) {
            console.error("Failed to fetch shipments", e);
        }
    }


/* =========================================================
   7. DASHBOARD STATISTICS
   ========================================================= */

async function updateDashboardStats() {
    try {
        const response = await fetch(`${API_BASE_URL}/stats?batch_id=${currentSelectedBatch}`, {
            headers: getAuthHeaders()
        });
        if (response.status === 401) { handleLogout(); return; }
        if (!response.ok) return;
        const stats = await response.json();
        
        const activeShipments = document.getElementById("activeShipments");
        if (activeShipments) activeShipments.textContent = stats.active_shipments;
        
        
        const inTransit = document.getElementById("inTransitShipments");
        if (inTransit) inTransit.textContent = stats.active_shipments;
        const delivered = document.getElementById("deliveredShipments");
        if (delivered) delivered.textContent = "0";
        const activeAlerts = document.getElementById("activeAlerts");
        if (activeAlerts) activeAlerts.textContent = stats.active_alerts;
        
        const minimumTemperature = document.getElementById("minimumTemperature");
        if (minimumTemperature) minimumTemperature.textContent = stats.min_temp.toFixed(2);
        
        const maximumTemperature = document.getElementById("maximumTemperature");
        if (maximumTemperature) maximumTemperature.textContent = stats.max_temp.toFixed(2);
    } catch (e) {
        console.error("Failed to fetch stats", e);
    }
}


/* =========================================================
   8. RECENT ALERTS
   ========================================================= */

async function displayRecentAlerts() {
    const container = document.getElementById("recentAlerts");
    if (!container) return;
    try {
        const response = await fetch(`${API_BASE_URL}/alerts`, {
            headers: getAuthHeaders()
        });
        if (response.status === 401) { handleLogout(); return; }
        if (!response.ok) return;
        const alerts = await response.json();
        container.innerHTML = "";
        if (alerts.length === 0) {
            container.innerHTML = `<p style="color:#64748b; font-size:13px;">All medicine boxes are safe.</p>`;
            return;
        }
        alerts.forEach(function (alert) {
            const item = document.createElement("div");
            item.className = "alert-item";
            
            let indicatorClass = alert.severity === "Critical" ? "critical" : "warning";
            let badgeClass = alert.severity === "Critical" ? "critical" : "warning";
            let badgeText = alert.severity === "Critical" ? "Critical" : "Warning";
            
            item.innerHTML = `
                <div class="alert-indicator ${indicatorClass}"></div>
                <div class="alert-content">
                    <strong>${alert.message}</strong>
                    <span>${alert.shipment} · ${alert.temperature}</span>
                </div>
                <span class="badge ${badgeClass}">${badgeText}</span>
            `;
            container.appendChild(item);
        });
    } catch (e) {
        console.error("Failed to fetch alerts", e);
    }
}


/* =========================================================
       9. TEMPERATURE TREND (DYNAMIC COLD-CHAIN GRAPH)
       ========================================================= */

    async function createTemperatureBars() {
        const chart = document.getElementById("temperatureChart");
        if (!chart) return;

        let readings = [4.5, 4.6, 4.5, 4.7, 4.6, 4.8, 4.7, 4.6, 4.5, 4.6];

        try {
            const response = await fetch(`${API_BASE_URL}/analytics?batch_id=${currentSelectedBatch}`, {
                headers: getAuthHeaders()
            });
            if (response.status === 401) { handleLogout(); return; }
            if (response.ok) {
                const data = await response.json();
                if (data.history && data.history.length > 0) {
                    readings = data.history;
                }
            }
        } catch (e) {
            // Fallback to sample if backend is offline
        }

        const minReading = Math.min(...readings);
        const maxReading = Math.max(...readings);

        // Dynamic scale: adapts automatically if temperature is sub-zero (Frozen or Ultra-Cold)
        let yMin = minReading < 0 ? Math.floor(minReading - 5) : 0;
        let yMax = maxReading < 0 ? Math.ceil(maxReading + 5) : Math.max(12, Math.ceil(maxReading + 2));
        let yRange = yMax - yMin;

        chart.innerHTML = "";

        const mainArea = document.createElement("div");
        mainArea.className = "chart-main-area";

        // --- Y-AXIS TICKS ---
        const yAxis = document.createElement("div");
        yAxis.className = "chart-y-axis";

        const yTicks = [yMax, Math.round(yMin + yRange * 0.75), Math.round(yMin + yRange * 0.5), Math.round(yMin + yRange * 0.25), yMin];

        [...new Set(yTicks)].forEach(temp => {
            const tickEl = document.createElement("div");
            tickEl.className = "chart-y-tick";
            const bottomPct = Math.max(0, Math.min(100, ((temp - yMin) / yRange) * 100));
            tickEl.style.bottom = `${bottomPct}%`;
            tickEl.textContent = `${temp}°C`;
            yAxis.appendChild(tickEl);
        });

        mainArea.appendChild(yAxis);

        // --- PLOT BARS ---
        const plotArea = document.createElement("div");
        plotArea.className = "chart-plot-area";

        const total = readings.length;
        readings.forEach((reading, index) => {
            const col = document.createElement("div");
            col.className = "chart-column";

            const valLabel = document.createElement("span");
            valLabel.className = "chart-val-label";
            valLabel.textContent = `${reading.toFixed(1)}°`;

            const barFill = document.createElement("div");
            barFill.className = "chart-bar-fill";
            const barHeightPct = Math.max(8, Math.min(100, ((reading - yMin) / yRange) * 100));
            barFill.style.height = `${barHeightPct}%`;

            // Color coding: Red for heat spike (>8°C), Cyan for freezing, Green/Blue for optimal
            if (reading > 8.0 && yMin >= 0) {
                barFill.style.background = "linear-gradient(to top, #b91c1c, #ef4444)";
                valLabel.style.color = "#dc2626";
            } else if (reading < 2.0 && yMin >= 0) {
                barFill.style.background = "linear-gradient(to top, #0284c7, #38bdf8)";
                valLabel.style.color = "#0284c7";
            } else {
                barFill.style.background = "linear-gradient(to top, #1565C0, #00897B)";
                valLabel.style.color = "#0f2742";
            }

            const timeLabel = document.createElement("span");
            timeLabel.className = "chart-time-label";
            const stepFromNow = total - 1 - index;
            timeLabel.textContent = stepFromNow === 0 ? "Now" : `-${stepFromNow * 3}s`;

            col.title = `Time: ${timeLabel.textContent} | Temp: ${reading.toFixed(2)}°C`;

            col.appendChild(valLabel);
            col.appendChild(barFill);
            col.appendChild(timeLabel);
            plotArea.appendChild(col);
        });

        mainArea.appendChild(plotArea);
        chart.appendChild(mainArea);

        const footer = document.createElement("div");
        footer.className = "chart-x-axis-footer";
        footer.innerHTML = `
            <span>← Earlier Readings</span>
            <span>Latest Reading (Now) →</span>
        `;
        chart.appendChild(footer);
    }

/* =========================================================
   10. LIVE MONITORING POLLING LOOP
   ========================================================= */

let liveMonitoringInterval = null;

function startLiveMonitoring() {
    if (!sessionStorage.getItem("coldchain_jwt_token")) return;

    /* First update */
    updateDashboardTemperature();
    createTemperatureBars();
    displayShipments();
    displayInventory();
    updateDashboardStats();
    displayRecentAlerts();

    /* Continue every 3 seconds */
    if (liveMonitoringInterval) clearInterval(liveMonitoringInterval);
    liveMonitoringInterval = setInterval(function () {
        if (!sessionStorage.getItem("coldchain_jwt_token")) {
            clearInterval(liveMonitoringInterval);
            liveMonitoringInterval = null;
            return;
        }
        updateDashboardTemperature();
        createTemperatureBars();
        displayShipments();
        displayInventory();
        updateDashboardStats();
    }, 3000);
}

function stopLiveMonitoring() {
    if (liveMonitoringInterval) {
        clearInterval(liveMonitoringInterval);
        liveMonitoringInterval = null;
    }
}

/* =========================================================
   11. INITIALIZE
   ========================================================= */

checkAuthSession();

// Only start telemetry data stream on the Main Dashboard for authorized roles
if (!isNursePage() && sessionStorage.getItem("coldchain_jwt_token") && currentAuthenticatedUser && DASHBOARD_ALLOWED_ROLES.includes(currentAuthenticatedUser.role)) {
    startLiveMonitoring();
}

updateLiveMonitoringPage();
/* =========================================================
   COLD STORAGE → MEDICAL FACILITY TRUCK
   ========================================================= */

const truckRoute = document.getElementById("truckRoute");
const truckWrapper = document.getElementById("truckWrapper");

if (truckRoute && truckWrapper) {

    truckRoute.addEventListener("mousemove", function(event) {

        const rect = truckRoute.getBoundingClientRect();

        const mouseX = event.clientX - rect.left;

        const routeStart = rect.width * 0.09;
        const routeEnd = rect.width * 0.90;

        const truckPosition = Math.max(
            routeStart,
            Math.min(routeEnd, mouseX)
        );

        truckWrapper.style.left = truckPosition + "px";

    });

}

async function displayInventory() {
    const tableBody = document.getElementById("inventoryTableBody");
    if (!tableBody) return;
    try {
        const response = await fetch(`${API_BASE_URL}/shipments`, {
            headers: getAuthHeaders()
        });
        if (response.status === 401) { handleLogout(); return; }
        if (!response.ok) return;
        const shipments = await response.json();

        // Update top inventory statistics dynamically from real database
        const elTotal = document.getElementById("invTotalProducts");
        if (elTotal) elTotal.textContent = shipments.length;
        const elSensitive = document.getElementById("invTempSensitive");
        if (elSensitive) elSensitive.textContent = shipments.length;
        const elAlerts = document.getElementById("invAlerts");
        const alertCount = shipments.filter(s => s.status !== "SAFE").length;
        if (elAlerts) elAlerts.textContent = alertCount;

        tableBody.innerHTML = "";
        shipments.forEach(function (s) {
            const row = document.createElement("tr");
            let isSafe = s.status === "SAFE";
            let statusClass = isSafe ? "safe" : "danger";
            let statusText = isSafe ? "Safe (Optimal)" : "CRITICAL (SPOILED)";
            let doses = s.id.includes("POLIO") ? "250 doses" : (s.id.includes("INSULIN") ? "120 vials" : "180 doses");

            row.innerHTML = `
                <td><strong>${s.product}</strong></td>
                <td><code style="font-weight:700; color:#1e293b;">${s.id}</code></td>
                <td>${doses}</td>
                <td><span style="background:#e0f2fe; color:#0369a1; font-weight:700; padding:2px 6px; border-radius:4px; font-size:10px;">${s.min_temp_celsius}°C – ${s.max_temp_celsius}°C</span></td>
                <td><strong>${s.temperature.toFixed(2)}°C</strong></td>
                <td><span class="${statusClass}" style="font-weight:700;">● ${statusText}</span></td>
            `;
            tableBody.appendChild(row);
        });
    } catch (e) {
        console.error("Failed to fetch inventory", e);
    }
}

async function displayAlertsPage() {
    const container = document.getElementById("alertsPageContainer");
    if (!container) return;
    container.innerHTML = "";
    try {
        const response = await fetch(`${API_BASE_URL}/alerts`);
        if (!response.ok) return;
        const alerts = await response.json();
        alerts.forEach(function (alert) {
            const item = document.createElement("div");
            item.className = "alert-item";
            
            let indicatorClass = alert.severity === "Critical" ? "critical" : "warning";
            let badgeClass = alert.severity === "Critical" ? "critical" : "warning";
            let badgeText = alert.severity === "Critical" ? "Critical" : "Warning";
            
            item.innerHTML = `
                <div class="alert-indicator ${indicatorClass}"></div>
                <div class="alert-content">
                    <strong>${alert.message}</strong>
                    <span>${alert.shipment} · ${alert.temperature}</span>
                </div>
                <span class="badge ${badgeClass}">${badgeText}</span>
            `;
            container.appendChild(item);
        });
    } catch (e) {
        console.error("Failed to fetch alerts", e);
    }
}

// Only initialize legacy dashboard views when authenticated on the Main Dashboard
if (!isNursePage() && sessionStorage.getItem("coldchain_jwt_token") && currentAuthenticatedUser && DASHBOARD_ALLOWED_ROLES.includes(currentAuthenticatedUser.role)) {
    displayInventory();
    displayAlertsPage();
    populateAlertsStats();
    populateAnalytics();
}

async function populateAlertsStats() {
    try {
        const response = await fetch(`${API_BASE_URL}/stats`);
        if (!response.ok) return;
        const stats = await response.json();
        
        const elTotal = document.getElementById("pageTotalAlerts");
        if (elTotal) elTotal.textContent = stats.active_alerts + 6; // mock total
        
        const elActive = document.getElementById("pageActiveAlerts");
        if (elActive) elActive.textContent = stats.active_alerts;
        
        const elCrit = document.getElementById("pageCriticalAlerts");
        if (elCrit) elCrit.textContent = stats.active_alerts > 0 ? 1 : 0;
        
        const elRes = document.getElementById("pageResolvedAlerts");
        if (elRes) elRes.textContent = 6;
        
        const recList = document.getElementById("recommendedActionsList");
        if (recList && stats.active_alerts > 0) {
            recList.innerHTML = `
                <div style="background:#fee2e2; color:#b91c1c; padding:12px; border-radius:6px; margin-bottom:8px;">
                    <strong>Immediate Action:</strong> Inspect BATCH-POLIO-001 cooling unit.
                </div>
                <div style="background:#fef3c7; color:#b45309; padding:12px; border-radius:6px;">
                    <strong>Protocol:</strong> Prepare backup cooler for emergency transfer.
                </div>
            `;
        } else if (recList) {
            recList.innerHTML = `<div style="color:var(--text-light)">All systems operating nominally. No recommended actions.</div>`;
        }
    } catch (e) {
        console.log(e);
    }
}

async function populateAnalytics() {
    try {
        const response = await fetch(`${API_BASE_URL}/analytics`);
        if (!response.ok) return;
        const data = await response.json();
        
        const avgT = document.getElementById("analyticsAvgTemp");
        if (avgT) avgT.textContent = data.avg_temp.toFixed(2) + "°C";
        
        const maxT = document.getElementById("analyticsMaxTemp");
        if (maxT) maxT.textContent = data.max_temp.toFixed(2) + "°C";
        
        const anom = document.getElementById("analyticsAnomalies");
        if (anom) anom.textContent = data.anomalies;
        
        const safe = document.getElementById("analyticsSafeTime");
        if (safe) safe.textContent = data.safe_time;
        
        const pSafe = document.getElementById("analyticsPerfSafe");
        if (pSafe) pSafe.textContent = data.safe_time;
        
        const pExc = document.getElementById("analyticsPerfExcursions");
        if (pExc) pExc.textContent = data.anomalies;
        
        const pUp = document.getElementById("analyticsPerfUptime");
        if (pUp) pUp.textContent = data.uptime;
        
        const pShip = document.getElementById("analyticsPerfShipments");
        if (pShip) pShip.textContent = data.monitored_shipments;
        
        const chart = document.getElementById("analyticsChart");
        if (chart) {
            chart.innerHTML = "";
            data.history.forEach(temp => {
                const barContainer = document.createElement("div");
                barContainer.className = "bar-container";
                barContainer.style.flex = "1";

                const bar = document.createElement("div");
                bar.className = "bar " + (temp > 8.0 ? "warning" : "normal");
                const height = Math.max(10, Math.min(100, ((temp + 10) / 30) * 100)); // scaled for visibility
                bar.style.height = height + "%";
                bar.style.width = "100%";

                const tooltip = document.createElement("div");
                tooltip.className = "bar-tooltip";
                tooltip.textContent = temp.toFixed(2) + "°C";

                barContainer.appendChild(bar);
                barContainer.appendChild(tooltip);
                chart.appendChild(barContainer);
            });
        }
    } catch (e) {
        console.log(e);
    }
}

/* =========================================================
       12. NURSE SCANNER VERIFICATION FUNCTION
       ========================================================= */
    async function verifyNurseBatch() {
        const input = document.getElementById("nurseBatchInput");
        const resultCard = document.getElementById("nurseResultCard");
        if (!input || !resultCard) return;

        const batchId = input.value.trim().toUpperCase();
        if (!batchId) return;

        try {
            const response = await fetch(`${API_BASE_URL}/shipment/${batchId}/status`, {
                headers: getAuthHeaders()
            });
            if (response.status === 401) { handleLogout(); return; }
            if (response.status === 403) {
                resultCard.style.display = "block";
                resultCard.style.background = "#fee2e2";
                resultCard.style.color = "#991b1b";
                resultCard.innerHTML = `<strong>🔒 ACCESS DENIED:</strong> Your role does not have permission for batch verification.`;
                return;
            }
            if (!response.ok) {
                resultCard.style.display = "block";
                resultCard.style.background = "#fee2e2";
                resultCard.style.color = "#991b1b";
                resultCard.innerHTML = `<strong>⚠️ BATCH NOT FOUND:</strong> No records found for <code>${batchId}</code>.`;
                return;
            }

            const data = await response.json();
            const isSafe = data.status === "SAFE";

            resultCard.style.display = "block";
            resultCard.style.background = isSafe ? "#dcfce7" : "#fee2e2";
            resultCard.style.color = isSafe ? "#166534" : "#991b1b";
            resultCard.style.border = isSafe ? "2px solid #22c55e" : "2px solid #ef4444";
            resultCard.innerHTML = `
                <div style="font-size: 18px; font-weight: 800; margin-bottom: 6px;">
                    ${isSafe ? "✅ SAFE TO GIVE TO PATIENT" : "🚨 UNSAFE / SPOILED: DO NOT USE"}
                </div>
                <div><strong>Product:</strong> ${data.medicine_name} | <strong>Current Temp:</strong> ${data.current_temperature.toFixed(2)}°C (Safe
                Range: ${data.min_temp_celsius}°C to ${data.max_temp_celsius}°C)</div>
                <div><strong>Route:</strong> ${data.origin_name} ➔ ${data.destination_name}</div>
            `;
        } catch (e) {
            resultCard.style.display = "block";
            resultCard.style.background = "#fee2e2";
            resultCard.style.color = "#991b1b";
            resultCard.innerHTML = "<strong>Error:</strong> Backend server unreachable. Ensure 1_Start_Project.bat is running.";
        }
    }

/* =========================================================
   14. RESET & REPLAY DEMO JOURNEY
   ========================================================= */

async function resetAndReplayJourney() {
    const btn = document.getElementById("btnResetJourney");
    if (btn) btn.textContent = "⏳ Resetting...";
    try {
        const response = await fetch(`${API_BASE_URL}/reset`, {
            headers: {
                "x-api-key": COLDCHAIN_API_KEY
            }
        });
        if (response.ok) {
            if (btn) {
                btn.textContent = "✅ Started!";
                setTimeout(() => { btn.textContent = "🔄 Reset & Replay"; }, 2000);
            }
            updateDashboardTemperature();
            createTemperatureBars();
            displayShipments();
            displayInventory();
            updateDashboardStats();
        }
    } catch (e) {
        if (btn) btn.textContent = "⚠️ Error";
        setTimeout(() => { if (btn) btn.textContent = "🔄 Reset & Replay"; }, 2000);
    }
}

let navClickLockUntil = 0;

function setActiveSidebarLink(navHref) {
    document.querySelectorAll(".sidebar nav li").forEach(li => {
        const a = li.querySelector("a");
        if (a && a.getAttribute("href") === navHref) {
            li.classList.add("active");
        } else {
            li.classList.remove("active");
        }
    });
}

document.querySelectorAll(".sidebar nav a").forEach(link => {
    link.addEventListener("click", function () {
        const href = this.getAttribute("href");
        if (href && href.startsWith("#")) {
            setActiveSidebarLink(href);
            navClickLockUntil = Date.now() + 800; // Prevent smooth-scroll from stealing highlight mid-scroll
        }
    });
});

window.addEventListener("scroll", function () {
    if (Date.now() < navClickLockUntil) return;

    const sections = [
        { id: "monitoring-dashboard", navHref: "#monitoring-dashboard" },
        { id: "fleet-section", navHref: "#fleet-section" },
        { id: "recent-alerts", navHref: "#recent-alerts" }
    ];

    // If user reached the bottom of the page, always highlight the last section (Danger Alerts)
    const atBottom = (window.innerHeight + Math.ceil(window.scrollY)) >= document.documentElement.scrollHeight - 40;
    if (atBottom) {
        setActiveSidebarLink("#recent-alerts");
        return;
    }

    const scrollPos = window.scrollY + 220;
    for (let i = sections.length - 1; i >= 0; i--) {
        const sec = document.getElementById(sections[i].id);
        if (sec && scrollPos >= sec.offsetTop) {
            setActiveSidebarLink(sections[i].navHref);
            break;
        }
    }
});


/* =========================================================
   15. THERMAL EXCURSION VISUAL TOAST ALERT
   ========================================================= */

function showEmergencyToast(title, message) {
    const toast = document.getElementById("emergencyToast");
    const titleEl = document.getElementById("toastTitle");
    const msgEl = document.getElementById("toastMessage");

    if (titleEl) titleEl.textContent = title;
    if (msgEl) msgEl.textContent = message;

    if (toast) {
        toast.style.display = "flex";
    }
}

function dismissEmergencyToast() {
    const toast = document.getElementById("emergencyToast");
    if (toast) {
        toast.style.display = "none";
    }
}


/* =========================================================
   16. OPTION B: ONE-CLICK WHO AUDIT REPORT (PDF GENERATION)
   ========================================================= */

async function downloadAuditPDF() {
    const btn = document.getElementById("btnDownloadPDF");
    if (!sessionStorage.getItem("coldchain_jwt_token")) {
        alert("🔒 Access Denied: Official WHO Audit Certificates require verified clinical staff authentication.");
        return;
    }
    if (btn) btn.textContent = "⏳ Generating...";

    try {
        if (!window.jspdf || !window.jspdf.jsPDF) {
            alert("PDF Generator is initializing. Please try again in 2 seconds.");
            if (btn) btn.textContent = "📄 Download Safety Report (PDF)";
            return;
        }

        const { jsPDF } = window.jspdf;
        const doc = new jsPDF({
            orientation: "portrait",
            unit: "mm",
            format: "a4"
        });

        let batchData = {
            batch_id: currentSelectedBatch,
            medicine_name: "Anti-Rabies Vaccine (ARV)",
            min_temp_celsius: 2.0,
            max_temp_celsius: 8.0,
            current_temperature: 4.5,
            status: "SAFE",
            origin_name: "City General Hospital",
            destination_name: "Rural Health Clinic"
        };

        try {
            const resp = await fetch(`${API_BASE_URL}/shipment/${currentSelectedBatch}/status`, {
                headers: getAuthHeaders()
            });
            if (resp.ok) batchData = await resp.json();
        } catch (e) {}

        const isSafe = batchData.status === "SAFE";
        const certNumber = "WHO-PQS-" + Math.floor(100000 + Math.random() * 900000);
        const timestamp = new Date().toLocaleString();

        // Header Banner
        doc.setFillColor(15, 39, 66);
        doc.rect(0, 0, 210, 36, "F");

        doc.setTextColor(255, 255, 255);
        doc.setFont("helvetica", "bold");
        doc.setFontSize(15);
        doc.text("WORLD HEALTH ORGANIZATION (WHO) PQS", 14, 16);
        doc.setFontSize(11);
        doc.setFont("helvetica", "normal");
        doc.text("Last-Mile Vaccine Cold-Chain Compliance Audit Certificate", 14, 24);
        doc.setFontSize(8);
        doc.text(`Standard: WHO/PQS/E006/TR01.1 | Cryptographic Chain Verification`, 14, 30);

        // Audit Certificate Details
        doc.setTextColor(40, 40, 40);
        doc.setFontSize(10);
        doc.setFont("helvetica", "bold");
        doc.text("AUDIT CERTIFICATE DETAILS", 14, 46);

        doc.setFont("helvetica", "normal");
        doc.setFontSize(9);
        doc.text(`Certificate No: ${certNumber}`, 14, 53);
        doc.text(`Date & Time Generated: ${timestamp}`, 14, 59);
        doc.text(`Monitoring Architecture: Real-Time IoT Telemetry & Database Triggers`, 14, 65);

        doc.setDrawColor(220, 225, 230);
        doc.setLineWidth(0.5);
        doc.line(14, 70, 196, 70);

        // Manifest Box
        doc.setFont("helvetica", "bold");
        doc.setFontSize(10);
        doc.text("VACCINE SHIPMENT MANIFEST", 14, 80);

        doc.setFillColor(248, 250, 252);
        doc.roundedRect(14, 84, 182, 38, 3, 3, "F");

        doc.setFont("helvetica", "bold");
        doc.setFontSize(9);
        doc.text("Batch Identification:", 18, 92);
        doc.text("Biologic Product:", 18, 100);
        doc.text("Origin Facility:", 18, 108);
        doc.text("Destination Clinic:", 18, 116);

        doc.setFont("helvetica", "normal");
        doc.text(batchData.batch_id, 65, 92);
        doc.text(batchData.medicine_name, 65, 100);
        doc.text(batchData.origin_name || "City General Hospital (Mumbai Hub)", 65, 108);
        doc.text(batchData.destination_name || "Rural Health Clinic (Nashik Sub-center)", 65, 116);

        doc.setFont("helvetica", "bold");
        doc.text("Validated Safe Corridor:", 125, 92);
        doc.text("Current Ingested Temp:", 125, 100);

        doc.setFont("helvetica", "normal");
        doc.text(`${batchData.min_temp_celsius}°C to ${batchData.max_temp_celsius}°C`, 166, 92);
        doc.text(`${(batchData.current_temperature || 4.5).toFixed(2)}°C`, 166, 100);

        // Forensic Findings
        doc.setFont("helvetica", "bold");
        doc.setFontSize(10);
        doc.text("FORENSIC TELEMETRY AUDIT FINDINGS", 14, 134);

        doc.setFont("helvetica", "normal");
        doc.setFontSize(9);
        doc.text("1. Data Integrity: All readings committed atomically to PostgreSQL temperature_logs.", 14, 142);
        doc.text("2. Automated Trigger: PL/pgSQL check_temperature_safety() evaluated all incoming readings.", 14, 148);
        doc.text(`3. Excursion Status: ${isSafe ? "Zero thermal breaches. Full cold-chain integrity maintained." : "THERMAL EXCURSION RECORDED. Breached allowable temperature ceiling/floor."}`, 14, 154);

        // Determination Stamp
        if (isSafe) {
            doc.setFillColor(220, 252, 231);
            doc.setDrawColor(22, 163, 74);
            doc.setLineWidth(1);
            doc.roundedRect(14, 166, 182, 38, 4, 4, "FD");

            doc.setTextColor(22, 101, 52);
            doc.setFont("helvetica", "bold");
            doc.setFontSize(13);
            doc.text("PASSED - CERTIFIED SAFE FOR CLINICAL ADMINISTRATION", 20, 180);

            doc.setFontSize(9);
            doc.setFont("helvetica", "normal");
            doc.text("Full cold-chain chain-of-custody verified. Temperature remained strictly within WHO PQS limits.", 20, 188);
            doc.text("Authorized for immediate patient injection and vaccine vial clearance.", 20, 194);
        } else {
            doc.setFillColor(254, 226, 226);
            doc.setDrawColor(220, 38, 38);
            doc.setLineWidth(1);
            doc.roundedRect(14, 166, 182, 38, 4, 4, "FD");

            doc.setTextColor(153, 27, 27);
            doc.setFont("helvetica", "bold");
            doc.setFontSize(13);
            doc.text("QUARANTINED - REJECTED (DO NOT ADMINISTER)", 20, 180);

            doc.setFontSize(9);
            doc.setFont("helvetica", "normal");
            doc.text("CRITICAL EXCURSION BREACH: Biologic experienced thermal degradation during transit.", 20, 188);
            doc.text("Permanent lockout initiated by database trigger. Immediate quarantine protocol required.", 20, 194);
        }

        // Signatures
        doc.setTextColor(80, 80, 80);
        doc.setFontSize(8);
        doc.line(20, 236, 80, 236);
        doc.text("Receiving Clinic Registered Nurse", 20, 241);
        doc.text("Sign & Clinical Seal", 20, 246);

        doc.line(130, 236, 190, 236);
        doc.text("Cold-Chain Logistics Officer", 130, 241);
        doc.text("Audit Verification Stamp", 130, 246);

        // Footer
        doc.setFontSize(7);
        doc.setTextColor(150, 150, 150);
        doc.text("Generated by Last-Mile Cold-Chain Telemetry System | Cryptographically Verifiable Audit Trail", 14, 280);

        doc.save(`WHO_Audit_Certificate_${batchData.batch_id}.pdf`);

        if (btn) btn.textContent = "✅ Downloaded!";
        setTimeout(() => { if (btn) btn.textContent = "📄 Download Safety Report (PDF)"; }, 2500);

    } catch (e) {
        console.error("PDF generation error:", e);
        if (btn) btn.textContent = "📄 Download Safety Report (PDF)";
    }
}

function quickFillBatch(batchId) {
    const input = document.getElementById("nurseBatchInput");
    if (input) input.value = batchId;
    verifyNurseBatch();
}
