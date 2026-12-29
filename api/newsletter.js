function makeId() {
  return `RD-${Math.random().toString(36).slice(2, 8).toUpperCase()}`;
}

module.exports = (req, res) => {
  if (req.method !== 'POST') {
    return res.status(405).json({ ok: false, message: 'Method Not Allowed' });
  }
  const body = req.body && typeof req.body === 'object' ? req.body : {};
  const email = String(body.email || body.ne || '').trim();
  if (!email || !email.includes('@')) {
    return res.status(400).json({ ok: false, message: 'Please enter a valid email address.' });
  }
  const id = makeId();
  return res.status(200).json({
    ok: true,
    id,
    message: 'Thank you for subscribing to Royal Dream Restaurant updates.',
  });
};
