// src/services/boothAssignmentService.js
import { api } from "./api";

export const boothAssignmentService = {
  // 1. POST /api/boothAssignment/assignBooth/{boothId}
  // assignmentData: { employeeId: 1, assignmentDate: "2026-11-25" }
  assignBooth: (boothId, assignmentData) => {
    return api.post(`/boothAssignment/assignBooth/${boothId}`, assignmentData);
  },

  // 2. GET /api/boothAssignment/assignBoothRecords?page=0&size=10
  // 2. GET /api/boothAssignment/assignBoothRecords?page=0&size=10&boothId=...
  getBoothAssignmentRecords: (page = 0, size = 10, boothId = null) => {
    let query = `/boothAssignment/assignBoothRecords?page=${page}&size=${size}`;
    
    if (boothId && boothId.trim() !== "") {
      query += `&boothId=${encodeURIComponent(boothId.trim())}`;
    }
    
    return api.get(query);
  },

  getMyAssignmentToday: () => {
  return api.get("/boothAssignment/my-todays-assignment");
  },
};