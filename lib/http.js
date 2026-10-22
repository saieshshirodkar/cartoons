export function send(res, body, status = 200, maxAge = 0) {
  const payload = JSON.stringify(body);
  res.statusCode = status;
  res.setHeader('content-type', 'application/json; charset=utf-8');
  res.setHeader('access-control-allow-origin', '*');
  res.setHeader(
    'cache-control',
    maxAge ? `public, s-maxage=${maxAge}, stale-while-revalidate=${maxAge}` : 'no-store'
  );
  res.end(payload);
}

export const fail = (res, message, status = 400) => send(res, { error: message }, status);
