import { Router } from "express";
import mongoose from "mongoose";
import authRoutes from "./auth.routes.js";

const router = Router();

router.get("/health", (_req, res) => {
  const dbUp = mongoose.connection.readyState === 1;
  res.status(dbUp ? 200 : 503).json({
    success: dbUp,
    message: dbUp ? "OK" : "Database unavailable",
    data: { uptime: Math.round(process.uptime()), db: dbUp ? "connected" : "disconnected" },
  });
});

router.use("/auth", authRoutes);

export default router;
