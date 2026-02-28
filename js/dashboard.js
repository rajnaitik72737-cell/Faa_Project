// Protect page
if (!localStorage.getItem("token")) {
  window.location.href = "login.html";
}

function createShipment() {
  const shipmentId = document.getElementById("shipmentId").value;
  const origin = document.getElementById("origin").value;
  const destination = document.getElementById("destination").value;
  const status = document.getElementById("status").value;
  const message = document.getElementById("message");

  fetch("http://localhost:5000/api/shipments", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Authorization": `Bearer ${localStorage.getItem("token")}`
    },
    body: JSON.stringify({
      shipmentId,
      origin,
      destination,
      status
    })
  })
    .then(res => res.json())
    .then(data => {
      message.innerText = "Shipment Created Successfully!";
    })
    .catch(() => {
      message.innerText = "Error creating shipment";
    });
}
