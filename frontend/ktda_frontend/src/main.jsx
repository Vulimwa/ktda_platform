import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import '@esri/calcite-components/components/calcite-alert/customElement'
import '@esri/calcite-components/components/calcite-button/customElement'
import '@esri/calcite-components/components/calcite-icon/customElement'
import '@esri/calcite-components/components/calcite-input/customElement'
import '@esri/calcite-components/components/calcite-loader/customElement'
import '@esri/calcite-components/components/calcite-option/customElement'
import '@esri/calcite-components/components/calcite-select/customElement'
import '@esri/calcite-components/main.css'
import './index.css'
import { AuthProvider } from './auth/AuthContext.jsx'
import App from './App.jsx'

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <BrowserRouter>
      <AuthProvider>
        <App />
      </AuthProvider>
    </BrowserRouter>
  </StrictMode>,
)
