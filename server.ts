import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express, { type NextFunction, type Request, type Response } from 'express';

const PORT = Number(process.env.PORT) || 3000;
const AUTH_FILE_PATH = path.resolve(process.cwd(), '.papa-owner-auth.json');
const SESSION_COOKIE_NAME = 'papa_owner_session';
const SESSION_TTL_MS = 1000 * 60 * 60 * 24 * 7; // 7 days

interface OwnerAuthRecord {
  ownerIdentifier: string;
  passwordSalt: string;
  passwordHash: string;
  sessionSecret: string;
  tokenVersion: number;
  createdAt: string;
  updatedAt: string;
}

let inMemoryAuthRecord: OwnerAuthRecord | null = null;

function readOwnerAuthRecord(): OwnerAuthRecord | null {
  if (inMemoryAuthRecord) return inMemoryAuthRecord;
  try {
    if (fs.existsSync(AUTH_FILE_PATH)) {
      const raw = fs.readFileSync(AUTH_FILE_PATH, 'utf8');
      const parsed = JSON.parse(raw) as OwnerAuthRecord;
      if (parsed && parsed.ownerIdentifier && parsed.passwordHash && parsed.passwordSalt) {
        inMemoryAuthRecord = parsed;
        return parsed;
      }
    }
  } catch {
    // Ignore file read errors
  }
  return null;
}

function writeOwnerAuthRecord(record: OwnerAuthRecord): void {
  inMemoryAuthRecord = record;
  try {
    fs.writeFileSync(AUTH_FILE_PATH, JSON.stringify(record, null, 2), {
      encoding: 'utf8',
      mode: 0o600,
    });
  } catch (err) {
    console.warn('Unable to persist owner auth record to disk:', err);
  }
}

function hashPassword(password: string, salt?: string): { salt: string; hash: string } {
  const usedSalt = salt || crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, usedSalt, 64).toString('hex');
  return { salt: usedSalt, hash: derived };
}

function verifyPassword(password: string, salt: string, storedHash: string): boolean {
  try {
    const derived = crypto.scryptSync(password, salt, 64);
    const storedBuf = Buffer.from(storedHash, 'hex');
    if (derived.length !== storedBuf.length) return false;
    return crypto.timingSafeEqual(derived, storedBuf);
  } catch {
    return false;
  }
}

function signSessionToken(record: OwnerAuthRecord): string {
  const payload = Buffer.from(
    JSON.stringify({
      sub: record.ownerIdentifier,
      v: record.tokenVersion,
      exp: Date.now() + SESSION_TTL_MS,
    })
  ).toString('base64url');
  const secret = process.env.PAPA_SESSION_SECRET || record.sessionSecret;
  const sig = crypto.createHmac('sha256', secret).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

function verifySessionToken(token: string, record: OwnerAuthRecord): boolean {
  try {
    const parts = token.split('.');
    if (parts.length !== 2) return false;
    const [payloadB64, sigB64] = parts;
    const secret = process.env.PAPA_SESSION_SECRET || record.sessionSecret;
    const expectedSig = crypto.createHmac('sha256', secret).update(payloadB64).digest('base64url');
    const sigBuf = Buffer.from(sigB64);
    const expBuf = Buffer.from(expectedSig);
    if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
      return false;
    }
    const decoded = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8')) as {
      sub?: string;
      v?: number;
      exp?: number;
    };
    if (!decoded.exp || Date.now() > decoded.exp) return false;
    if (decoded.v !== record.tokenVersion) return false;
    if (decoded.sub !== record.ownerIdentifier) return false;
    return true;
  } catch {
    return false;
  }
}

function parseCookies(req: Request): Record<string, string> {
  const header = req.headers.cookie;
  const out: Record<string, string> = {};
  if (!header) return out;
  for (const part of header.split(';')) {
    const eqIdx = part.indexOf('=');
    if (eqIdx === -1) continue;
    const key = part.slice(0, eqIdx).trim();
    const val = decodeURIComponent(part.slice(eqIdx + 1).trim());
    if (key) out[key] = val;
  }
  return out;
}

function isHttpsRequest(req: Request): boolean {
  const xfProto = String(req.headers['x-forwarded-proto'] || '').toLowerCase();
  return req.secure || xfProto.includes('https');
}

function setSessionCookie(req: Request, res: Response, token: string): void {
  const secure = isHttpsRequest(req);
  const parts = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`,
    'Path=/',
    'HttpOnly',
    `Max-Age=${Math.floor(SESSION_TTL_MS / 1000)}`,
    secure ? 'SameSite=None' : 'SameSite=Lax',
  ];
  if (secure) parts.push('Secure');
  res.setHeader('Set-Cookie', parts.join('; '));
}

function clearSessionCookie(req: Request, res: Response): void {
  const secure = isHttpsRequest(req);
  const parts = [
    `${SESSION_COOKIE_NAME}=`,
    'Path=/',
    'HttpOnly',
    'Max-Age=0',
    secure ? 'SameSite=None' : 'SameSite=Lax',
  ];
  if (secure) parts.push('Secure');
  res.setHeader('Set-Cookie', parts.join('; '));
}

// Simple in-memory rate limiting for login attempts
const loginAttempts: Record<string, { count: number; resetAt: number }> = {};

function checkLoginRateLimit(ip: string): boolean {
  const now = Date.now();
  const entry = loginAttempts[ip];
  if (!entry || now > entry.resetAt) {
    loginAttempts[ip] = { count: 1, resetAt: now + 10 * 60 * 1000 };
    return true;
  }
  if (entry.count >= 15) return false;
  entry.count += 1;
  return true;
}

function getMapsApiKey(): string {
  return (
    process.env.GOOGLE_MAPS_API_KEY ||
    process.env.VITE_GOOGLE_MAPS_API_KEY ||
    ''
  ).trim();
}

async function createApp() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '1mb' }));

  // --- Single Owner Account Endpoints ---
  app.get('/api/owner/status', (req: Request, res: Response) => {
    const record = readOwnerAuthRecord();
    if (!record) {
      res.json({
        isSetupComplete: false,
        isAuthenticated: false,
        ownerIdentifier: '',
      });
      return;
    }
    const cookies = parseCookies(req);
    const token = cookies[SESSION_COOKIE_NAME] || '';
    const isAuthenticated = Boolean(token && verifySessionToken(token, record));
    res.json({
      isSetupComplete: true,
      isAuthenticated,
      ownerIdentifier: isAuthenticated ? record.ownerIdentifier : '',
    });
  });

  app.post('/api/owner/setup', (req: Request, res: Response) => {
    const existing = readOwnerAuthRecord();
    if (existing) {
      res.status(403).json({
        error: 'Single owner account is already configured. Additional admin accounts cannot be created.',
      });
      return;
    }

    const identifier = String(req.body?.identifier || '').trim().slice(0, 120);
    const password = String(req.body?.password || '');

    if (identifier.length < 3) {
      res.status(400).json({ error: 'Owner email or username must be at least 3 characters.' });
      return;
    }
    if (password.length < 8 || password.length > 128) {
      res.status(400).json({ error: 'Password must be between 8 and 128 characters.' });
      return;
    }

    const { salt, hash } = hashPassword(password);
    const now = new Date().toISOString();
    const record: OwnerAuthRecord = {
      ownerIdentifier: identifier,
      passwordSalt: salt,
      passwordHash: hash,
      sessionSecret: crypto.randomBytes(32).toString('hex'),
      tokenVersion: 1,
      createdAt: now,
      updatedAt: now,
    };

    writeOwnerAuthRecord(record);
    const token = signSessionToken(record);
    setSessionCookie(req, res, token);

    res.status(201).json({
      ok: true,
      ownerIdentifier: record.ownerIdentifier,
    });
  });

  app.post('/api/owner/login', (req: Request, res: Response) => {
    const ip = req.ip || 'unknown';
    if (!checkLoginRateLimit(ip)) {
      res.status(429).json({ error: 'Too many login attempts. Please wait a few minutes.' });
      return;
    }

    const record = readOwnerAuthRecord();
    if (!record) {
      res.status(400).json({ error: 'Owner account has not been created yet. Complete setup first.' });
      return;
    }

    const identifier = String(req.body?.identifier || '').trim();
    const password = String(req.body?.password || '');

    const idMatch = identifier.toLowerCase() === record.ownerIdentifier.toLowerCase();
    const passMatch = verifyPassword(password, record.passwordSalt, record.passwordHash);

    if (!idMatch || !passMatch) {
      res.status(401).json({ error: 'Invalid owner email/username or password.' });
      return;
    }

    const token = signSessionToken(record);
    setSessionCookie(req, res, token);
    res.json({
      ok: true,
      ownerIdentifier: record.ownerIdentifier,
    });
  });

  app.post('/api/owner/change-password', (req: Request, res: Response) => {
    const record = readOwnerAuthRecord();
    if (!record) {
      res.status(400).json({ error: 'Owner account is not configured.' });
      return;
    }
    const cookies = parseCookies(req);
    const token = cookies[SESSION_COOKIE_NAME] || '';
    if (!token || !verifySessionToken(token, record)) {
      res.status(401).json({ error: 'Owner authentication required.' });
      return;
    }

    const currentPassword = String(req.body?.currentPassword || '');
    const newPassword = String(req.body?.newPassword || '');

    if (!verifyPassword(currentPassword, record.passwordSalt, record.passwordHash)) {
      res.status(401).json({ error: 'Current password is incorrect.' });
      return;
    }
    if (newPassword.length < 8 || newPassword.length > 128) {
      res.status(400).json({ error: 'New password must be between 8 and 128 characters.' });
      return;
    }

    const { salt, hash } = hashPassword(newPassword);
    const updated: OwnerAuthRecord = {
      ...record,
      passwordSalt: salt,
      passwordHash: hash,
      tokenVersion: record.tokenVersion + 1,
      updatedAt: new Date().toISOString(),
    };

    writeOwnerAuthRecord(updated);
    const nextToken = signSessionToken(updated);
    setSessionCookie(req, res, nextToken);

    res.json({ ok: true });
  });

  app.post('/api/owner/logout', (req: Request, res: Response) => {
    clearSessionCookie(req, res);
    res.json({ ok: true });
  });

  // --- Google Maps Platform Config & Proxy Endpoints (avoids CF1 CORS issues) ---
  app.get('/api/maps-config', (_req: Request, res: Response) => {
    res.json({
      apiKey: getMapsApiKey(),
    });
  });

  app.post('/api/maps/geocode', async (req: Request, res: Response) => {
    const apiKey = getMapsApiKey();
    if (!apiKey) {
      res.status(503).json({
        error: 'Google Maps API key is not configured on the server.',
      });
      return;
    }

    const address = typeof req.body?.address === 'string' ? req.body.address.trim() : '';
    const lat = typeof req.body?.lat === 'number' ? req.body.lat : null;
    const lng = typeof req.body?.lng === 'number' ? req.body.lng : null;

    if (!address && (lat === null || lng === null)) {
      res.status(400).json({ error: 'Provide either an address string or lat/lng coordinates.' });
      return;
    }

    try {
      // Forward address lookup: try Places API (New) searchText first, then Geocoding API fallback
      if (address) {
        const placesRes = await fetch('https://places.googleapis.com/v1/places:searchText', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-Goog-Api-Key': apiKey,
            'X-Goog-FieldMask': 'places.formattedAddress,places.displayName,places.location',
          },
          body: JSON.stringify({
            textQuery: address,
            regionCode: 'IN',
            pageSize: 1,
          }),
        });
        const placesData = (await placesRes.json()) as {
          error?: { status?: string; message?: string };
          places?: Array<{
            formattedAddress?: string;
            displayName?: { text?: string };
            location?: { latitude?: number; longitude?: number };
          }>;
        };

        if (placesRes.status === 429 || placesData.error?.status === 'RESOURCE_EXHAUSTED') {
          res.status(429).json({
            error: 'Google Maps Places quota reached.',
            quotaExceeded: true,
          });
          return;
        }

        const firstPlace = placesData.places?.[0];
        if (
          placesRes.ok &&
          firstPlace?.location &&
          typeof firstPlace.location.latitude === 'number' &&
          typeof firstPlace.location.longitude === 'number'
        ) {
          res.json({
            lat: firstPlace.location.latitude,
            lng: firstPlace.location.longitude,
            formattedAddress:
              firstPlace.formattedAddress || firstPlace.displayName?.text || address,
          });
          return;
        }
      }

      // Geocoding REST API (forward fallback or reverse geocoding)
      const params = new URLSearchParams({ key: apiKey, region: 'in' });
      if (address) {
        params.set('address', address);
      } else {
        params.set('latlng', `${lat},${lng}`);
      }

      const upstream = await fetch(
        `https://maps.googleapis.com/maps/api/geocode/json?${params.toString()}`
      );
      const data = (await upstream.json()) as {
        status?: string;
        error_message?: string;
        results?: Array<{
          formatted_address?: string;
          geometry?: { location?: { lat?: number; lng?: number } };
        }>;
      };

      if (upstream.status === 429 || data.status === 'OVER_QUERY_LIMIT' || data.status === 'OVER_DAILY_LIMIT') {
        res.status(429).json({
          error: 'Google Maps geocoding quota reached.',
          quotaExceeded: true,
        });
        return;
      }

      if (data.status === 'OK' && data.results && data.results.length > 0) {
        const first = data.results[0];
        const loc = first?.geometry?.location;
        if (typeof loc?.lat === 'number' && typeof loc?.lng === 'number') {
          res.json({
            lat: loc.lat,
            lng: loc.lng,
            formattedAddress: first.formatted_address || address,
          });
          return;
        }
      }

      // Reverse geocoding fallback via Places API (New) searchNearby when Geocoding REST is unavailable
      if (!address && lat !== null && lng !== null) {
        const nearbyRes = await fetch('https://places.googleapis.com/v1/places:searchNearby', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-Goog-Api-Key': apiKey,
            'X-Goog-FieldMask': 'places.formattedAddress,places.shortFormattedAddress,places.displayName',
          },
          body: JSON.stringify({
            maxResultCount: 1,
            locationRestriction: {
              circle: {
                center: { latitude: lat, longitude: lng },
                radius: 2500.0,
              },
            },
          }),
        });

        const nearbyData = (await nearbyRes.json()) as {
          error?: { status?: string; message?: string };
          places?: Array<{
            formattedAddress?: string;
            shortFormattedAddress?: string;
            displayName?: { text?: string };
          }>;
        };

        if (nearbyRes.status === 429 || nearbyData.error?.status === 'RESOURCE_EXHAUSTED') {
          res.status(429).json({
            error: 'Google Maps Places quota reached.',
            quotaExceeded: true,
          });
          return;
        }

        const nearest = nearbyData.places?.[0];
        const resolvedLabel =
          nearest?.shortFormattedAddress ||
          nearest?.formattedAddress ||
          nearest?.displayName?.text ||
          '';

        res.json({
          lat,
          lng,
          formattedAddress: resolvedLabel || `${lat.toFixed(5)}, ${lng.toFixed(5)}`,
        });
        return;
      }

      if (data.status === 'ZERO_RESULTS') {
        res.status(404).json({ error: 'No matching location found for that address.' });
        return;
      }

      res.status(502).json({
        error: data.error_message || `Location lookup failed (${data.status || 'UNKNOWN'}).`,
      });
    } catch (err) {
      res.status(502).json({
        error: err instanceof Error ? err.message : 'Unable to reach Geocoding service.',
      });
    }
  });

  app.post('/api/maps/distance', async (req: Request, res: Response) => {
    const apiKey = getMapsApiKey();
    const oLat = Number(req.body?.origin?.lat);
    const oLng = Number(req.body?.origin?.lng);
    const dLat = Number(req.body?.destination?.lat);
    const dLng = Number(req.body?.destination?.lng);

    if (
      !Number.isFinite(oLat) ||
      !Number.isFinite(oLng) ||
      !Number.isFinite(dLat) ||
      !Number.isFinite(dLng)
    ) {
      res.status(400).json({ error: 'Valid origin and destination coordinates are required.' });
      return;
    }

    if (!apiKey) {
      res.status(503).json({
        error: 'Google Maps API key unavailable.',
      });
      return;
    }

    try {
      const upstream = await fetch('https://routes.googleapis.com/directions/v2:computeRoutes', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Goog-Api-Key': apiKey,
          'X-Goog-FieldMask': 'routes.distanceMeters,routes.duration',
        },
        body: JSON.stringify({
          origin: {
            location: {
              latLng: { latitude: oLat, longitude: oLng },
            },
          },
          destination: {
            location: {
              latLng: { latitude: dLat, longitude: dLng },
            },
          },
          travelMode: 'DRIVE',
          routingPreference: 'TRAFFIC_UNAWARE',
          units: 'METRIC',
        }),
      });

      const data = (await upstream.json()) as {
        error?: { status?: string; message?: string };
        routes?: Array<{ distanceMeters?: number; duration?: string }>;
      };

      if (upstream.status === 429 || data.error?.status === 'RESOURCE_EXHAUSTED') {
        res.status(429).json({
          error: 'Google Maps Routes quota reached.',
          quotaExceeded: true,
        });
        return;
      }

      if (!upstream.ok || !data.routes || data.routes.length === 0) {
        res.status(502).json({
          error: data.error?.message || 'Unable to compute driving route.',
        });
        return;
      }

      const route = data.routes[0];
      const meters = Number(route.distanceMeters || 0);
      const distanceKm = Math.round((meters / 1000) * 10) / 10;
      let durationText = '';
      if (typeof route.duration === 'string' && route.duration.endsWith('s')) {
        const secs = Number(route.duration.slice(0, -1));
        if (Number.isFinite(secs) && secs > 0) {
          const mins = Math.max(1, Math.round(secs / 60));
          durationText =
            mins >= 60 ? `${Math.floor(mins / 60)}h ${mins % 60}m` : `${mins} mins`;
        }
      }

      res.json({
        distanceMeters: meters,
        distanceKm,
        durationText,
      });
    } catch (err) {
      res.status(502).json({
        error: err instanceof Error ? err.message : 'Unable to compute route distance.',
      });
    }
  });

  // Error handler for API routes
  app.use('/api', (err: Error, _req: Request, res: Response, _next: NextFunction) => {
    res.status(500).json({ error: err.message || 'Internal server error' });
  });

  // --- Frontend Serving: Vite Dev Middleware or Built Static Dist ---
  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`PAPA TRADERS server listening on http://localhost:${PORT}`);
  });
}

createApp().catch((err) => {
  console.error('Failed to start PAPA TRADERS server:', err);
  process.exit(1);
});
