// La hoja base va primero para que los estilos de cada componente puedan sobrescribirla
import './index.css'
import ReactDOM from 'react-dom/client'
import App from './App.jsx'

ReactDOM.createRoot(document.getElementById('root')).render(
  <App />
)

// App instalable (PWA): solo en producción, para que en desarrollo no se queden archivos viejos en caché
if (import.meta.env.PROD && "serviceWorker" in navigator) {
  window.addEventListener("load", () => navigator.serviceWorker.register("/sw.js").catch(() => {}));
}
