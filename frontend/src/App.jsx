import { Navigate, Route, Routes } from 'react-router-dom';
import AppLayout from './components/layout/AppLayout';
import { GuestOnly, RequireAuth } from './components/ProtectedRoute';
import { useAuth } from './context/AuthContext';
import Login from './pages/Login';
import Signup from './pages/Signup';
import HRDashboard from './pages/HRDashboard';
import EmployeeDashboard from './pages/EmployeeDashboard';
import Chat from './pages/Chat';
import Policies from './pages/Policies';
import Leaves from './pages/Leaves';
import Employees from './pages/Employees';
import Profile from './pages/Profile';

function Dashboard() {
  const { isHR } = useAuth();
  return isHR ? <HRDashboard /> : <EmployeeDashboard />;
}

export default function App() {
  return (
    <Routes>
      <Route element={<GuestOnly />}>
        <Route path="/login" element={<Login />} />
        <Route path="/signup" element={<Signup />} />
      </Route>
      <Route element={<RequireAuth />}>
        <Route element={<AppLayout />}>
          <Route index element={<Dashboard />} />
          <Route path="chat" element={<Chat />} />
          <Route path="leaves" element={<Leaves />} />
          <Route path="policies" element={<Policies />} />
          <Route path="profile" element={<Profile />} />
          <Route element={<RequireAuth role="hr" />}>
            <Route path="employees" element={<Employees />} />
          </Route>
        </Route>
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
