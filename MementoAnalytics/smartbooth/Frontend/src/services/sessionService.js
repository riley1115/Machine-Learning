// src/services/sessionService.js
import { api } from "./api";

export const sessionService = {
  // 1. GET /api/session/packages
  getPackages: () => {
    return api.get("/session/packages");
  },

  // 2. GET /api/session/addons
  getAddOns: () => {
    return api.get("/session/addons");
  },

  // 3. POST /api/session/complete
  completeSession: (sessionData) => {
    return api.post("/session/complete", sessionData);
  },

};