/**
 * FinTrack Frontend Lent Records API Service
 * Handles communication with FastAPI /api/lent-records endpoints.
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
 * Parse response errors from FastAPI / Pydantic.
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
 * Save a calculated lent loan record to PostgreSQL.
 */
export async function saveLentRecord(recordData, accessToken) {
  const payload = {
    borrower_name: recordData.borrowerName.trim(),
    principal: Number(recordData.principal),
    rate: Number(recordData.rate),
    rate_period: recordData.ratePeriod.toLowerCase().trim(),
    duration_months: parseInt(recordData.durationMonths, 10),
  };

  try {
    const response = await fetch(`${API_BASE_URL}/api/lent-records`, {
      method: 'POST',
      headers: getAuthHeaders(accessToken),
      body: JSON.stringify(payload),
    });

    if (!response.ok) {
      throw await parseError(response, 'Failed to save lent record.');
    }

    return await response.json();
  } catch (err) {
    if (err.name === 'TypeError' && err.message.includes('fetch')) {
      throw new Error(
        'Unable to connect to the backend server. Please ensure FastAPI is running.'
      );
    }
    throw err;
  }
}

/**
 * Retrieve all lent records and receivable totals for the authenticated user.
 */
export async function fetchLentRecords(accessToken) {
  try {
    const response = await fetch(`${API_BASE_URL}/api/lent-records`, {
      method: 'GET',
      headers: getAuthHeaders(accessToken),
    });

    if (!response.ok) {
      throw await parseError(response, 'Failed to fetch lent records.');
    }

    return await response.json();
  } catch (err) {
    if (err.name === 'TypeError' && err.message.includes('fetch')) {
      throw new Error(
        'Unable to connect to the backend server. Please ensure FastAPI is running.'
      );
    }
    throw err;
  }
}

/**
 * Mark an active lent loan record as fully received.
 */
export async function markLentRecordReceived(recordId, accessToken) {
  try {
    const response = await fetch(`${API_BASE_URL}/api/lent-records/${recordId}/receive`, {
      method: 'PATCH',
      headers: getAuthHeaders(accessToken),
    });

    if (!response.ok) {
      throw await parseError(response, 'Failed to mark loan as received.');
    }

    return await response.json();
  } catch (err) {
    if (err.name === 'TypeError' && err.message.includes('fetch')) {
      throw new Error(
        'Unable to connect to the backend server. Please ensure FastAPI is running.'
      );
    }
    throw err;
  }
}

/**
 * Permanently delete a lent record from PostgreSQL.
 */
export async function deleteLentRecord(recordId, accessToken) {
  try {
    const response = await fetch(`${API_BASE_URL}/api/lent-records/${recordId}`, {
      method: 'DELETE',
      headers: getAuthHeaders(accessToken),
    });

    if (!response.ok) {
      throw await parseError(response, 'Failed to delete lent record.');
    }

    return await response.json();
  } catch (err) {
    if (err.name === 'TypeError' && err.message.includes('fetch')) {
      throw new Error(
        'Unable to connect to the backend server. Please ensure FastAPI is running.'
      );
    }
    throw err;
  }
}
