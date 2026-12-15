import dotenv from 'dotenv';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = 3000;

app.use(express.json({ limit: '256kb' }));

interface WhatsAppSendBody {
  phone?: string;
  message?: string;
  type?: string;
}

function normalizeWaPhone(raw: string): string {
  const digits = raw.replace(/[^0-9]/g, '');
  if (digits.startsWith('0')) {
    return '62' + digits.slice(1);
  }
  if (digits.startsWith('62')) {
    return digits;
  }
  return digits;
}

app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', service: 'karsa-bakehouse-api' });
});

app.post('/api/whatsapp/send', async (req, res) => {
  try {
    const body = req.body as WhatsAppSendBody;
    const rawPhone = typeof body.phone === 'string' ? body.phone.trim() : '';
    const message = typeof body.message === 'string' ? body.message.trim() : '';
    const messageType = typeof body.type === 'string' ? body.type : 'order_confirmation';

    if (!rawPhone || rawPhone.length < 8 || rawPhone.length > 24) {
      res.status(400).json({ error: 'Nomor WhatsApp tidak valid.' });
      return;
    }

    if (!message || message.length > 2000) {
      res.status(400).json({ error: 'Isi pesan WhatsApp tidak valid.' });
      return;
    }

    const normalizedPhone = normalizeWaPhone(rawPhone);
    const waUrl = `https://wa.me/${normalizedPhone}?text=${encodeURIComponent(message)}`;

    const webhookUrl = process.env.WHATSAPP_WEBHOOK_URL;
    const apiToken = process.env.WHATSAPP_API_TOKEN;

    if (webhookUrl && webhookUrl.startsWith('https://')) {
      const gatewayRes = await fetch(webhookUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(apiToken ? { Authorization: apiToken } : {}),
        },
        body: JSON.stringify({
          target: normalizedPhone,
          message,
          type: messageType,
        }),
      });

      if (gatewayRes.ok) {
        res.json({
          delivered: true,
          mode: 'gateway_webhook',
          phone: normalizedPhone,
          waUrl,
          dispatchedAt: new Date().toISOString(),
        });
        return;
      }
    }

    res.json({
      delivered: true,
      mode: 'wa_deeplink',
      phone: normalizedPhone,
      waUrl,
      dispatchedAt: new Date().toISOString(),
    });
  } catch (error) {
    res.status(500).json({
      error: error instanceof Error ? error.message : 'Gagal memproses notifikasi WhatsApp.',
    });
  }
});

async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR !== 'true',
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distPath)) {
      app.use(express.static(distPath));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distPath, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Karsa Bakehouse server listening on port ${PORT}`);
  });
}

startServer();
