// Safe adapter boundary. It refuses to claim that a customer is online when no router is connected.
async function authorizeCustomer({ phone, minutes, expiresAt }) {
  const driver = process.env.ROUTER_DRIVER || 'disabled';
  if (driver === 'disabled') return { connected: false, status: 'pending_router', message: 'Router haijaunganishwa. Mteja hajapewa internet bado.' };
  if (driver === 'mikrotik') {
    // Production MikroTik API integration must be implemented and tested against the owner's exact RouterOS setup.
    // Deliberately fail closed rather than creating a false successful connection.
    throw new Error('MikroTik driver haijasanidiwa kikamilifu. Hakuna ruhusa ya kuunganisha bila uthibitisho wa router.');
  }
  throw new Error('ROUTER_DRIVER is not supported.');
}
module.exports = { authorizeCustomer };
