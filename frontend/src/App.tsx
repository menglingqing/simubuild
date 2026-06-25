import { BrowserRouter, Routes, Route } from 'react-router-dom'
import { HomePage } from './pages/HomePage'
import { WorkspacePage } from './pages/WorkspacePage'

function App() {
  return (
    <BrowserRouter>
      <div className="min-h-screen bg-white text-zinc-900">
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/projects/:id/workspace" element={<WorkspacePage />} />
        </Routes>
      </div>
    </BrowserRouter>
  )
}

export default App
