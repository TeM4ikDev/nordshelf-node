import { spawn } from 'node:child_process';
import { request } from 'node:http';

const BACKEND_PORT = process.env.PORT ?? '8080';
const MAIL_PORT = process.env.MAILHOG_PORT ?? '8025';
const POLL_MS = 1000;
const MAX_ATTEMPTS = 120;
const PROBE_TIMEOUT_MS = 1500;

const TOOLS = [
  { name: 'Swagger', port: BACKEND_PORT, probe: '/api/health', open: `http://localhost:${BACKEND_PORT}/api/docs` },
  { name: 'Mailhog', port: MAIL_PORT, probe: '/', open: `http://localhost:${MAIL_PORT}` },
];

const isUp = ({ port, probe }) =>
  new Promise((resolve) => {
    const call = request({ host: 'localhost', port, path: probe, timeout: PROBE_TIMEOUT_MS }, (response) => {
      response.resume();
      resolve(response.statusCode !== undefined && response.statusCode < 500);
    });
    call.on('timeout', () => call.destroy());
    call.on('error', () => resolve(false));
    call.end();
  });

const open = (url) => {
  if (process.platform === 'win32') {
    spawn('rundll32', ['url.dll,FileProtocolHandler', url], { stdio: 'ignore', detached: true }).unref();
    return;
  }
  spawn(process.platform === 'darwin' ? 'open' : 'xdg-open', [url], { stdio: 'ignore', detached: true }).unref();
};

const wait = (milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds));

const opened = new Set();
for (let attempt = 0; attempt < MAX_ATTEMPTS && opened.size < TOOLS.length; attempt += 1) {
  for (const tool of TOOLS) {
    if (!opened.has(tool.name) && (await isUp(tool))) {
      open(tool.open);
      opened.add(tool.name);
    }
  }
  await wait(POLL_MS);
}

for (const tool of TOOLS) {
  if (!opened.has(tool.name)) {
    console.error(`${tool.name} did not answer on port ${tool.port}`);
  }
}
