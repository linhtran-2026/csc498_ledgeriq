import { LogOut, Upload, List, BarChart3, Target } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';

interface NavigationProps {
  currentPage: string;
  onNavigate: (page: string) => void;
}

export default function Navigation({ currentPage, onNavigate }: NavigationProps) {
  const { signOut, user } = useAuth();

  const navItems = [
    { id: 'upload', label: 'Upload', icon: Upload },
    { id: 'transactions', label: 'Transactions', icon: List },
    { id: 'dashboard', label: 'Dashboard', icon: BarChart3 },
    { id: 'goals', label: 'Goals', icon: Target },
  ];

  return (
    <nav className="bg-slate-900/50 backdrop-blur-xl border-b border-slate-800/50 shadow-xl">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-20">
          <div className="flex items-center space-x-8">
            <div className="flex items-center space-x-3">
              <img
                src="/ChatGPT_Image_Mar_17,_2026,_11_48_09_PM.png"
                alt="LedgerIQ"
                className="h-24 w-auto"
              />
            </div>
            <div className="flex space-x-2">
              {navItems.map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.id}
                    onClick={() => onNavigate(item.id)}
                    className={`flex items-center space-x-2 px-5 py-2.5 rounded-xl font-medium transition-all duration-300 ${
                      currentPage === item.id
                        ? 'bg-gradient-to-r from-blue-600 to-cyan-500 text-white shadow-lg shadow-blue-500/50'
                        : 'text-slate-300 hover:bg-slate-800/50 hover:text-white'
                    }`}
                  >
                    <Icon size={18} />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
          <div className="flex items-center space-x-4">
            <span className="text-sm text-slate-400">{user?.email}</span>
            <button
              onClick={signOut}
              className="flex items-center space-x-2 px-5 py-2.5 text-slate-300 hover:text-white hover:bg-slate-800/50 rounded-xl transition-all duration-300"
            >
              <LogOut size={18} />
              <span className="font-medium">Sign Out</span>
            </button>
          </div>
        </div>
      </div>
    </nav>
  );
}
