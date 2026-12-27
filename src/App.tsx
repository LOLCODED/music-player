import React from "react";
import { BrowserRouter, Route, Routes } from "react-router-dom";
import { AuthProvider } from "./contexts/AuthContext";
import { DownloadsProvider } from "./contexts/DownloadsContext";
import { MusicPlayerProvider } from "./contexts/MusicPlayerContext";
import { SettingsProvider } from "./contexts/SettingsContext";
import { UpdatesProvider } from "./contexts/UpdatesContext";
import LoginPage from "./pages/LoginPage";
import AppShell from "./components/AppShell";
import ProtectedRoute from "./components/ProtectedRoute";
import DeviceEffects from "./components/DeviceEffects";
import CarPlayConnector from "./components/CarPlayConnector";

const App: React.FC = () => {
  return (
    <SettingsProvider>
      <AuthProvider>
        <DeviceEffects />
        <DownloadsProvider>
          <MusicPlayerProvider>
            <CarPlayConnector />
            <UpdatesProvider>
              <BrowserRouter>
                <Routes>
                  <Route path="/login" element={<LoginPage />} />
                  {/* Trailing splat lets AppShell declare its own nested routes. */}
                  <Route
                    path="/*"
                    element={
                      <ProtectedRoute>
                        <AppShell />
                      </ProtectedRoute>
                    }
                  />
                </Routes>
              </BrowserRouter>
            </UpdatesProvider>
          </MusicPlayerProvider>
        </DownloadsProvider>
      </AuthProvider>
    </SettingsProvider>
  );
};

export default App;
