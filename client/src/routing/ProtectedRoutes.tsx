import { Routes, Route, Navigate } from 'react-router-dom';
import { useEffect, useState } from 'react';

// Placeholder components for protected routes
const Dashboard = () => (
  <div className="min-h-screen bg-gradient-to-br from-slate-950 to-amber-950 p-8">
    <div className="max-w-7xl mx-auto">
      <h1 className="text-4xl font-bold text-white mb-4">Dashboard</h1>
      <p className="text-amber-200">Welcome to Second Wife Restaurant Management System</p>
    </div>
  </div>
);

const Unauthorized = () => (
  <div className="min-h-screen bg-gradient-to-br from-slate-950 to-amber-950 flex items-center justify-center">
    <div className="text-center">
      <h1 className="text-4xl font-bold text-white mb-4">401 - Unauthorized</h1>
      <p className="text-amber-200 mb-8">You need to login to access this page</p>
      <a href="/login" className="bg-amber-500 hover:bg-amber-600 text-white px-6 py-3 rounded-lg transition">
        Go to Login
      </a>
    </div>
  </div>
);

const NotFound = () => (
  <div className="min-h-screen bg-gradient-to-br from-slate-950 to-amber-950 flex items-center justify-center">
    <div className="text-center">
      <h1 className="text-4xl font-bold text-white mb-4">404 - Page Not Found</h1>
      <p className="text-amber-200 mb-8">The page you're looking for doesn't exist</p>
      <a href="/dashboard" className="bg-amber-500 hover:bg-amber-600 text-white px-6 py-3 rounded-lg transition">
        Back to Dashboard
      </a>
    </div>
  </div>
);

export default function ProtectedRoutes() {
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    // Check if user has valid auth token
    const token = localStorage.getItem('authToken');
    setIsAuthenticated(!!token);
    setIsLoading(false);
  }, []);

  if (isLoading) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-slate-950 to-amber-950 flex items-center justify-center">
        <div className="text-center">
          <div className="w-16 h-16 border-4 border-amber-500 border-t-transparent rounded-full animate-spin mx-auto mb-4"></div>
          <p className="text-amber-200">Loading...</p>
        </div>
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }

  return (
    <Routes>
      <Route path="/dashboard" element={<Dashboard />} />
      {/* Add more protected routes here */}
      {/* <Route path="/orders" element={<Orders />} />
          <Route path="/menu" element={<Menu />} />
          <Route path="/staff" element={<Staff />} /> */}
      <Route path="/unauthorized" element={<Unauthorized />} />
      <Route path="*" element={<NotFound />} />
    </Routes>
  );
}
