import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { AmbientBackground } from './components/AmbientBackground';
import { HomePage } from './pages/HomePage';
import { RoomPage } from './pages/RoomPage';
import { SpacePage } from './pages/SpacePage';

export function App() {
  return (
    <BrowserRouter>
      <AmbientBackground />
      <Routes>
        <Route path="/" element={<HomePage />} />
        <Route path="/room/:code" element={<RoomPage />} />
        <Route path="/space/:slug" element={<SpacePage />} />
      </Routes>
    </BrowserRouter>
  );
}
