# TIKTECH WiFi Voucher — customer portal + owner dashboard

Mfumo huu umeandaliwa kama msingi wa TIKTECH WiFi Voucher kwa Node.js 20+, Express na SQLite. Unaweza kujaribiwa kwenye kompyuta bila XAMPP. Browser za Android, iPhone/iOS, tablet na laptop zinaweza kufungua frontend hii kwa sababu ni responsive web application; aina ya simu haihitaji app maalum.

> **Hali ya sasa:** Huu ni mfumo wa portal/backend unaoweza kuanzishwa na kujaribiwa local. Haujatoa internet kwa wateja bado. MikroTik hEX RouterOS v7.10 ya mmiliki haina internet wala Hotspot iliyosanidiwa, kwa hiyo router, captive portal live, mobile-money API na SMS haviwezi kujaribiwa au kuitwa vimekamilika.

## Vipengele vilivyopo

- Customer portal inayojirekebisha kwa screen ndogo na kubwa.
- Orodha ya vifurushi, usajili wa namba za Tanzania na kutengeneza payment reference.
- Ukurasa wa kuangalia hali ya ombi kwa kutumia payment reference.
- Vocha: mmiliki anatengeneza kundi la codes, mteja anaweza kutumia code mara moja tu.
- Owner dashboard yenye muhtasari, wateja, malipo, vifurushi, vocha, maoni na hali ya maandalizi.
- Mmiliki anaweza kuongeza/kuficha vifurushi na kuthibitisha malipo baada ya kuyakagua kwenye akaunti halisi.
- SQLite persistent database, password hashing, JWT admin auth, Helmet security headers, rate limits, input validation na database indexes.
- Package seed ya kuanzia: TSh 500, 700, 1,000, 1,500, 5,000 na 10,000 (siku 1 kila kimoja). Mmiliki anaweza kubadilisha muda/bei kwenye dashboard.

## Mahitaji

- Node.js 20 au zaidi.
- Windows, Linux au VPS.
- XAMPP haihitajiki.

## Kuanzisha kwenye Windows (VS Code)

1. Extract ZIP hii kwenye folder, kwa mfano `C:\TIKTECH-WiFi`.
2. Fungua folder hilo kwa VS Code.
3. Install Node.js 20 LTS au mpya zaidi.
4. Nakili `.env.example` na uipe jina `.env`.
5. Fungua `.env`; badilisha `JWT_SECRET`, `ADMIN_USERNAME` na `ADMIN_PASSWORD`. Usitumie maneno ya mfano. Secret iwe ndefu na ya kipekee.
6. Fungua Terminal ndani ya VS Code na endesha:

   ```bash
   npm install
   npm start
   ```

7. Fungua `http://localhost:3000` kuona customer portal.
8. Fungua `http://localhost:3000/admin.html` na ingia kwa username/password ulizoweka kwenye `.env`.
9. API health check: `http://localhost:3000/api/health`.

## Jinsi ya kujaribu bila router/internet

- Fungua customer portal na hakikisha vifurushi vinaonekana.
- Weka namba ya Tanzania na utengeneze payment reference. Hii ni rekodi ya ombi tu; si uthibitisho kwamba pesa zimepokelewa.
- Ingia dashboard, sehemu ya Malipo. Thibitisha tu baada ya kuthibitisha muamala halisi. Mfumo utaonyesha `paid_pending_activation` kwa sababu router bado haijaunganishwa.
- Tengeneza vocha kwenye dashboard na jaribu code moja kwenye portal. Code ikitumika mara ya pili inapaswa kukataliwa.
- Jaribu dashboard kwenye simu na kompyuta.
- Data halisi huhifadhiwa kwenye `data/wifi.sqlite` baada ya server kuanza.

## Kile ambacho bado hakijakamilika kwa sababu ya vifaa/akaunti kutokuwepo

1. **MikroTik hEX / RouterOS 7.10:** Router haina internet na Hotspot bado haijawekwa. Hatua ya baadaye itahitaji kujua port ya WAN, LAN/bridge, IP plan, DHCP, DNS, access point na kuweka Hotspot. RouterOS hEX haina Wi-Fi built-in; utahitaji access point ya Wi-Fi iliyounganishwa kwenye LAN. Router adapter bado imezimwa (`ROUTER_DRIVER=disabled`) na hakuna customer anayeweza kupata internet kupitia app hii kwa sasa.
2. **Captive portal:** HTML ya portal ipo, lakini redirect ya Hotspot, walled-garden ya domain/payment endpoints, login handoff na session expiry/disconnect ya MikroTik havijaunganishwa. Android/iOS mara nyingi hutambua captive portal, lakini mtumiaji anaweza kuhitaji kufungua browser mwenyewe.
3. **Malipo ya simu:** M-Pesa, Mixx by Yas, Airtel Money na HaloPesa bado ni chaguo zinazoonekana kwa UI tu. Hakuna merchant API, credentials au verified webhook. Kwa sasa mmiliki ndiye anayeweza kurekodi uthibitisho wa malipo baada ya kuangalia akaunti yake. Usitumie mfumo huu kudai malipo yameingia kiotomatiki.
4. **Hosting/domain/HTTPS:** Hakuna hosting/deployment iliyosanidiwa. Kwa matumizi ya wateja, tumia Node.js hosting/VPS yenye HTTPS, firewall, backup na monitoring. Domain yako itaelekezwa kwenye hosting baada ya deployment.
5. **SMS:** SMS gateway haijaunganishwa.

## Usalama muhimu

- Usipakie `.env` kwenye Git au kumtumia mtu password/API secret.
- Usifungue MikroTik API (8728/8729) moja kwa moja kwenye public internet. Baadaye tumia VPN/private network, API user mwenye ruhusa ndogo, firewall na HTTPS inapowezekana.
- Backup folder `data/` mara kwa mara na jaribu kurejesha backup.
- Tumia HTTPS kabla ya kupokea taarifa za wateja kupitia domain ya umma.
- Usithibitishe malipo bila kuona muamala halisi.

## API routes

Public: `GET /api/health`, `GET /api/packages`, `POST /api/customers/register`, `POST /api/payments/create`, `GET /api/payments/:reference`, `POST /api/vouchers/redeem`, `POST /api/feedback`.

Admin (Bearer JWT): `POST /api/admin/login`, `GET /api/admin/summary`, `GET /api/admin/system-status`, `GET /api/admin/customers`, `GET /api/admin/payments`, `POST /api/admin/payments/:id/verify`, `GET/POST /api/admin/packages`, `PATCH /api/admin/packages/:id`, `GET/POST /api/admin/vouchers`, `GET /api/admin/feedback`.
