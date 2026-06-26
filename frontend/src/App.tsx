import { BrowserRouter, Routes, Route } from 'react-router-dom'
import { HomePage } from './pages/HomePage'
import { WorkspacePage } from './pages/WorkspacePage'
import { MarketplacePage } from './pages/MarketplacePage'
import { MarketplaceList } from './pages/MarketplaceList'
import { MarketplaceDetail } from './pages/MarketplaceDetail'

function App() {
  return (
    <BrowserRouter>
      <div className="min-h-screen bg-white text-zinc-900">
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/projects/:id/workspace" element={<WorkspacePage />} />
          <Route path="/marketplace" element={<MarketplacePage />} />
          <Route path="/marketplace/list" element={<MarketplaceList />} />
          <Route path="/marketplace/detail/:id" element={<MarketplaceDetail />} />
        </Routes>
      </div>
    </BrowserRouter>
  )
}

export default App
