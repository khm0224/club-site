import { Routes, Route } from 'react-router-dom'
import Home from './pages/Home.jsx'
import TestMain from './pages/TestMain.jsx'

function App() {
  return (
    <Routes>
      <Route path="/" element={<TestMain />} />
      <Route path="/home" element={<Home />} />
    </Routes>
  )
}

export default App
