import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';
import {installStaticApiFallback} from './utils/staticApiFallback';

if (import.meta.env.VITE_STATIC_EDITION === 'true') {
  installStaticApiFallback();
}

createRoot(document.getElementById('root')!).render(<App />);
