import { useState, useEffect } from 'react';
import { useAuth } from './contexts/AuthContext';
import Auth from './pages/Auth';
import Navigation from './components/Navigation';
import UploadPage from './pages/UploadPage';
import TransactionsPage from './pages/TransactionsPage';
import DashboardPage from './pages/DashboardPage';
import GoalsPage from './pages/GoalsPage';

function App() {
  const { user, loading } = useAuth();
  const [currentPage, setCurrentPage] = useState('upload');

  // Reset to upload page whenever user changes (login/logout)
  useEffect(() => {
    setCurrentPage('upload');
  }, [user]);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-cyan-400 text-lg">Loading...</div>
      </div>
    );
  }

  if (!user) {
    return <Auth />;
  }

  const renderPage = () => {
    switch (currentPage) {
      case 'upload':
        return <UploadPage />;
      case 'transactions':
        return <TransactionsPage />;
      case 'dashboard':
        return <DashboardPage />;
      case 'goals':
        return <GoalsPage />;
      default:
        return <UploadPage />;
    }
  };

  return (
    <div className="min-h-screen">
      <Navigation currentPage={currentPage} onNavigate={setCurrentPage} />
      <main className="py-8 px-4 sm:px-6 lg:px-8">{renderPage()}</main>
    </div>
  );
}

export default App;
