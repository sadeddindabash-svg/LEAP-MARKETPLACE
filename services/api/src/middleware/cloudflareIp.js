// patch-cloudflare-real-ip: behind Cloudflare, the request reaches Caddy from a Cloudflare address, so req.ip (TRUST_PROXY=1) would be Cloudflare's,
// and the sign-in limits, rate limits and every "who did this" record would treat all visitors as a few addresses. When, and only when, the request
// really came from Cloudflare (req.ip is inside Cloudflare's published ranges), the visitor's own address is taken from the CF-Connecting-IP header
// Cloudflare sets. A request from anywhere else keeps its own address, so nobody can fake their address by sending that header themselves.
// Cloudflare's ranges: https://www.cloudflare.com/ips/ (last changed Sep 28, 2023). If they change, add the new ones here.
const net = require('net');

const V4 = ['173.245.48.0/20', '103.21.244.0/22', '103.22.200.0/22', '103.31.4.0/22', '141.101.64.0/18', '108.162.192.0/18', '190.93.240.0/20', '188.114.96.0/20',
  '197.234.240.0/22', '198.41.128.0/17', '162.158.0.0/15', '104.16.0.0/13', '104.24.0.0/14', '172.64.0.0/13', '131.0.72.0/22'];
const V6 = ['2400:cb00::/32', '2606:4700::/32', '2803:f800::/32', '2405:b500::/32', '2405:8100::/32', '2a06:98c0::/29', '2c0f:f248::/32'];

const cloudflare = new net.BlockList();
for (const r of V4) { const [a, p] = r.split('/'); cloudflare.addSubnet(a, Number(p), 'ipv4'); }
for (const r of V6) { const [a, p] = r.split('/'); cloudflare.addSubnet(a, Number(p), 'ipv6'); }

function plain(ip) {
  const s = String(ip || '').trim();
  return s.startsWith('::ffff:') && net.isIPv4(s.slice(7)) ? s.slice(7) : s;
}
function isCloudflare(ip) {
  const s = plain(ip);
  if (net.isIPv4(s)) return cloudflare.check(s, 'ipv4');
  if (net.isIPv6(s)) return cloudflare.check(s, 'ipv6');
  return false;
}

function realVisitorIp(req, res, next) {
  const header = req.headers['cf-connecting-ip'];
  if (typeof header === 'string' && net.isIP(header.trim()) && isCloudflare(req.ip)) {
    const visitor = header.trim();
    Object.defineProperty(req, 'ip', { value: visitor, configurable: true, enumerable: true });
    Object.defineProperty(req, 'ips', { value: [visitor], configurable: true, enumerable: true });
  }
  next();
}

module.exports = { realVisitorIp, isCloudflare };
