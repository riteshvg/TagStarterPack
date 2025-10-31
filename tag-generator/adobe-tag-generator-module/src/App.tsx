import React from 'react';
import { Provider, defaultTheme } from '@adobe/react-spectrum';
import { BrowserRouter as Router, Routes, Route, Navigate, useLocation, Link } from 'react-router-dom';
import { View, Flex, Text } from '@adobe/react-spectrum';
import AuthPage from './pages/AuthPage';
import PropertyPage from './pages/PropertyPage';
import ExtensionsPage from './pages/ExtensionsPage';
import DataElementsPage from './pages/DataElementsPage';
import SummaryPage from './pages/SummaryPage';
import { getStoredAuthToken } from './services/authService';

// Sidebar component
const Sidebar: React.FC = () => {
  const location = useLocation();
  
  const menuItems = [
    { path: '/property', label: 'Properties' },
    { path: '/extensions', label: 'Extensions' },
    { path: '/data-elements', label: 'Data Elements' },
    { path: '/summary', label: 'Summary' }
  ];
  
  return (
    <View 
      backgroundColor="gray-75" 
      width="size-3000" 
      height="100vh" 
      padding="size-200"
      borderEndWidth="thin"
      borderEndColor="gray-200"
    >
      <Flex direction="column" gap="size-100">
        {menuItems.map(item => (
          <Link 
            key={item.path} 
            to={item.path} 
            style={{ 
              textDecoration: 'none',
              padding: '8px 16px',
              borderRadius: '4px',
              backgroundColor: location.pathname === item.path ? 'var(--spectrum-global-color-gray-200)' : 'transparent',
              color: 'inherit'
            }}
          >
            <Text>{item.label}</Text>
          </Link>
        ))}
      </Flex>
    </View>
  );
};

// Layout component that includes the sidebar
const Layout: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  return (
    <Flex>
      <Sidebar />
      <View flex="1">{children}</View>
    </Flex>
  );
};

const App: React.FC = () => {
  // Check if user is authenticated
  const isAuthenticated = !!getStoredAuthToken();

  return (
    <Provider theme={defaultTheme} colorScheme="light">
      <Router>
        <Routes>
          <Route path="/" element={<AuthPage />} />
          <Route 
            path="/property" 
            element={isAuthenticated ? (
              <Layout>
                <PropertyPage />
              </Layout>
            ) : <Navigate to="/" />} 
          />
          <Route 
            path="/extensions" 
            element={isAuthenticated ? (
              <Layout>
                <ExtensionsPage />
              </Layout>
            ) : <Navigate to="/" />} 
          />
          <Route 
            path="/data-elements" 
            element={isAuthenticated ? (
              <Layout>
                <DataElementsPage />
              </Layout>
            ) : <Navigate to="/" />} 
          />
          <Route 
            path="/summary" 
            element={isAuthenticated ? (
              <Layout>
                <SummaryPage />
              </Layout>
            ) : <Navigate to="/" />} 
          />
          <Route path="*" element={<Navigate to="/" />} />
        </Routes>
      </Router>
    </Provider>
  );
};

export default App;
