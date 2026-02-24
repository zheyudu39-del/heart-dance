import { Routes, Route, NavLink } from 'react-router-dom';
import AnalyzePage from './pages/AnalyzePage';
import HistoryPage from './pages/HistoryPage';
import HistoryDetailPage from './pages/HistoryDetailPage';
import ContactListPage from './pages/ContactListPage';
import ContactDetailPage from './pages/ContactDetailPage';
import SimulatorPage from './pages/SimulatorPage';

function App() {
  return (
    <div className="min-h-screen">
      {/* 导航栏 */}
      <nav className="sticky top-0 z-50 glass-card border-b border-white/30">
        <div className="w-full flex items-center justify-between px-8 h-16">
          <div className="flex items-center gap-2.5">
            <span className="text-2xl">💕</span>
            <span className="text-lg font-bold bg-gradient-to-r from-violet-600 to-fuchsia-600 bg-clip-text text-transparent">
              心dance
            </span>
          </div>

          <div className="flex items-center gap-1 bg-gray-100/60 rounded-full p-1">
            <NavLink
              to="/"
              end
              className={({ isActive }) =>
                `px-5 py-1.5 rounded-full text-sm font-medium transition-all duration-200 ${
                  isActive
                    ? 'bg-white shadow-sm text-violet-600'
                    : 'text-gray-500 hover:text-gray-700'
                }`
              }
            >
              ✨ 分析
            </NavLink>
            <NavLink
              to="/history"
              className={({ isActive }) =>
                `px-5 py-1.5 rounded-full text-sm font-medium transition-all duration-200 ${
                  isActive
                    ? 'bg-white shadow-sm text-violet-600'
                    : 'text-gray-500 hover:text-gray-700'
                }`
              }
            >
              📋 历史
            </NavLink>
            <NavLink
              to="/contacts"
              className={({ isActive }) =>
                `px-5 py-1.5 rounded-full text-sm font-medium transition-all duration-200 ${
                  isActive
                    ? 'bg-white shadow-sm text-violet-600'
                    : 'text-gray-500 hover:text-gray-700'
                }`
              }
            >
              👥 联系人
            </NavLink>
            <NavLink
              to="/simulator"
              className={({ isActive }) =>
                `px-5 py-1.5 rounded-full text-sm font-medium transition-all duration-200 ${
                  isActive
                    ? 'bg-white shadow-sm text-violet-600'
                    : 'text-gray-500 hover:text-gray-700'
                }`
              }
            >
              🎭 模拟
            </NavLink>
          </div>
        </div>
      </nav>

      {/* 路由内容 */}
      <Routes>
        <Route path="/" element={<AnalyzePage />} />
        <Route path="/history" element={<HistoryPage />} />
        <Route path="/history/:id" element={<HistoryDetailPage />} />
        <Route path="/contacts" element={<ContactListPage />} />
        <Route path="/contacts/:id" element={<ContactDetailPage />} />
        <Route path="/simulator" element={<SimulatorPage />} />
      </Routes>
    </div>
  );
}

export default App;
