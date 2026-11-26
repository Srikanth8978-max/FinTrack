/**
 * FinTrack Frontend Borrowed Records API Service
 * Handles communication with FastAPI /api/borrowed-records endpoints.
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
 * Save a calculated borrowed loan record to PostgreSQL.
 */
export async function saveBorrowedRecord(recordData, accessToken) {
  const payload = {
    lender_name: recordData.lenderName.trim(),
    principal: Number(recordData.principal),
    rate: Number(recordData.rate),
    rate_period: recordData.ratePeriod.toLowerCase().trim(),
    duration_months: parseInt(recordData.durationMonths, 10),
  };

  try {
    const response = await fetch(`${API_BASE_URL}/api/borrowed-records`, {
      method: 'POST',
      headers: getAuthHeaders(accessToken),
      body: JSON.stringify(payload),
    });

    if (!response.ok) {
      throw await parseError(response, 'Failed to save borrowed record.');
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
 * Retrieve all borrowed records and outstanding totals for the authenticated user.
 */
export async function fetchBorrowedRecords(accessToken) {
  try {
    const response = await fetch(`${API_BASE_URL}/api/borrowed-records`, {
      method: 'GET',
      headers: getAuthHeaders(accessToken),
    });

    if (!response.ok) {
      throw await parseError(response, 'Failed to fetch borrowed records.');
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
 * Mark an active loan record as fully repaid.
 */
export async function markBorrowedRecordRepaid(recordId, accessToken) {
  try {
    const response = await fetch(`${API_BASE_URL}/api/borrowed-records/${recordId}/repay`, {
      method: 'PATCH',
      headers: getAuthHeaders(accessToken),
    });

    if (!response.ok) {
      throw await parseError(response, 'Failed to mark loan as repaid.');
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
 * Permanently delete a borrowed record from PostgreSQL.
 */
export async function deleteBorrowedRecord(recordId, accessToken) {
  try {
    const response = await fetch(`${API_BASE_URL}/api/borrowed-records/${recordId}`, {
      method: 'DELETE',
      headers: getAuthHeaders(accessToken),
    });

    if (!response.ok) {
      throw await parseError(response, 'Failed to delete borrowed record.');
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
