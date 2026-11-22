

/* =========================================================
   LAST MILE COLD CHAIN TRACKER
   MAIN JAVASCRIPT
   ========================================================= */

const API_BASE_URL = (window.location.hostname === "localhost" || window.location.hostname === "127.0.0.1" || window.location.protocol === "file:")
    ? "http://127.0.0.1:8000"
    : "https://coldchain-tracker-3k66.onrender.com";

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

let currentSelectedBatch = "BATCH-RABIES-01";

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
        const response = await fetch(`${API_BASE_URL}/shipment/${currentSelectedBatch}/status`);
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
            if (aiMessage) aiMessage.textContent = "Thermal excursion detected! Temperature breached safe limits.";
            if (aiStability) {
                aiStability.textContent = "Unstable";
                aiStability.style.color = "#dc2626";
            }
            if (aiCompliance) {
                aiCompliance.textContent = "EXCURSION (0%)";
                aiCompliance.style.color = "#dc2626";
            }
        }
    }


/* =========================================================
       6. DISPLAY SHIPMENTS (INSTANT ATOMIC REPAINT)
       ========================================================= */

    async function displayShipments() {
        const tableBody = document.getElementById("shipmentTableBody");
        if (!tableBody) return;

        try {
            const response = await fetch(`${API_BASE_URL}/shipments`);
            if (!response.ok) return;
            const shipments = await response.json();

            // Build all 10 rows into a single string so the browser renders them at the exact same millisecond
            let htmlBuffer = "";
            shipments.forEach(function (s) {
                const isSafe = s.status === "SAFE";
                const statusClass = isSafe ? "safe" : "danger";
                const statusText = isSafe ? "In Transit (Safe)" : "CRITICAL (SPOILED)";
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
        const response = await fetch(`${API_BASE_URL}/stats?batch_id=${currentSelectedBatch}`);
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


/* =========================================================
       9. TEMPERATURE TREND (DYNAMIC COLD-CHAIN GRAPH)
       ========================================================= */

    async function createTemperatureBars() {
        const chart = document.getElementById("temperatureChart");
        if (!chart) return;

        let readings = [4.5, 4.6, 4.5, 4.7, 4.6, 4.8, 4.7, 4.6, 4.5, 4.6];

        try {
            const response = await fetch(`${API_BASE_URL}/analytics?batch_id=${currentSelectedBatch}`);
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
            <span>← Past Telemetry (Time Elapsed)</span>
            <span>Live Sensor Feed (Now) →</span>
        `;
        chart.appendChild(footer);
    }

/* =========================================================
   10. MAP INITIALIZATION & LOGIC
   ========================================================= */

function startLiveMonitoring() {
    /* First update */

    updateDashboardTemperature();
    createTemperatureBars();
    displayShipments();
    displayInventory();
    updateDashboardStats();


    /* Continue every 3 seconds */

    setInterval(function () {
        updateDashboardTemperature();
        createTemperatureBars();
        displayShipments();
        displayInventory();
        updateDashboardStats();
    }, 3000);

}


/* =========================================================
   11. INITIALIZE
   ========================================================= */

displayShipments();

updateDashboardStats();

displayRecentAlerts();

createTemperatureBars();

startLiveMonitoring();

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
        const response = await fetch(`${API_BASE_URL}/shipments`);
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

// Add these to INITIALIZE
displayInventory();
displayAlertsPage();
populateAlertsStats();
populateAnalytics();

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
            const response = await fetch(`${API_BASE_URL}/shipment/${batchId}/status`);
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
                    ${isSafe ? "✅ SAFE TO ADMINISTER TO PATIENT" : "🚨 QUARANTINED - DO NOT USE (SPOILED)"}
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
        const response = await fetch(`${API_BASE_URL}/reset`);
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

document.querySelectorAll(".sidebar nav a").forEach(link => {
    link.addEventListener("click", function () {
        document.querySelectorAll(".sidebar nav li").forEach(li => li.classList.remove("active"));
        this.parentElement.classList.add("active");
    });
});

window.addEventListener("scroll", function () {
    const sections = [
        { id: "hero", navHref: "index.html" },
        { id: "monitoring-dashboard", navHref: "#monitoring-dashboard" },
        { id: "fleet-section", navHref: "#fleet-section" },
        { id: "nurse-scanner", navHref: "#nurse-scanner" }
    ];
    let scrollPos = window.scrollY + 220;

    for (let i = sections.length - 1; i >= 0; i--) {
        const sec = document.getElementById(sections[i].id);
        if (sec && scrollPos >= sec.offsetTop) {
            document.querySelectorAll(".sidebar nav li").forEach(li => {
                const a = li.querySelector("a");
                if (a && a.getAttribute("href") === sections[i].navHref) {
                    li.classList.add("active");
                } else {
                    li.classList.remove("active");
                }
            });
            break;
        }
    }
});
