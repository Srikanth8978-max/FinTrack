/**
 * FinTrack Frontend Dashboard API Service
 * Handles communication with FastAPI /api/dashboard endpoints.
 */

const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL ||
  import.meta.env.VITE_API_URL ||
  'http://127.0.0.1:8000';

/**
 * Helper to build authenticated request headers.
 */
function getAuthHeaders(token) {
  const headers = {
    'Content-Type': 'application/json',
  };
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }
  return headers;
}

/**
 * Parse response errors from FastAPI.
 */
async function parseError(response, defaultMsg) {
  let message = defaultMsg || `Request failed with status ${response.status}.`;
  try {
    const errorData = await response.json();
    if (errorData.detail) {
      if (Array.isArray(errorData.detail)) {
        message = errorData.detail
          .map((e) => `${e.loc?.slice(-1)[0] || 'field'}: ${e.msg}`)
          .join(', ');
      } else if (typeof errorData.detail === 'string') {
        message = errorData.detail;
      }
    }
  } catch {
    // Non-JSON response
  }
  const err = new Error(message);
  err.status = response.status;
  return err;
}

/**
 * Fetch unified financial dashboard metrics for the authenticated user.
 */
export async function fetchDashboardSummary(accessToken) {
  const response = await fetch(`${API_BASE_URL}/api/dashboard/summary`, {
    method: 'GET',
    headers: getAuthHeaders(accessToken),
  });

  if (!response.ok) {
    throw await parseError(
      response,
      'Failed to load financial dashboard summary.'
    );
  }

  return response.json();
}
