import { createRoot } from 'react-dom/client';
import { player } from './player.js';
import './styles.css';
import App from './ui/App.jsx';

createRoot(document.getElementById('root')).render(<App />);
player.load();
