/**
 * FinTrack Frontend EMI Management API Service
 * Handles communication with FastAPI /api/emi-loans endpoints.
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
 * Save an EMI loan and its entire schedule atomically in PostgreSQL.
 */
export async function saveEmiLoan(loanData, accessToken) {
  const payload = {
    loan_purpose: loanData.loanPurpose.trim(),
    start_date: loanData.startDate,
    end_date: loanData.endDate,
    principal: Number(loanData.principal),
    interest_rate: Number(loanData.interestRate),
    rate_period: loanData.ratePeriod.toLowerCase().trim(),
  };

  try {
    const response = await fetch(`${API_BASE_URL}/api/emi-loans`, {
      method: 'POST',
      headers: getAuthHeaders(accessToken),
      body: JSON.stringify(payload),
    });

    if (!response.ok) {
      throw await parseError(response, 'Failed to save EMI loan.');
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
 * Retrieve all EMI loans and portfolio summary for the authenticated user.
 */
export async function fetchEmiLoans(accessToken) {
  try {
    const response = await fetch(`${API_BASE_URL}/api/emi-loans`, {
      method: 'GET',
      headers: getAuthHeaders(accessToken),
    });

    if (!response.ok) {
      throw await parseError(response, 'Failed to fetch EMI loans.');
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
 * Retrieve a single EMI loan with its full payment schedule.
 */
export async function fetchEmiLoanById(loanId, accessToken) {
  try {
    const response = await fetch(`${API_BASE_URL}/api/emi-loans/${loanId}`, {
      method: 'GET',
      headers: getAuthHeaders(accessToken),
    });

    if (!response.ok) {
      throw await parseError(response, 'Failed to fetch EMI loan details.');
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
 * Mark an EMI instalment as paid (enforcing chronological order).
 */
export async function markEmiInstallmentPaid(loanId, installmentId, accessToken) {
  try {
    const response = await fetch(
      `${API_BASE_URL}/api/emi-loans/${loanId}/installments/${installmentId}/pay`,
      {
        method: 'PATCH',
        headers: getAuthHeaders(accessToken),
      }
    );

    if (!response.ok) {
      throw await parseError(response, 'Failed to mark instalment as paid.');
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
 * Undo an EMI instalment payment (enforcing reverse-chronological order).
 */
export async function undoEmiInstallmentPayment(loanId, installmentId, accessToken) {
  try {
    const response = await fetch(
      `${API_BASE_URL}/api/emi-loans/${loanId}/installments/${installmentId}/undo-payment`,
      {
        method: 'PATCH',
        headers: getAuthHeaders(accessToken),
      }
    );

    if (!response.ok) {
      throw await parseError(response, 'Failed to undo instalment payment.');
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
