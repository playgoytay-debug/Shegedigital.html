# Shege Digital Academy (hosted version)

Student registration (name, phone, password), departments, courses, locked steps that unlock one by one,
live video class (Jitsi) inside the site, and an admin panel. No npm install needed.

## Run
Needs Node.js 22.13 or newer.
    node server.js
Open http://localhost:3000

## Admin login
Username `abelgoytay`, password `Abi@1213` (phone/username box on the Log in screen).
Change them on your server with environment variables:
    ADMIN_USER=yourname ADMIN_PASS='a-strong-password' node server.js

## Put it online
Upload this folder to any host that runs Node 22.13+ (Render, Railway, Fly.io, a VPS) and run `node server.js`.
- Use HTTPS (hosts above give it free).
- Keep `academy.db` on a persistent disk or you lose students when the host restarts. Set DB_FILE to its path.
- Passwords are stored hashed (scrypt); sessions use HttpOnly cookies; admin routes are checked on the server.

## Video class
In Admin > Courses & content, set "Live class room": a room name (uses free meet.jit.si)
or a full https:// link to your own Jitsi server or 8x8 JaaS.
The free public meet.jit.si may limit embedded calls; for a real class, use your own Jitsi or 8x8 JaaS.
