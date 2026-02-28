const BASE_URL = "https://nonchurched-abbie-nondetractively.ngrok-free.dev";
const socket = io(BASE_URL, {
  transports: ["websocket", "polling"] // Ensures stable connection over tunnels
});

let map;
let marker;
let currentShipmentId;
let previousPosition = null;

/* ================= TRUCK ICON ================= */

const truckIcon = L.divIcon({
  className: "truck-icon",
  html: `
    <div class="truck-wrapper">
      <div class="delivery-glow"></div>
      <div class="heading-arrow"></div>
      <svg class="truck-svg" viewBox="0 0 64 64">
        <rect x="8" y="18" width="34" height="20" rx="4" fill="#3b82f6"/>
        <rect x="42" y="24" width="14" height="14" rx="2" fill="#2563eb"/>
        <circle cx="20" cy="42" r="6" fill="#111"/>
        <circle cx="48" cy="42" r="6" fill="#111"/>
      </svg>
    </div>
  `,
  iconSize: [64, 64],
  iconAnchor: [32, 32]
});

/* ================= SOCKET LISTENER ================= */

socket.on("shipment-location-update", (data) => {
  if (!marker) return;

  const { lat, lng } = data;
  const newPosition = [lat, lng];

  // Move marker
  marker.setLatLng(newPosition);

  // Handle Rotation
  if (previousPosition) {
    const bearing = getBearing(previousPosition, L.latLng(lat, lng));
    rotateTruckSmoothly(bearing);
  }

  previousPosition = L.latLng(lat, lng);
  console.log("🚚 Truck moved to:", lat, lng);
});

/* ================= TRACK SHIPMENT ================= */

async function trackShipment() {
  const trackingId = document.getElementById("trackingId").value;
  if (!trackingId) return alert("Enter tracking ID");

  try {
    // ✅ ADDED: ngrok-skip-browser-warning header to prevent HTML responses
    const response = await fetch(`${BASE_URL}/api/shipments/track/${trackingId}`, {
      headers: {
        "ngrok-skip-browser-warning": "true"
      }
    });

    // Check if the response is actually JSON
    const contentType = response.headers.get("content-type");
    if (!contentType || !contentType.includes("application/json")) {
      const text = await response.text();
      console.error("Received non-JSON response:", text);
      return alert("Error: Received invalid response from server. Make sure you are logged into Ngrok.");
    }

    const data = await response.json();

    if (!data.success) return alert("Shipment not found");

    const shipment = data.shipment;
    currentShipmentId = shipment.shipmentId;

    document.getElementById("result").innerHTML = `
      <div class="shipment-card">
        <p><b>From:</b> ${shipment.origin.city}</p>
        <p><b>To:</b> ${shipment.destination.city}</p>
        <p><b>Status:</b> ${shipment.status}</p>
        <div id="map" style="height:400px; margin-top:15px; border-radius:10px; border: 1px solid #ddd;"></div>
      </div>
    `;

    const oLat = parseFloat(shipment.origin.coordinates.lat);
    const oLng = parseFloat(shipment.origin.coordinates.lng);
    const dLat = parseFloat(shipment.destination.coordinates.lat);
    const dLng = parseFloat(shipment.destination.coordinates.lng);

    if (isNaN(oLat) || isNaN(dLat)) {
      return alert("Error: Shipment has invalid coordinate data.");
    }

    initializeMap(oLat, oLng, dLat, dLng);

    // Join socket room
    socket.emit("join-shipment", shipment.shipmentId);
    console.log("✅ Joined room:", shipment.shipmentId);

  } catch (error) {
    console.error("Tracking Error:", error);
    alert("Could not connect to tracking server.");
  }
}

/* ================= INITIALIZE MAP ================= */

function initializeMap(originLat, originLng, destinationLat, destinationLng) {
  if (map) map.remove();

  map = L.map("map").setView([originLat, originLng], 7);

  L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
    attribution: "© OpenStreetMap contributors"
  }).addTo(map);

  setTimeout(() => { map.invalidateSize(); }, 100);

  marker = L.marker([originLat, originLng], { icon: truckIcon }).addTo(map);
  previousPosition = L.latLng(originLat, originLng);

  const routingControl = L.Routing.control({
    waypoints: [
      L.latLng(originLat, originLng),
      L.latLng(destinationLat, destinationLng)
    ],
    show: false,
    addWaypoints: false,
    draggableWaypoints: false,
    lineOptions: {
      styles: [
        { color: "#ffffff", weight: 8, opacity: 0.6 },
        { color: "#d116c2", weight: 5, opacity: 1 }
      ]
    },
    createMarker: () => null,
    router: L.Routing.osrmv1({
      serviceUrl: "https://router.project-osrm.org/route/v1"
    })
  }).addTo(map);

  routingControl.on("routesfound", function (e) {
    const routes = e.routes;
    if (routes && routes.length > 0 && routes[0].bounds) {
      const routeBounds = L.latLngBounds(routes[0].bounds);
      if (routeBounds.isValid()) {
        map.fitBounds(routeBounds, { padding: [50, 50] });
      }
    }
  });
}

/* ================= BEARING CALCULATION ================= */

function getBearing(start, end) {
  const lat1 = start.lat * Math.PI / 180;
  const lat2 = end.lat * Math.PI / 180;
  const dLon = (end.lng - start.lng) * Math.PI / 180;
  const y = Math.sin(dLon) * Math.cos(lat2);
  const x = Math.cos(lat1) * Math.sin(lat2) - Math.sin(lat1) * Math.cos(lat2) * Math.cos(dLon);
  const brng = Math.atan2(y, x);
  return (brng * 180 / Math.PI + 360) % 360;
}

/* ================= SMOOTH ROTATION ================= */

function rotateTruckSmoothly(targetAngle) {
  const icon = marker.getElement();
  if (!icon) return;
  if (marker.options.currentRotation === undefined) marker.options.currentRotation = 0;

  let currentAngle = marker.options.currentRotation;
  let diff = targetAngle - currentAngle;
  diff = ((diff + 540) % 360) - 180;
  const newAngle = currentAngle + diff;
  marker.options.currentRotation = newAngle;

  const wrapper = icon.querySelector(".truck-wrapper");
  if (wrapper) {
    wrapper.style.transition = "transform 0.5s ease-out";
    wrapper.style.transform = `rotate(${newAngle}deg)`;
  }
}