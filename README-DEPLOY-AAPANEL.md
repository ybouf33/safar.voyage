# Deploy Safar on a VPS with aaPanel

Follow the steps in order. Commands marked **PC** run in PowerShell on your computer. Commands marked **VPS** run in the aaPanel **Terminal** (or SSH) as `root`.

Replace these everywhere:

| Write this instead of | Your value |
| --- | --- |
| `YOUR_DOMAIN` | your domain without `https://`, for example `safar.voyage` |
| `YOUR_SERVER_IP` | the IP address of the VPS |
| `DB_PASSWORD` | the database password (letters and numbers only, see step 4) |

How it runs on the server:

```
Browser ── https://YOUR_DOMAIN ── Nginx (aaPanel)
                                   ├── /v1/...   → API  127.0.0.1:4000  (PM2: safar-api) ── MySQL 8
                                   └── the rest  → Web  127.0.0.1:3000  (PM2: safar-web)
```

The website and the API share one domain. Sign-in cookies need this, so don't put the API on another domain.

---

## 1. Before you start

- VPS: Ubuntu 22.04/24.04 or Debian 12, 64-bit, **at least 2 GB of RAM** (4 GB is better) and 20 GB of disk.
- aaPanel installed.
- In your domain's DNS, create two **A** records, `@` and `www`, both pointing to `YOUR_SERVER_IP`.

Check the DNS (**PC**). It must show your server's IP:

```powershell
nslookup YOUR_DOMAIN
```

If you use Cloudflare, set the records to **DNS only** (grey cloud) until the site works.

## 2. Install the software in aaPanel

**App Store** → install:

1. **Nginx** (latest stable)
2. **MySQL 8.0**. Do not choose MariaDB or MySQL 5.7: the app stores JSON and is made for MySQL 8.
3. **phpMyAdmin** (optional, to look at the data)
4. **Node.js version manager** → install **Node 22** and choose it as the **command line version**.

Check (**VPS**). Node must be 20.9 or higher:

```bash
node -v
npm -v
```

Install PM2, which keeps the app running:

```bash
npm install -g pm2
```

**Only if the VPS has less than 4 GB of RAM**, add swap so the build does not run out of memory. Run `swapon --show` first: if it prints a line, you already have swap, so skip this.

```bash
fallocate -l 4G /swapfile
chmod 600 /swapfile
mkswap /swapfile
swapon /swapfile
echo '/swapfile none swap sw 0 0' >> /etc/fstab
```

**Firewall:** in aaPanel **Security** and in your VPS provider's firewall, open **80** and **443**, and keep your SSH and aaPanel ports open. **Do not open 3000, 4000 or 3306.** They must stay private.

## 3. Create the website and SSL

1. **Website → Add site**: domain `YOUR_DOMAIN` and `www.YOUR_DOMAIN`, PHP version **Static**, no database.
2. Open the site → **SSL → Let's Encrypt** → select both domains → **Apply**.
3. Turn on **Force HTTPS**.

Do this before step 9. The certificate is easier to get while the site is still a simple static one.

SSL is required: in production the sign-in cookies only work over HTTPS.

## 4. Create the database

**Databases → MySQL → Add database**:

- Name: `safar_voyage`
- User: `safar_voyage`
- Password: a long one with **letters and numbers only**. Symbols such as `@ # / :` break the connection address.
- Encoding: `utf8mb4`
- Access: **Local server**

## 5. Export your data and project from your PC

Your data is in three places: the MySQL database, the images in `apps/api/storage/media`, and the WhatsApp link. The WhatsApp link is not copied. You link it again on the server (step 11).

Open the project folder (**PC**):

```powershell
cd C:\laragon\www\safar.voyage
```

Export the database, with its structure and data. This writes the file next to the project folder:

```powershell
& "C:\laragon\bin\mysql\mysql-8.0.30-winx64\bin\mysqldump.exe" -uroot --default-character-set=utf8mb4 --single-transaction --no-tablespaces --set-gtid-purged=OFF --result-file="C:\laragon\www\safar_voyage.sql" safar_voyage
```

Use `--result-file` as written. Exporting with `>` in PowerShell damages Arabic text and emojis.

Pack the project, with the images but without secrets, WhatsApp sessions and build files:

```powershell
tar.exe -czf C:\laragon\www\safar.tar.gz --exclude=node_modules --exclude=.next --exclude=dist --exclude=.env --exclude=.env.local --exclude=.wa-auth --exclude=".openwa-*" --exclude=.workbuddy-ai --exclude="*.tsbuildinfo" -C C:\laragon\www\safar.voyage .
```

Upload both files to the server:

```powershell
scp C:\laragon\www\safar.tar.gz C:\laragon\www\safar_voyage.sql root@YOUR_SERVER_IP:/root/
```

You can also upload them with aaPanel **Files** into `/root/`.

## 6. Unpack the project

**VPS**:

```bash
mkdir -p /www/wwwroot/safar-app
tar -xzf /root/safar.tar.gz -C /www/wwwroot/safar-app
cd /www/wwwroot/safar-app
ls
```

You should see `apps`, `packages`, `package.json` and `ecosystem.config.cjs`.

Keep the project in `safar-app`, **not** in the website's own folder. The website's folder is public, and your secrets would be next to it.

## 7. Settings files

### API settings

Create two random secrets:

```bash
openssl rand -hex 48
openssl rand -hex 32
```

Create the file:

```bash
nano /www/wwwroot/safar-app/.env
```

Paste this and put in your own values:

```ini
NODE_ENV=production
DATABASE_URL=mysql://safar_voyage:DB_PASSWORD@127.0.0.1:3306/safar_voyage
API_PORT=4000
API_HOST=127.0.0.1
WEB_ORIGIN=https://YOUR_DOMAIN
SESSION_SECRET=PASTE_THE_FIRST_SECRET
WHATSAPP_WEBHOOK_SECRET=PASTE_THE_SECOND_SECRET
```

- `WEB_ORIGIN` must match the address in the browser exactly: `https`, no `www`, no `/` at the end. WhatsApp trip links, invites and password links use it.
- Always set `WHATSAPP_WEBHOOK_SECRET`. Without it, anyone who finds the webhook address could answer partner requests.

### Website settings

```bash
nano /www/wwwroot/safar-app/apps/web/.env.local
```

```ini
NEXT_PUBLIC_API_URL=https://YOUR_DOMAIN
API_URL=http://127.0.0.1:4000
```

These values are written into the website when it is built. **If you change them, build again (step 8).**

Make both files private:

```bash
chmod 600 /www/wwwroot/safar-app/.env /www/wwwroot/safar-app/apps/web/.env.local
```

## 8. Import the data, install and build

### Import your database

```bash
mysql -h 127.0.0.1 -u safar_voyage -p --default-character-set=utf8mb4 safar_voyage < /root/safar_voyage.sql
```

It asks for `DB_PASSWORD`. Check the import. It should list 21 tables:

```bash
mysql -h 127.0.0.1 -u safar_voyage -p safar_voyage -e "SHOW TABLES; SELECT COUNT(*) AS plans FROM plans;"
```

Sign out every session and remove the reset links that came from your PC:

```bash
mysql -h 127.0.0.1 -u safar_voyage -p safar_voyage -e "DELETE FROM sessions; DELETE FROM password_resets;"
```

### Install, build and update the database structure

```bash
cd /www/wwwroot/safar-app
npm ci
npm run build
npm run migrate
```

- `npm ci` must install everything, so don't add `--omit=dev`. The build needs those packages.
- `npm run migrate` adds any new tables. It remembers what is already done, so it is safe to run again.

**To start with an empty database instead:** skip the import, run the commands above, then run `npm run seed`. That creates the demo admin you need to sign in, and demo partners.

### Change the demo passwords (do not skip)

Your accounts are demo accounts. Their password is written in the project, and the sign-in pages fill it in for every visitor. **Until you change it, anyone can open your admin panel.**

```bash
cd /www/wwwroot/safar-app
npm run reset-password -- admin@demo.test "YOUR-NEW-ADMIN-PASSWORD"
npm run reset-password -- partner@demo.test "ANOTHER-LONG-PASSWORD"
npm run reset-password -- traveller@demo.test "ANOTHER-LONG-PASSWORD-2"
```

Each password needs at least 10 characters. To use your own email for the admin:

```bash
mysql -h 127.0.0.1 -u safar_voyage -p safar_voyage -e "UPDATE users SET email='you@example.com' WHERE email='admin@demo.test';"
```

Don't run `npm run seed` after changing that email.

## 9. Start the app

```bash
cd /www/wwwroot/safar-app
pm2 start ecosystem.config.cjs
pm2 save
pm2 startup
```

If `pm2 startup` prints a command, copy it and run it. The app then starts again by itself after a reboot.

Test inside the server:

```bash
pm2 status
curl -s http://127.0.0.1:4000/v1/health/db
curl -sI http://127.0.0.1:3000 | head -n 1
```

`safar-api` and `safar-web` must be **online**, the second command must answer without an error, and the third must show `200 OK`.

Run only **one** copy of `safar-api`. Two copies would fight over the same WhatsApp session.

## 10. Connect the domain

**Website → YOUR_DOMAIN → Config**. Paste this inside the `server { ... }` block that has your domain, just before its last `}`. Keep the SSL lines aaPanel wrote.

```nginx
    client_max_body_size 20m;

    # Certificate renewal
    location ^~ /.well-known/acme-challenge/ {
        try_files $uri =404;
    }

    # API
    location ^~ /v1/ {
        proxy_pass http://127.0.0.1:4000;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-For $remote_addr;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_set_header Connection "";
        # Live WhatsApp inbox in the admin panel
        proxy_buffering off;
        proxy_read_timeout 1h;
    }

    # Website
    location ^~ / {
        proxy_pass http://127.0.0.1:3000;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-For $remote_addr;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";
        proxy_read_timeout 120s;
    }
```

Save. If Nginx says a `location` is duplicated, remove the older one. Don't also add a rule in aaPanel's **Reverse proxy** tab.

Send `www` to the main domain, because sign-in only works on the exact `WEB_ORIGIN` address: **Website → YOUR_DOMAIN → Redirect** → from `www.YOUR_DOMAIN` to `https://YOUR_DOMAIN`, type **301**.

Check and reload:

```bash
nginx -t && nginx -s reload
curl -s https://YOUR_DOMAIN/v1/health/db
```

Open `https://YOUR_DOMAIN` in your browser.

## 11. Turn on every feature

1. **Admin:** open `https://YOUR_DOMAIN/login/admin` and sign in with your new password.
2. **WhatsApp:**
   - First, on your PC, disconnect WhatsApp in the local admin panel or stop the local app. Otherwise both copies answer the same messages.
   - On the live site, open **Admin → WhatsApp → Link** and scan the QR code with your phone (**WhatsApp → Linked devices → Link a device**).
   - Send a test message to your own number.
3. **Map:** **Admin → Map**. The free map works without a key. For MapTiler, paste your key and, in your MapTiler account, limit it to `YOUR_DOMAIN`.
4. **Images:** **Admin → Hero slides**. Open one slide and check that its image shows.
5. **Partners:** add your real partners and services, then turn off the demo ones.
6. **Full test:** create a trip with your own phone number, confirm it, accept it from the partner panel, and check that each WhatsApp message arrives and its link opens on your phone.

### Remove your test trips (optional)

This deletes **all** trips with their messages and reviews, and **cannot be undone**. Back up first (step 13).

```bash
mysql -h 127.0.0.1 -u safar_voyage -p safar_voyage -e "DELETE FROM plans;"
```

## 12. Update the site later

**PC:** pack the code **without the images**, because the server may have newer ones:

```powershell
tar.exe -czf C:\laragon\www\safar-update.tar.gz --exclude=node_modules --exclude=.next --exclude=dist --exclude=.env --exclude=.env.local --exclude=.wa-auth --exclude=".openwa-*" --exclude=.workbuddy-ai --exclude=storage --exclude="*.tsbuildinfo" -C C:\laragon\www\safar.voyage .
```

```powershell
scp C:\laragon\www\safar-update.tar.gz root@YOUR_SERVER_IP:/root/
```

**VPS:** back up the database first (step 13), then:

```bash
cd /www/wwwroot/safar-app
tar -xzf /root/safar-update.tar.gz
npm ci && npm run build && npm run migrate && pm2 restart ecosystem.config.cjs
```

If a step fails, the next ones don't run. Fix the error before restarting.

**Don't import your PC's database again** after the site is live. It would replace your real customers' data.

## 13. Backups

Database and files, by hand (**VPS**):

```bash
mkdir -p /root/safar-backups && chmod 700 /root/safar-backups
mysqldump -h 127.0.0.1 -u safar_voyage -p --single-transaction --no-tablespaces --default-character-set=utf8mb4 safar_voyage > /root/safar-backups/db-$(date +%F).sql
tar -czf /root/safar-backups/files-$(date +%F).tar.gz -C /www/wwwroot/safar-app .env apps/web/.env.local apps/api/storage
```

Automatic: aaPanel **Cron** → **Backup database** → `safar_voyage` → daily, keep 7. Add **Backup directory** → `/www/wwwroot/safar-app/apps/api/storage` → weekly. Keep a copy outside the VPS.

## 14. Problems and fixes

Start with the logs:

```bash
pm2 logs safar-api --lines 80
pm2 logs safar-web --lines 80
```

| Problem | Fix |
| --- | --- |
| **502 Bad Gateway** | The app is not running. Check `pm2 status` and the logs. |
| **Invalid API environment** in the log | A value is missing or wrong in `/www/wwwroot/safar-app/.env`. The log names it. |
| **Access denied for user** | Wrong password in `DATABASE_URL`, or it has symbols. Set a letters-and-numbers password in aaPanel, update `.env`, then `pm2 restart safar-api`. If it still fails, use `localhost` instead of `127.0.0.1` in `DATABASE_URL`. |
| The site opens but has no cities or data | Test `curl http://127.0.0.1:4000/v1/catalog/cities`. If it works, check `apps/web/.env.local`, then `npm run build` and `pm2 restart safar-web`. |
| The browser calls `localhost:4000` | The site was built before `.env.local` was right. Build again and restart `safar-web`. |
| Sign-in fails, **CSRF** or **CORS** error | Use `https://YOUR_DOMAIN` without `www`, and check that `WEB_ORIGIN` is exactly the same. |
| Page without styles or images | The `location ^~ /` block is missing the `^~`, so aaPanel's own rules catch the files. |
| **413 Request Entity Too Large** | `client_max_body_size 20m;` is missing in the Nginx config. |
| Build stops with **Killed** | Not enough memory. Add swap (step 2) and build again. |
| WhatsApp messages don't arrive | Open **Admin → WhatsApp** and check that it is linked. If not, scan the QR code again. |
| WhatsApp keeps disconnecting | The same session is running twice. Stop the copy on your PC. |
| Links in messages open `localhost` | Fix `WEB_ORIGIN` in `.env`, then `pm2 restart safar-api`. |
| `node: command not found` | Choose the command line version in aaPanel's Node.js version manager and open a new terminal. |

Useful commands:

```bash
pm2 status
pm2 restart safar-api
pm2 restart safar-web
pm2 monit
```

## 15. What does not work yet

These are missing in the project itself, not in the deployment:

- **Online payment:** the site shows the totals but does not take money.
- **Emails:** none are sent. "Forgot password" does not send a link, so create one in **Admin → Users → Reset password** and send it to the person yourself.

## Final checklist

- [ ] `https://YOUR_DOMAIN` opens with a padlock, and `www` goes to it
- [ ] The three demo passwords are changed
- [ ] Ports 3000, 4000 and 3306 are closed
- [ ] `safar-api` and `safar-web` are online, also after a reboot
- [ ] WhatsApp is linked on the server and stopped on your PC
- [ ] A test trip works from start to finish on a phone
- [ ] Daily database backup is on
- [ ] Delete the uploaded files: `rm /root/safar_voyage.sql /root/safar.tar.gz`
