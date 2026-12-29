// POST /api/send-alert { type }
//
// Emails the WedDesigner team when something needs attention (a help
// request, a contact form, a newly published wedding).

import { NextRequest, NextResponse } from "next/server";
import nodemailer from "nodemailer";

const ALERT_TYPES = new Set(["Help Request", "Contact Request", "Wedding Published"]);

export async function POST(req: NextRequest) {
    const body = await req.json().catch(() => ({}));
    const type = ALERT_TYPES.has(body?.type) ? body.type : "Alert";

    if (!process.env.ALERT_EMAIL_USERNAME || !process.env.ALERT_EMAIL_PASSWORD) {
        return NextResponse.json({ success: false, error: "Alerts are not configured." }, { status: 503 });
    }

    const transporter = nodemailer.createTransport({
        service: "gmail",
        auth: { user: process.env.ALERT_EMAIL_USERNAME, pass: process.env.ALERT_EMAIL_PASSWORD },
    });

    try {
        await transporter.sendMail({
            from: '"WedDesigner Alerts" <lts-admin@lambdatechservices.com>',
            to: "lts-admin@lambdatechservices.com",
            subject: `New ${type}`,
            text: `New ${type} recorded, view immediately`,
        });
        return NextResponse.json({ success: true });
    } catch (error) {
        console.error("Alert email failed:", error instanceof Error ? error.message : error);
        return NextResponse.json({ success: false, error: "Could not send the alert." }, { status: 502 });
    }
}
