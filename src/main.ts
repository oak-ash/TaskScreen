import './styles/fonts.css';
import './styles/app.css';
import './styles/reading.css';
import './ui/material';
import { TsApp } from './app';

const app = new TsApp();
app.addEventListener(
  'ts-ready',
  () => {
    document.getElementById('boot')?.remove();
  },
  { once: true },
);
document.body.append(app);
