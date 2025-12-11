import { useState } from 'react';

export default function Login() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');
  const [rememberMe, setRememberMe] = useState(false);

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError('');
    setIsLoading(true);

    try {
      // Mock authentication
      if (email && password) {
        // Simulate API call
        await new Promise(resolve => setTimeout(resolve, 1000));
        alert('Login successful! (Demo mode)');
      } else {
        setError('Please fill in all fields');
      }
    } catch (err) {
      setError('Login failed. Please try again.');
    } finally {
      setIsLoading(false);
    }
  };

  const fillDemo = () => {
    setEmail('demo@secondwife.com');
    setPassword('demo123');
  };

  return (
    <div className="min-h-screen flex items-center justify-center px-4 py-12 relative overflow-hidden" style={{ backgroundColor: '#3a3a3a' }}>
      {/* Animated Background Elements */}
      <div className="absolute inset-0 overflow-hidden">
        <div className="absolute top-0 right-0 w-96 h-96 bg-lime-400/5 rounded-full blur-3xl animate-pulse"></div>
        <div className="absolute bottom-0 left-0 w-96 h-96 bg-lime-400/5 rounded-full blur-3xl" style={{ animationDelay: '1s', animation: 'pulse 2s cubic-bezier(0.4, 0, 0.6, 1) infinite' }}></div>
      </div>

      <div className="w-full max-w-md relative z-10">
        {/* Logo and Brand */}
        <div className="text-center mb-10">
          <h1 className="text-7xl font-black mb-3 text-lime-400 italic transform -skew-x-6" style={{ fontFamily: 'Impact, "Arial Black", sans-serif', textShadow: '3px 3px 0px rgba(0,0,0,0.3)' }}>
            SECOND WIFE
          </h1>
          <p className="text-sm text-slate-400 font-medium tracking-wide">Restaurant Management System</p>
        </div>

        {/* Login Form Card */}
        <div className="backdrop-blur-xl rounded-3xl p-8 shadow-2xl border transition-all duration-300" style={{ backgroundColor: 'rgba(50, 50, 50, 0.6)', borderColor: 'rgba(80, 80, 80, 0.5)' }}>
          <h2 className="text-3xl font-bold mb-2 text-white">Welcome Back</h2>
          <p className="text-slate-400 mb-8">Sign in to continue to your dashboard</p>

          {error && (
            <div className="mb-6 p-4 bg-red-500/10 border border-red-500/30 rounded-xl backdrop-blur-sm">
              <p className="text-red-400 text-sm font-medium">{error}</p>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-5">
            {/* Email Input */}
            <div className="group">
              <label htmlFor="email" className="block text-sm font-semibold mb-2 text-slate-300 group-focus-within:text-lime-400 transition-colors">
                Email Address
              </label>
              <div className="relative">
                <input
                  id="email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="staff@secondwife.com"
                  className="w-full px-4 py-3.5 rounded-xl text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-lime-400/20 transition-all"
                  style={{ backgroundColor: 'rgba(40, 40, 40, 0.8)', border: '1px solid rgba(100, 100, 100, 0.5)' }}
                />
              </div>
            </div>

            {/* Password Input */}
            <div className="group">
              <label htmlFor="password" className="block text-sm font-semibold mb-2 text-slate-300 group-focus-within:text-lime-400 transition-colors">
                Password
              </label>
              <div className="relative">
                <input
                  id="password"
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full px-4 py-3.5 rounded-xl text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-lime-400/20 transition-all"
                  style={{ backgroundColor: 'rgba(40, 40, 40, 0.8)', border: '1px solid rgba(100, 100, 100, 0.5)' }}
                />
              </div>
            </div>

            {/* Remember Me */}
            <div className="flex items-center text-sm pt-2">
              <label className="flex items-center cursor-pointer group">
                <input
                  type="checkbox"
                  checked={rememberMe}
                  onChange={(e) => setRememberMe(e.target.checked)}
                  className="w-4 h-4 rounded border-slate-700 bg-slate-900/50 text-lime-400 focus:ring-lime-400/20 focus:ring-2 cursor-pointer"
                />
                <span className="ml-2 text-slate-400 group-hover:text-slate-300 transition-colors">Remember me</span>
              </label>
            </div>

            {/* Submit Button */}
            <button
              type="submit"
              disabled={isLoading}
              className="w-full py-4 bg-gradient-to-r from-lime-400 to-lime-500 text-slate-900 font-bold rounded-xl transition-all transform hover:scale-[1.02] active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed shadow-lg shadow-lime-400/25 hover:shadow-lime-400/40 disabled:hover:scale-100 mt-6"
            >
              {isLoading ? (
                <span className="flex items-center justify-center">
                  <svg className="animate-spin -ml-1 mr-3 h-5 w-5 text-slate-900" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                  </svg>
                  Signing in...
                </span>
              ) : (
                'Sign In'
              )}
            </button>

            {/* Demo Credentials - Small Text */}
            <p className="text-xs text-slate-500 text-center mt-6 cursor-pointer hover:text-slate-400 transition-colors" onClick={fillDemo}>
              Demo: demo@secondwife.com / demo123
            </p>
          </form>
        </div>
      </div>
    </div>
  );
}