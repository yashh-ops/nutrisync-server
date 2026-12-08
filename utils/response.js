export function sendSuccess(res, data = {}, message = 'OK', status = 200) {
  return res.status(status).json({ success: true, message, data });
}

export function sendPaginated(res, items, { page, limit, total }) {
  return res.status(200).json({
    success: true,
    data: items,
    pagination: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) },
  });
}
