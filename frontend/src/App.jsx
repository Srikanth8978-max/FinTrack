import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import ProtectedRoute from './components/common/ProtectedRoute';
import PublicOnlyRoute from './components/common/PublicOnlyRoute';
import Home from './pages/Home';
import Login from './pages/Login';
import Register from './pages/Register';
import Dashboard from './pages/Dashboard';
import SimpleInterestPage from './pages/calculators/SimpleInterestPage';
import SimpleInterestBorrowPage from './pages/calculators/SimpleInterestBorrowPage';
import SimpleInterestLendPage from './pages/calculators/SimpleInterestLendPage';
import CompoundInterestPage from './pages/calculators/CompoundInterestPage';
import EmiCalculatorPage from './pages/calculators/EmiCalculatorPage';
import LogoutConfirmModal from './components/common/LogoutConfirmModal';
import './styles/global.css';
import './styles/loading.css';

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<Home />} />
          <Route
            path="/login"
            element={
              <PublicOnlyRoute>
                <Login />
              </PublicOnlyRoute>
            }
          />
          <Route
            path="/register"
            element={
              <PublicOnlyRoute>
                <Register />
              </PublicOnlyRoute>
            }
          />
          <Route
            path="/dashboard"
            element={
              <ProtectedRoute>
                <Dashboard />
              </ProtectedRoute>
            }
          />
          <Route
            path="/calculators/simple-interest"
            element={
              <ProtectedRoute>
                <SimpleInterestPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/calculators/simple-interest/borrow"
            element={
              <ProtectedRoute>
                <SimpleInterestBorrowPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/calculators/simple-interest/lend"
            element={
              <ProtectedRoute>
                <SimpleInterestLendPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/calculators/compound-interest"
            element={
              <ProtectedRoute>
                <CompoundInterestPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/calculators/emi"
            element={
              <ProtectedRoute>
                <EmiCalculatorPage />
              </ProtectedRoute>
            }
          />
          {/* Fallback route for undefined paths */}
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
        <LogoutConfirmModal />
      </BrowserRouter>
    </AuthProvider>
  );
}
