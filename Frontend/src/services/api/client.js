import axios from "axios";
import { getToken, clearToken } from "./tokenStorage.js";

export const BASE_URL = (
  import.meta.env.VITE_PAYROLL_API_BASE_URL || "http://localhost:5001/api/payroll"
).replace(/\/$/, "");

export const client = axios.create({
  baseURL: BASE_URL,
  headers: { "Content-Type": "application/json" },
});

client.interceptors.request.use((config) => {
  const token = getToken();
  if (token) config.headers.Authorization = `Bearer ${token}`;
  if (typeof FormData !== "undefined" && config.data instanceof FormData) {
    delete config.headers["Content-Type"];
  }
  return config;
});

client.interceptors.response.use(
  (response) => response.data,
  (error) => {
    if (error?.response?.status === 401) clearToken();
    const message =
      error?.response?.data?.message || error?.message || "Request failed";
    return Promise.reject(new Error(message));
  },
);
