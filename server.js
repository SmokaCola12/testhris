const express = require('express');
const fs = require('fs');
const app = express();
const port = 3000;

const DB_FILE = 'attendance.json';
let logs = [];
let commands = [];

if (fs.existsSync(DB_FILE)) logs = JSON.parse(fs.readFileSync(DB_FILE));

app.use((req, res, next) => {
    let data = '';
    req.setEncoding('utf8');
    req.on('data', (chunk) => { data += chunk; });
    req.on('end', () => { req.rawBody = data; next(); });
});

// WEB DASHBOARD
app.get('/', (req, res) => {
    const search = req.query.search || '';
    const filtered = search ? logs.filter(l => l.id.includes(search)) : logs;
    const rows = filtered.map(l => `
        <tr style="border-bottom:1px solid #eee;">
            <td style="padding:10px;"><b>${l.id}</b></td>
            <td style="padding:10px;">${l.time}</td>
            <td style="padding:10px; color:green;">Recorded</td>
        </tr>`).join('');

    res.send(`
        <body style="font-family:sans-serif; padding:30px; background:#f4f7f6;">
            <div style="max-width:800px; margin:auto; background:white; padding:30px; border-radius:10px;">
                <h1>Employee History (SN: A5KN220360227)</h1>
                <div style="margin-bottom:20px; display:flex; gap:10px;">
                    <form style="flex-grow:1; display:flex; gap:10px;">
                        <input type="text" name="search" placeholder="Search ID..." value="${search}" style="flex-grow:1; padding:10px;">
                        <button type="submit" style="padding:10px; background:#007bff; color:white; border:none;">Search</button>
                    </form>
                    <a href="/sync"><button style="padding:10px; background:#28a745; color:white; border:none; cursor:pointer;">🔄 FORCE REMOTE SYNC</button></a>
                </div>
                <table style="width:100%; border-collapse:collapse;">
                    <tr style="background:#eee; text-align:left;"><th>ID</th><th>Time</th><th>Status</th></tr>
                    ${rows || '<tr><td colspan="3" style="text-align:center;">No data found.</td></tr>'}
                </table>
            </div>
        </body>
    `);
});

// SYNC COMMAND
app.get('/sync', (req, res) => {
    // C:101 is the standard 'Force Query' for attendance logs
    commands.push("C:101:DATA QUERY ATTLOG");
    console.log(">>> Sync command queued for SN: A5KN220360227...");
    res.redirect('/');
});

// DEVICE HEARTBEAT (GET)
app.get('/iclock/cdata', (req, res) => {
    const sn = req.query.SN;
    console.log(`>>> Heartbeat from SN: ${sn}`);

    if (commands.length > 0) {
        const cmd = commands.shift();
        console.log(`>>> SENDING COMMAND TO ${sn}: ${cmd}`);
        // Many WL20s require the SN to be echoed back or simple \n termination
        res.send(`${cmd}\n`); 
    } else {
        // Essential configuration string for WL20
        res.send("GET OPTION FROM: 44\r\nStamp=1\r\nOpStamp=1\r\nErrorDelay=30\r\nDelay=10\r\nRealtime=1\r\n");
    }
});

// LOG RECEIVER (POST)
app.post('/iclock/cdata', (req, res) => {
    const raw = req.rawBody;
    if (raw && raw.length > 5) {
        const lines = raw.trim().split('\n');
        lines.forEach(line => {
            const p = line.split(/\s+/);
            if (p.length >= 2) {
                const entry = { id: p[0], time: p[1] + ' ' + p[2] };
                if (!logs.find(l => l.id === entry.id && l.time === entry.time)) {
                    logs.unshift(entry);
                }
            }
        });
        fs.writeFileSync(DB_FILE, JSON.stringify(logs, null, 2));
        console.log(`>>> SUCCESS: Synchronized ${lines.length} records.`);
    }
    res.send("OK");
});

app.listen(port, () => console.log(`Dashboard active at http://localhost:3000`));
