import express from 'express';
import geoip from 'geoip-lite';

const router = express.Router();

const SPANISH_COUNTRIES = new Set([
    'ES', 'CL', 'AR', 'MX', 'CO', 'PE', 'UY', 'PY', 'BO',
    'EC', 'VE', 'CR', 'PA', 'GT', 'HN', 'SV', 'NI', 'DO', 'CU', 'PR'
]);

const PORTUGUESE_COUNTRIES = new Set(['BR', 'PT', 'AO', 'MZ', 'CV']);

function mapCountryToLang(country) {
    if (!country) return null;
    const code = country.toUpperCase();
    if (SPANISH_COUNTRIES.has(code)) return 'es';
    if (PORTUGUESE_COUNTRIES.has(code)) return 'pt';
    return 'en';
}

router.get('/', (req, res) => {
    const headerCountry = req.headers['cf-ipcountry'] || req.headers['x-vercel-ip-country'];
    let country = typeof headerCountry === 'string' && headerCountry !== 'XX' ? headerCountry : null;

    if (!country) {
        const forwarded = req.headers['x-forwarded-for'];
        const rawIp = typeof forwarded === 'string'
            ? forwarded.split(',')[0].trim()
            : (req.ip || req.socket?.remoteAddress || '');
        const cleanIp = rawIp.replace(/^::ffff:/, '');
        if (cleanIp && cleanIp !== '127.0.0.1' && cleanIp !== '::1') {
            const geo = geoip.lookup(cleanIp);
            country = geo?.country || null;
        }
    }

    return res.status(200).json({
        country,
        lang: mapCountryToLang(country)
    });
});

export default router;
