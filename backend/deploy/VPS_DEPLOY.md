# Fast2Care API — VPS Deployment Runbook (Ubuntu + MySQL + PM2 + Nginx + Certbot)

Matches your existing `hms-api` (`:5002`) and `zainamed-api` (`:5004`) setup on **`51.178.246.151`**:
- **Directory:** `/var/www/fast2care`
- **PM2 App Name:** `fast2care-api`
- **Internal Port:** `127.0.0.1:5006`
- **Public HTTPS Domain:** `https://fast2care-api.51-178-246-151.sslip.io`

---

## 1. Create MySQL Database `fast2care`
```bash
mysql -u root -p -e "CREATE DATABASE IF NOT EXISTS fast2care CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;"
```
*(Tables and default 6 staff accounts are created automatically on first API startup by `initDatabase()`.)*

## 2. Clone Repository & Build Backend
```bash
cd /var/www
git clone https://github.com/dceekay/fast2care.git
cd /var/www/fast2care/backend
npm ci
npm run build
```

## 3. Configure `.env`
```bash
cp .env.example .env
nano .env
```
Set your real `DB_USER`, `DB_PASSWORD`, `CORS_ORIGINS=https://fast2care.vercel.app`, and a strong `JWT_SECRET` (generate one with `openssl rand -hex 32`).

## 4. Start with PM2
```bash
cd /var/www/fast2care/backend
pm2 start ecosystem.config.cjs
pm2 save
pm2 logs fast2care-api --lines 30
```
Verify locally on the VPS:
```bash
curl http://127.0.0.1:5006/api/health
```
Expected: `{"status":"ok","database":"connected","dbName":"fast2care"}`

## 5. Enable Nginx Site & Issue HTTPS Certificate (Certbot)
```bash
cp /var/www/fast2care/backend/deploy/nginx-fast2care-api.conf /etc/nginx/sites-available/fast2care-api
ln -s /etc/nginx/sites-available/fast2care-api /etc/nginx/sites-enabled/fast2care-api
nginx -t && systemctl reload nginx

certbot --nginx -d fast2care-api.51-178-246-151.sslip.io
```
Verify over HTTPS:
```bash
curl https://fast2care-api.51-178-246-151.sslip.io/api/health
```

## 6. Connect Vercel Frontend (`fast2care.vercel.app`)
In **Vercel → Project Settings → Environment Variables**, add:
- **Key:** `VITE_API_URL`
- **Value:** `https://fast2care-api.51-178-246-151.sslip.io`

Then redeploy `frontend/` to Vercel!
