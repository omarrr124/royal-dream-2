function makeId() {
  return `RD-${Math.random().toString(36).slice(2, 8).toUpperCase()}`;
}

module.exports = (req, res) => {
  if (req.method !== 'POST') {
    return res.status(405).json({ ok: false, message: 'Method Not Allowed' });
  }
  const id = makeId();
  return res.status(200).json({
    ok: true,
    orderId: id,
    message: `Your Royal Dream self-pickup order (${id}) has been received. Ready in 25-35 minutes at Level 2 & 3, 82-A, Jalan Bukit Bintang.`,
  });
};
