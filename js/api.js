const BASE_URL = "http://localhost:5000";

// get token from browser storage
function getToken() {
  return localStorage.getItem("token");
}

// headers for protected APIs
function authHeaders() {
  return {
    "Content-Type": "application/json",
    "Authorization": `Bearer ${getToken()}`
  };
}
