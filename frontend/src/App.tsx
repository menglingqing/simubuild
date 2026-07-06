import { BrowserRouter, Routes, Route, Outlet } from 'react-router-dom'
import { HomePage } from './pages/HomePage'
import { WorkspacePage } from './pages/WorkspacePage'
import { ProjectsPage } from './pages/ProjectsPage'
import { MarketplacePage } from './pages/MarketplacePage'
import { MarketplaceList } from './pages/MarketplaceList'
import { MarketplaceDetail } from './pages/MarketplaceDetail'
import { AppShell } from './components/AppShell'
import { CapabilityPage } from './pages/CapabilityPage'
import { TemplatesPage } from './pages/TemplatesPage'
import { BusinessDataPage } from './pages/BusinessDataPage'

function AppLayout() {
  return <AppShell><Outlet /></AppShell>
}

function App() {
  return (
    <BrowserRouter>
      <Routes>
        {/* Full-screen workspace (no shell) */}
        <Route path="/projects/:id/workspace" element={<WorkspacePage />} />

        {/* AppShell wraps dashboard + marketplace pages */}
        <Route element={<AppLayout />}>
          <Route path="/" element={<HomePage />} />
          <Route path="/projects" element={<ProjectsPage />} />
          <Route path="/services" element={<CapabilityPage kind="services" />} />
          <Route path="/skills" element={<CapabilityPage kind="skills" />} />
          <Route path="/templates" element={<TemplatesPage />} />
          <Route path="/business-data" element={<BusinessDataPage />} />
          <Route path="/marketplace" element={<MarketplacePage />} />
          <Route path="/marketplace/list" element={<MarketplaceList />} />
          <Route path="/marketplace/detail/:id" element={<MarketplaceDetail />} />
        </Route>
      </Routes>
    </BrowserRouter>
  )
}

export default App
