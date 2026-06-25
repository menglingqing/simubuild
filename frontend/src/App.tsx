import { BrowserRouter, Routes, Route } from 'react-router-dom'
import { HomePage } from './pages/HomePage'
import { ConfirmPage } from './pages/ConfirmPage'
import { GeneratingPage } from './pages/GeneratingPage'
import { PreviewPage } from './pages/PreviewPage'

function App() {
  return (
    <BrowserRouter>
      <div className="min-h-screen bg-zinc-950 text-zinc-100">
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/projects/:id/confirm" element={<ConfirmPage />} />
          <Route path="/projects/:id/generating" element={<GeneratingPage />} />
          <Route path="/projects/:id/preview" element={<PreviewPage />} />
        </Routes>
      </div>
    </BrowserRouter>
  )
}

export default App
