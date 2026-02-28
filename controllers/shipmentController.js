import Shipment from "../models/Shipment.js";

/* ========================================= */
/* CREATE SHIPMENT */
/* ========================================= */
export const createShipment = async (req, res) => {
  try {
    const { shipmentId, origin, destination } = req.body;

    const shipment = await Shipment.create({
      shipmentId,
      origin,
      destination,

      status: "ORDER_PLACED",

      currentLocation: {
        coordinates: {
          lat: origin.coordinates.lat,
          lng: origin.coordinates.lng,
        },
      },

      timeline: [
        {
          status: "ORDER_PLACED",
          location: origin.city,
          timestamp: new Date(),
        },
      ],
    });

    res.status(201).json({
      success: true,
      message: "Shipment created successfully",
      shipment,
    });
  } catch (error) {
    console.error("Create Shipment Error:", error);
    res.status(500).json({ success: false, message: error.message });
  }
};
/* ========================================= */
/* GET ALL SHIPMENTS */
/* ========================================= */
export const getShipments = async (req, res) => {
  try {
    const shipments = await Shipment.find();
    res.status(200).json({
      success: true,
      shipments,
    });
  } catch (error) {
    console.error("Get Shipments Error:", error);
    res.status(500).json({ success: false, message: error.message });
  }
};

/* ========================================= */
/* TRACK SHIPMENT (PUBLIC) */
/* ========================================= */
/* ========================================= */
/* TRACK SHIPMENT (SMART VERSION) */
/* ========================================= */
/* ========================================= */
/* TRACK SHIPMENT (CONTROLLED + SMART) */
/* ========================================= */
export const trackShipment = async (req, res) => {
  try {
    const { shipmentId } = req.params;

    const shipment = await Shipment.findOne({ shipmentId });

    if (!shipment) {
      return res.status(404).json({
        success: false,
        message: "Shipment not found",
      });
    }

    const current = shipment.currentLocation.coordinates;
    const destination = shipment.destination.coordinates;

    /* ============================= */
    /* 1️⃣ CALCULATE DISTANCE (KM)   */
    /* ============================= */
    const toRad = (value) => (value * Math.PI) / 180;
    const R = 6371;

    const dLat = toRad(destination.lat - current.lat);
    const dLng = toRad(destination.lng - current.lng);

    const a =
      Math.sin(dLat / 2) ** 2 +
      Math.cos(toRad(current.lat)) *
        Math.cos(toRad(destination.lat)) *
        Math.sin(dLng / 2) ** 2;

    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    const distanceKm = R * c;

    /* ============================= */
    /* 2️⃣ AUTO STATUS PROGRESSION   */
    /* ============================= */
    const updateStatus = (newStatus) => {
      if (
        validTransitions[shipment.status] &&
        validTransitions[shipment.status].includes(newStatus)
      ) {
        shipment.status = newStatus;

        shipment.timeline.push({
          status: newStatus,
          location: `${current.lat}, ${current.lng}`,
          timestamp: new Date(),
        });
      }
    };

    if (distanceKm < 500 && shipment.status === "ORDER_PLACED") {
      updateStatus("PICKED_UP");
    }

    if (distanceKm < 300 && shipment.status === "PICKED_UP") {
      updateStatus("IN_TRANSIT");
    }

    if (distanceKm < 100 && shipment.status === "IN_TRANSIT") {
      updateStatus("OUT_FOR_DELIVERY");
    }

    /* ============================= */
    /* 3️⃣ MOVE TRUCK TOWARD DEST    */
    /* ============================= */
    if (shipment.status !== "DELIVERED") {
      const moveFactor = 0.02;

      current.lat += (destination.lat - current.lat) * moveFactor;
      current.lng += (destination.lng - current.lng) * moveFactor;
    }

    /* ============================= */
    /* 4️⃣ CHECK IF DELIVERED        */
    /* ============================= */
    if (distanceKm < 5 && shipment.status === "OUT_FOR_DELIVERY") {
      updateStatus("DELIVERED");

      shipment.delivery.actualDelivery = new Date();

      shipment.currentLocation.coordinates = {
        lat: destination.lat,
        lng: destination.lng,
      };
    }

    /* ============================= */
    /* 5️⃣ ETA CALCULATION           */
    /* ============================= */
    const averageSpeedKmPerHour = 50;
    const etaHours = distanceKm / averageSpeedKmPerHour;
    const etaMilliseconds = etaHours * 60 * 60 * 1000;
    const estimatedArrival = new Date(Date.now() + etaMilliseconds);

    shipment.delivery.estimatedDelivery = estimatedArrival;

    await shipment.save();

    res.status(200).json({
      success: true,
      shipment,
      trackingInfo: {
        distanceRemainingKm: distanceKm.toFixed(2),
        etaHours: etaHours.toFixed(2),
        estimatedDelivery: estimatedArrival,
      },
    });

  } catch (error) {
    console.error("Track Shipment Error:", error);
    res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

/* ========================================= */
/* DELETE SHIPMENT */
/* ========================================= */
export const deleteShipment = async (req, res) => {
  try {
    const shipment = await Shipment.findByIdAndDelete(req.params.id);

    if (!shipment) {
      return res.status(404).json({
        success: false,
        message: "Shipment not found",
      });
    }

    res.status(200).json({
      success: true,
      message: "Shipment deleted successfully",
    });
  } catch (error) {
    console.error("Delete Shipment Error:", error);
    res.status(500).json({ success: false, message: error.message });
  }
};

/* ========================================= */
/* GET SHIPMENT BY ID */
/* ========================================= */
export const getShipmentById = async (req, res) => {
  try {
    const shipment = await Shipment.findOne({
      shipmentId: req.params.id,
    });

    if (!shipment) {
      return res.status(404).json({
        success: false,
        message: "Shipment not found",
      });
    }

    res.status(200).json({
      success: true,
      shipment,
    });
  } catch (error) {
    console.error("Get Shipment By ID Error:", error);
    res.status(500).json({ success: false, message: error.message });
  }
};

/* UPDATE SHIPMENT STATUS (CONTROLLED) */
/* ========================================= */
const validTransitions = {
  ORDER_PLACED: ["PICKED_UP", "CANCELLED"],
  PICKED_UP: ["IN_TRANSIT"],
  IN_TRANSIT: ["OUT_FOR_DELIVERY"],
  OUT_FOR_DELIVERY: ["DELIVERED", "FAILED_ATTEMPT"],
  FAILED_ATTEMPT: ["OUT_FOR_DELIVERY", "CANCELLED"],
  DELIVERED: [],
  CANCELLED: [],
};

export const updateShipmentStatus = async (req, res) => {
  try {
    const { shipmentId } = req.params;
    const { status, location } = req.body;

    const shipment = await Shipment.findOne({ shipmentId });

    if (!shipment) {
      return res.status(404).json({
        success: false,
        message: "Shipment not found",
      });
    }

    const currentStatus = shipment.status;

    // ❌ Prevent updates if already finished
    if (currentStatus === "DELIVERED" || currentStatus === "CANCELLED") {
      return res.status(400).json({
        success: false,
        message: `Shipment already ${currentStatus}. No further updates allowed.`,
      });
    }

    // ❌ Prevent invalid transitions
    if (!validTransitions[currentStatus].includes(status)) {
      return res.status(400).json({
        success: false,
        message: `Invalid transition from ${currentStatus} to ${status}`,
      });
    }

    // ✅ Update status
    shipment.status = status;

    // ✅ Always push timeline entry
    shipment.timeline.push({
      status,
      location:
        location ||
        `${shipment.currentLocation.coordinates.lat}, ${shipment.currentLocation.coordinates.lng}`,
      timestamp: new Date(),
    });

    await shipment.save();

    res.status(200).json({
      success: true,
      message: "Shipment status updated successfully",
      shipment,
    });
  } catch (error) {
    console.error("Update Shipment Error:", error);
    res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};