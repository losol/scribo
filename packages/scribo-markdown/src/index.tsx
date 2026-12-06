import React from 'react';
import ReactDOM from 'react-dom/client';
import { App } from './App.js';
import './App.css';
import './MarkdownEditor.css';

import readmeRaw from '../../../README.md?raw';

const rootElement = document.getElementById('root');

if (!rootElement) {
  throw new Error('Root element #root was not found.');
}

ReactDOM.createRoot(rootElement).render(
  <React.StrictMode>
    <App initialMarkdown={readmeRaw} />
  </React.StrictMode>
);
