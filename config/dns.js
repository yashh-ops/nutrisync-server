// Use public DNS servers for name lookups made by Node's own resolver (this is what the MongoDB driver uses to look up an
// Atlas mongodb+srv:// address). Fixes "querySrv ECONNREFUSED" / "ENOTFOUND _mongodb._tcp..." on networks whose default
// DNS refuses SRV records. Must be imported before anything connects, so it is the first import in server.js and the scripts.
//
// Check it in the real host before keeping it: some hosts block outbound DNS to 8.8.8.8, and private-network hostnames
// (for example *.railway.internal) only resolve through the host's own DNS. Set DNS_SERVERS=system to switch this off
// without changing code, or DNS_SERVERS=1.1.1.1,1.0.0.1 to use other servers.
import 'dotenv/config';
import dns from 'node:dns';

const setting = (process.env.DNS_SERVERS || '').trim();
if (setting.toLowerCase() !== 'system') {
  const servers = setting ? setting.split(',').map((x) => x.trim()).filter(Boolean) : ['8.8.8.8', '8.8.4.4'];
  dns.setServers(servers);
}
