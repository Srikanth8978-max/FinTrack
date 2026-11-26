/**
 * FinTrack Frontend Calculation API Service
 * Handles communication with the Python FastAPI calculation endpoints.
 */

const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL ||
  import.meta.env.VITE_API_URL ||
  'http://127.0.0.1:8000';

/**
 * Call the FastAPI Simple Interest calculation endpoint.
 *
 * @param {Object} params
 * @param {number|string} params.principal - Principal amount borrowed (> 0)
 * @param {number|string} params.rate - Interest rate percentage (>= 0)
 * @param {string} params.ratePeriod - 'monthly' or 'annual'
 * @param {number|string} params.durationMonths - Duration in months (> 0)
 * @returns {Promise<Object>} API response with calculated interest and total repayment
 */
export async function calculateSimpleInterest({
  principal,
  rate,
  ratePeriod,
  durationMonths,
}) {
  const payload = {
    principal: Number(principal),
    rate: Number(rate),
    rate_period: ratePeriod.toLowerCase().trim(),
    duration_months: parseInt(durationMonths, 10),
  };

  try {
    const response = await fetch(`${API_BASE_URL}/api/calculations/simple-interest`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    });

    if (!response.ok) {
      let errorMessage = `Calculation request failed (Status ${response.status}).`;
      try {
        const errorData = await response.json();
        if (errorData.detail) {
          if (Array.isArray(errorData.detail)) {
            // Pydantic validation errors list
            errorMessage = errorData.detail
              .map((err) => `${err.loc?.slice(-1)[0] || 'field'}: ${err.msg}`)
              .join(', ');
          } else if (typeof errorData.detail === 'string') {
            errorMessage = errorData.detail;
          }
        }
      } catch {
        // Fallback to generic message
      }

      const error = new Error(errorMessage);
      error.status = response.status;
      throw error;
    }

    return await response.json();
  } catch (err) {
    if (err.name === 'TypeError' && err.message.includes('fetch')) {
      throw new Error(
        'Unable to connect to the FastAPI backend. Please verify that the backend server is running on http://127.0.0.1:8000.'
      );
    }
    throw err;
  }
}

/**
 * Call the FastAPI Compound Interest calculation endpoint.
 *
 * @param {Object} params
 * @param {number|string} params.principal - Principal amount borrowed (> 0)
 * @param {number|string} params.rate - Annual interest rate percentage (>= 0)
 * @param {string} params.compoundingFrequency - 'monthly', 'quarterly', 'half-yearly', or 'yearly'
 * @param {number|string} params.durationMonths - Duration in months (> 0)
 * @returns {Promise<Object>} API response with calculated interest and total repayment
 */
export async function calculateCompoundInterest({
  principal,
  rate,
  compoundingFrequency,
  durationMonths,
}) {
  const payload = {
    principal: Number(principal),
    rate: Number(rate),
    compounding_frequency: compoundingFrequency.toLowerCase().trim(),
    duration_months: parseInt(durationMonths, 10),
  };

  try {
    const response = await fetch(`${API_BASE_URL}/api/calculations/compound-interest`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    });

    if (!response.ok) {
      let errorMessage = `Calculation request failed (Status ${response.status}).`;
      try {
        const errorData = await response.json();
        if (errorData.detail) {
          if (Array.isArray(errorData.detail)) {
            errorMessage = errorData.detail
              .map((err) => `${err.loc?.slice(-1)[0] || 'field'}: ${err.msg}`)
              .join(', ');
          } else if (typeof errorData.detail === 'string') {
            errorMessage = errorData.detail;
          }
        }
      } catch {
        // Fallback to generic message
      }

      const error = new Error(errorMessage);
      error.status = response.status;
      throw error;
    }

    return await response.json();
  } catch (err) {
    if (err.name === 'TypeError' && err.message.includes('fetch')) {
      throw new Error(
        'Unable to connect to the FastAPI backend. Please verify that the backend server is running on http://127.0.0.1:8000.'
      );
    }
    throw err;
  }
}

/**
 * Call the FastAPI Reducing Balance EMI calculation endpoint.
 *
 * @param {Object} params
 * @param {string} params.loanPurpose - Loan purpose description
 * @param {string} params.startDate - YYYY-MM-DD
 * @param {string} params.endDate - YYYY-MM-DD
 * @param {number|string} params.principal - Principal loan amount (> 0)
 * @param {number|string} params.interestRate - Interest rate (>= 0)
 * @param {string} params.ratePeriod - 'annual' or 'monthly'
 * @returns {Promise<Object>} API response with calculated monthly EMI, totals, and full schedule
 */
export async function calculateEmi({
  loanPurpose,
  startDate,
  endDate,
  principal,
  interestRate,
  ratePeriod,
}) {
  const payload = {
    loan_purpose: loanPurpose.trim(),
    start_date: startDate,
    end_date: endDate,
    principal: Number(principal),
    interest_rate: Number(interestRate),
    rate_period: ratePeriod.toLowerCase().trim(),
  };

  try {
    const response = await fetch(`${API_BASE_URL}/api/calculations/emi`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    });

    if (!response.ok) {
      let errorMessage = `EMI calculation request failed (Status ${response.status}).`;
      try {
        const errorData = await response.json();
        if (errorData.detail) {
          if (Array.isArray(errorData.detail)) {
            errorMessage = errorData.detail
              .map((err) => `${err.loc?.slice(-1)[0] || 'field'}: ${err.msg}`)
              .join(', ');
          } else if (typeof errorData.detail === 'string') {
            errorMessage = errorData.detail;
          }
        }
      } catch {
        // Fallback to generic message
      }

      const error = new Error(errorMessage);
      error.status = response.status;
      throw error;
    }

    return await response.json();
  } catch (err) {
    if (err.name === 'TypeError' && err.message.includes('fetch')) {
      throw new Error(
        'Unable to connect to the FastAPI backend. Please verify that the backend server is running on http://127.0.0.1:8000.'
      );
    }
    throw err;
  }
}
