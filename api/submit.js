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
    reference: id,
    message: `Thank you for contacting Royal Dream Restaurant (Ref: ${id}). Our Bukit Bintang team will respond shortly.`,
  });
};
