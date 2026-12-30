import cors from 'cors';
const DEVELOPMENT_ORIGINS = [
    'http://localhost:3000',
    'http://127.0.0.1:3000',
    'http://localhost:4173',
    'http://127.0.0.1:4173',
    'http://localhost:5173',
    'http://127.0.0.1:5173',
];
export const getAllowedOrigins = (environment = process.env) => {
    const configuredOrigins = environment.ZANOUN_ALLOWED_ORIGINS
        ?.split(',')
        .map(origin => origin.trim())
        .filter(Boolean);
    if (configuredOrigins)
        return new Set(configuredOrigins);
    return new Set(environment.NODE_ENV === 'development' ? DEVELOPMENT_ORIGINS : []);
};
const requestOrigin = (request) => {
    const forwardedProtocol = request.get('x-forwarded-proto')?.split(',')[0]?.trim();
    const protocol = forwardedProtocol || request.protocol;
    const host = request.get('host');
    if (!host)
        return '';
    try {
        return new URL(`${protocol}://${host}`).origin;
    }
    catch {
        return '';
    }
};
export const isOriginAllowed = (origin, allowedOrigins, sameOrigin) => !origin || origin === sameOrigin || allowedOrigins.has(origin);
export const createOriginGuard = (allowedOrigins) => (request, response, next) => {
    const origin = request.get('origin');
    if (!isOriginAllowed(origin, allowedOrigins, requestOrigin(request))) {
        return response.status(403).json({ error: 'Origin not allowed' });
    }
    next();
};
export const createCorsOptions = (allowedOrigins) => ({
    origin: (origin, callback) => {
        callback(null, origin && allowedOrigins.has(origin) ? origin : false);
    },
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Authorization', 'Content-Type', 'If-Match'],
    exposedHeaders: ['ETag'],
    credentials: false,
});
export const createHttpCorsMiddleware = (allowedOrigins) => [
    createOriginGuard(allowedOrigins),
    cors(createCorsOptions(allowedOrigins)),
];
export const isSocketOriginAllowed = (origin, host, protocol, allowedOrigins) => {
    let sameOrigin;
    if (host && protocol) {
        try {
            sameOrigin = new URL(`${protocol}://${host}`).origin;
        }
        catch {
            sameOrigin = undefined;
        }
    }
    return isOriginAllowed(origin, allowedOrigins, sameOrigin);
};
