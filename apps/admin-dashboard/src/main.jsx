import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App.jsx'
import { installPhotoProgress } from './photoProgress'      // patch-photo-progress
import { getStoredToken } from './auth'      // patch-portal-clean-photos

installPhotoProgress({ getToken: getStoredToken })      // patch-portal-clean-photos: product photos without the Leap mark inside the portal

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
