import express from 'express';
import nodemailer from 'nodemailer';

const router = express.Router();
const TARGET_EMAIL = 'franciscofcch@gmail.com';

function createTransporter() {
    if (process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS) {
        return nodemailer.createTransport({
            host: process.env.SMTP_HOST,
            port: Number(process.env.SMTP_PORT || 587),
            secure: process.env.SMTP_SECURE === 'true',
            auth: {
                user: process.env.SMTP_USER,
                pass: process.env.SMTP_PASS
            }
        });
    }

    if (process.env.GMAIL_USER && process.env.GMAIL_APP_PASSWORD) {
        return nodemailer.createTransport({
            service: 'gmail',
            auth: {
                user: process.env.GMAIL_USER,
                pass: process.env.GMAIL_APP_PASSWORD
            }
        });
    }

    return null;
}

router.post('/', async (req, res) => {
    const name = String(req.body?.name || '').trim();
    const email = String(req.body?.email || '').trim();
    const message = String(req.body?.message || '').trim();

    if (!name || !email || !message) {
        return res.status(400).json({
            success: false,
            message: 'Name, email, and message are required.'
        });
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email)) {
        return res.status(400).json({
            success: false,
            message: 'Please provide a valid email address.'
        });
    }

    const transporter = createTransporter();
    if (!transporter) {
        return res.status(503).json({
            success: false,
            code: 'SMTP_NOT_CONFIGURED',
            message: 'Email service is not configured yet (add GMAIL_USER and GMAIL_APP_PASSWORD to .env).'
        });
    }

    const fromAddress = process.env.SMTP_USER || process.env.GMAIL_USER || TARGET_EMAIL;

    try {
        await transporter.sendMail({
            from: `"Prototype Feedback" <${fromAddress}>`,
            to: TARGET_EMAIL,
            replyTo: email,
            subject: `[Prototype Feedback] from ${name}`,
            text: `Name: ${name}\nEmail: ${email}\n\nMessage:\n${message}`,
            html: `
                <div style="font-family: monospace; background: #060807; color: #facc15; padding: 16px; border: 2px solid #facc15;">
                    <h2 style="margin-top: 0; color: #4ade80;">Prototype User Feedback</h2>
                    <p><strong>Name:</strong> ${name.replace(/</g, '&lt;')}</p>
                    <p><strong>Email:</strong> ${email.replace(/</g, '&lt;')}</p>
                    <hr style="border-color: #1a472a;" />
                    <p style="white-space: pre-wrap; color: #ffffff;">${message.replace(/</g, '&lt;')}</p>
                </div>
            `
        });

        return res.status(200).json({
            success: true,
            message: 'Feedback sent successfully.'
        });
    } catch (error) {
        console.error('Error sending feedback email:', error.message);
        return res.status(500).json({
            success: false,
            message: 'Failed to send feedback email.'
        });
    }
});

export default router;
