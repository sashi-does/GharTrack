import { createBrowserRouter, Navigate, RouterProvider } from 'react-router-dom';
import { AppLayout } from './layouts/AppLayout';
import { AuthLayout } from './layouts/AuthLayout';
import { AssistantPage } from './pages/app/AssistantPage';
import { MaterialsPage, PaymentsPage, PhotosPage, TasksPage, TimelinePage } from './pages/app/BuildPages';
import { DashboardPage } from './pages/app/DashboardPage';
import { DesignStudioPage } from './pages/app/DesignStudioPage';
import { HomesPage } from './pages/app/HomesPage';
import { NewHomePage } from './pages/app/NewHomePage';
import { SettingsPage } from './pages/app/SettingsPage';
import { LoginPage } from './pages/auth/LoginPage';
import { SignupPage } from './pages/auth/SignupPage';

const router = createBrowserRouter([
  { path: '/', element: <Navigate to="/app" replace /> },
  {
    element: <AuthLayout />,
    children: [
      { path: '/login', element: <LoginPage /> },
      { path: '/signup', element: <SignupPage /> },
    ],
  },
  {
    path: '/app',
    element: <AppLayout />,
    children: [
      { index: true, element: <DashboardPage /> },
      { path: 'new', element: <NewHomePage /> },
      { path: 'design', element: <DesignStudioPage /> },
      { path: 'timeline', element: <TimelinePage /> },
      { path: 'payments', element: <PaymentsPage /> },
      { path: 'materials', element: <MaterialsPage /> },
      { path: 'tasks', element: <TasksPage /> },
      { path: 'photos', element: <PhotosPage /> },
      { path: 'assistant', element: <AssistantPage /> },
      { path: 'homes', element: <HomesPage /> },
      { path: 'settings', element: <SettingsPage /> },
    ],
  },
  { path: '*', element: <Navigate to="/app" replace /> },
]);

export function App() {
  return <RouterProvider router={router} />;
}
