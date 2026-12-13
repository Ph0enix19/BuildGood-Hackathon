import React from 'react'
import ReactDOM from 'react-dom/client'
import Connected from './Connected'
import Design from './App'
import './index.css'

const App = import.meta.env.DEV && import.meta.env.MODE === 'prototype' ? Design : Connected

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
)
