import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = process.env.PORT || 3000;

// Increase payload size limits for invoice requests if needed
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// Proxy helper for Viettel SInvoice APIs
async function proxySInvoice(req, res, targetDomain) {
  // Extract path following the proxy prefix
  const cleanPath = req.url.replace(/^\/api-sinvoice/, '');
  const targetUrl = `https://${targetDomain}${cleanPath}`;
  
  try {
    const headers = { ...req.headers };
    // Remove headers that should not be forwarded
    delete headers.host;
    delete headers.origin;
    delete headers.referer;
    // Ensure content type is JSON for API calls
    if (req.method !== 'GET' && req.method !== 'HEAD' && !headers['content-type']) {
      headers['content-type'] = 'application/json';
    }

    const options = {
      method: req.method,
      headers: headers,
    };

    if (req.method !== 'GET' && req.method !== 'HEAD') {
      options.body = JSON.stringify(req.body);
    }

    const response = await fetch(targetUrl, options);
    const contentType = response.headers.get('content-type') || '';
    
    // Copy headers from target response to our response
    response.headers.forEach((value, key) => {
      if (!['transfer-encoding', 'content-encoding'].includes(key.toLowerCase())) {
        res.setHeader(key, value);
      }
    });

    res.status(response.status);

    if (contentType.includes('application/json')) {
      const data = await response.json();
      res.json(data);
    } else {
      const text = await response.text();
      res.send(text);
    }
  } catch (error) {
    console.error(`[Proxy Error] URL: ${targetUrl} | Details:`, error);
    res.status(500).json({ error: 'Proxy error', message: error.message });
  }
}

// Proxy routes for SInvoice Production
app.all('/api-sinvoice*', (req, res) => {
  proxySInvoice(req, res, 'sinvoice.viettel.vn');
});

// Serve frontend build static files from dist directory
app.use(express.static(path.join(__dirname, 'dist')));

// SPA routing fallback: send index.html for all non-API GET requests
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, 'dist', 'index.html'));
});

app.listen(PORT, () => {
  console.log(`===================================================`);
  console.log(` Thuc Tinh Spa SPA & Proxy Server Online`);
  console.log(` Environment: Production`);
  console.log(` Server Port: ${PORT}`);
  console.log(` SInvoice Endpoint: http://localhost:${PORT}/api-sinvoice`);
  console.log(`===================================================`);
});
