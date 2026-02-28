import express from "express";
import dotenv from "dotenv";
import cors from "cors";
import http from "http";
import { Server } from "socket.io";
import path from "path";
import { fileURLToPath } from "url";

import connectDB from "./config/db.js";
import shipmentRoutes from "./routes/shipmentRoutes.js";
import userRoutes from "./routes/userRoutes.js";
import vehicleRoutes from "./routes/vehicleRoutes.js";
import Shipment from "./models/Shipment.js";

dotenv.config();
connectDB();

const app = express(); // ✅ 1. Initialize app first

// ✅ 2. Setup path helpers for ES Modules
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// ------------------ MIDDLEWARE ------------------
app.use(cors({
  origin: "*", 
  methods: ["GET", "POST", "PUT", "DELETE"],
  allowedHeaders: ["Content-Type", "Authorization", "ngrok-skip-browser-warning"]
}));

app.use(express.json());

// ✅ 3. Tell the app to serve the frontend folder
// Since your server is in /src, we go up two levels to find /frontend
app.use(express.static(path.join(__dirname, "../../frontend"))); 

// ------------------ ROUTES ------------------
app.use("/api/vehicles", vehicleRoutes);
app.use("/api/users", userRoutes);
app.use("/api/shipments", shipmentRoutes);

app.get("/api/test", (req, res) => {
  res.json({ success: true, message: "Backend is working!" });
});

// Root route (optional, since static files usually handle this)
app.get("/", (req, res) => {
  res.send("API is running...");
});

// ------------------ ERROR HANDLER ------------------
app.use((err, req, res, next) => {
  res.status(500).json({
    success: false,
    message: err.message
  });
});

// ================== SOCKET + SERVER ==================

const PORT = process.env.PORT || 5000;
const server = http.createServer(app);

// ✅ CREATE SOCKET SERVER
const io = new Server(server, {
  cors: {
    origin: "*",
    methods: ["GET", "POST"],
    allowedHeaders: ["ngrok-skip-browser-warning"],
    credentials: true
  }
});

// ✅ CONNECTION HANDLER
io.on("connection", (socket) => {
  console.log("✅ Client connected:", socket.id);

  // ------------------ JOIN SHIPMENT ROOM ------------------
  socket.on("join-shipment", (shipmentId) => {
    socket.join(shipmentId);
    console.log(`📦 Client joined shipment room: ${shipmentId}`);
  });

  // ------------------ DRIVER SENDING LIVE GPS ------------------
  socket.on("driver-location", async (data) => {
    try {
      const { shipmentId, lat, lng } = data;

      // Update Database
      const shipment = await Shipment.findOne({ shipmentId });
      if (!shipment) return;

      shipment.currentLocation.coordinates = { lat, lng };
      await shipment.save();

      // 🔥 Emit only to users tracking this shipment
      io.to(shipmentId).emit("shipment-location-update", {
        shipmentId,
        lat,
        lng,
      });

      console.log(`📡 [${shipmentId}] Live location sent:`, lat, lng);

    } catch (error) {
      console.log("Socket Error:", error);
    }
  });

  // ------------------ DISCONNECT ------------------
  socket.on("disconnect", () => {
    console.log("❌ Client disconnected:", socket.id);
  });
});

// ✅ START SERVER
server.listen(PORT, () => {
  console.log(`🚀 Server running on port ${PORT}`);
});