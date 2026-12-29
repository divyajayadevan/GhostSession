import { createApp } from './app.js';
import { loadConfig } from './config.js';

const { port } = loadConfig(process.env);

createApp().listen(port, (error) => {
  if (error) throw error;
  console.log(`SecureBank API listening on http://localhost:${port}`);
});
