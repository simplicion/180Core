'use strict';

import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { developersPrisma as prisma } from '@workspace/db-180core';
import { Msg91OtpService } from '../otp/msg91-otp.service';
import { EmailOtpService } from '../otp/email-otp.service';
import { UsernameService } from '../user/username.service';
import { LocationService } from '../user/location.service';

function getJwtSecret(): string {
    return process.env.JWT_SECRET || process.env.JWT_ACCESS_SECRET || '';
}

function signToken(userOrId: any): string {
    const id = typeof userOrId === 'string' ? userOrId : (userOrId.id || userOrId.sub);
    const email = typeof userOrId === 'object' ? userOrId.email : undefined;
    const role = typeof userOrId === 'object' ? (userOrId.role || 'USER') : 'USER';
    return jwt.sign(
        { id, sub: id, userId: id, email, role },
        getJwtSecret(),
        { expiresIn: process.env.JWT_EXPIRES_IN || '7d' } as jwt.SignOptions
    );
}

function signTempToken(payload: any): string {
    return jwt.sign(
        payload,
        getJwtSecret(),
        { expiresIn: '15m' } as jwt.SignOptions
    );
}

function sanitizeUser(user: any) {
    const displayName = user.name || user.username || '';
    const avatar = user.avatarUrl || user.avatar || user.picture || (displayName ? `https://ui-avatars.com/api/?name=${encodeURIComponent(displayName)}&background=2563eb&color=ffffff&bold=true&size=128` : '');
    return {
        id: user.id,
        name: user.name || '',
        username: user.username || '',
        email: user.email || null,
        phone: user.phone || null,
        avatar: avatar,
        avatarUrl: avatar,
        picture: avatar,
        avatar_url: avatar,
        headline: user.headline || user.tagline || '',
        tagline: user.tagline || user.headline || '',
        bio: user.bio || '',
        languages: user.languages || [],
        gender: user.gender || '',
        address: user.address || '',
        age: user.age || null,
        dob: user.dob ? user.dob.toISOString() : null,
        securityPreferences: user.securityPreferences || {},
        latitude: user.latitude ?? null,
        longitude: user.longitude ?? null,
        city: user.city || '',
        country: user.country || '',
        role: user.role || 'USER',
        isVerified: Boolean(user.isVerified),
        isOnboarded: Boolean(user.isOnboarded),
        isEmailVerified: Boolean(user.isEmailVerified),
        isPhoneVerified: Boolean(user.isPhoneVerified)
    };
}

export class IdentityAuthController {
    /**
     * 1. Universal Login (Email, Phone, or @Username + Password)
     */
    static async login(req: any, res: any) {
        try {
            const { emailOrPhone, password } = req.body;
            if (!emailOrPhone || !password) {
                return res.status(400).json({
                    success: false,
                    error: 'invalid_credentials',
                    message: 'Email/Phone and password are required'
                });
            }

            const cleanInput = String(emailOrPhone).trim();
            const isEmail = cleanInput.includes('@');
            const cleanUsername = cleanInput.replace(/^@/, '');
            const digits = cleanInput.replace(/[^\d]/g, '');

            const phoneConditions: any[] = [{ phone: cleanInput }];
            if (digits.length >= 10) {
                const { e164, national, msg91Mobile } = Msg91OtpService.normalizePhone(digits);
                phoneConditions.push(
                    { phone: e164 },
                    { phone: national },
                    { phone: msg91Mobile },
                    { phone: `+${national}` }
                );
            }

            const user = await prisma.user.findFirst({
                where: isEmail
                    ? {
                        OR: [
                            { email: { equals: cleanInput, mode: 'insensitive' } },
                            { username: { equals: cleanUsername, mode: 'insensitive' } }
                        ]
                    }
                    : {
                        OR: [
                            ...phoneConditions,
                            { username: { equals: cleanUsername, mode: 'insensitive' } },
                            { email: { equals: cleanInput, mode: 'insensitive' } }
                        ]
                    }
            });

            if (!user) {
                // Check if this credential was deleted due to suspicious activity
                try {
                    const cleanLower = cleanInput.toLowerCase();
                    const cleanUserLower = cleanUsername.toLowerCase();
                    const lastDigits = digits.length >= 10 ? digits.slice(-10) : '';

                    const terminationLogs = await prisma.adminAuditLog.findMany({
                        where: { action: 'DELETE_USER_SUSPICIOUS' },
                        orderBy: { createdAt: 'desc' },
                        take: 100
                    });

                    const matchedLog = terminationLogs.find((log: any) => {
                        const d = (log.details as any) || {};
                        const email = String(d.email || '').toLowerCase();
                        const username = String(d.username || '').toLowerCase();
                        const phone = String(d.phone || '').replace(/[^\d]/g, '');

                        if (email && email === cleanLower) return true;
                        if (username && username === cleanUserLower) return true;
                        if (lastDigits && phone && phone.endsWith(lastDigits)) return true;
                        return false;
                    });

                    if (matchedLog) {
                        const reason = (matchedLog.details as any)?.reason || 'Automated security monitoring detected suspicious activity violating platform integrity.';
                        return res.status(403).json({
                            success: false,
                            error: 'account_terminated_suspicious_activity',
                            message: `Your account was deleted because we detected suspicious activity. (${reason})`
                        });
                    }
                } catch (_) {}

                return res.status(401).json({
                    success: false,
                    error: 'user_not_found',
                    message: 'No account found with this credential'
                });
            }

            const passwordToCompare = user.passwordHash || (user as any).password || '';
            const isMatch = await bcrypt.compare(password, passwordToCompare);

            if (!isMatch) {
                return res.status(401).json({
                    success: false,
                    error: 'invalid_password',
                    message: 'Invalid password. Please try again or reset it.'
                });
            }

            const token = signToken(user.id);

            return res.json({
                success: true,
                token,
                user: sanitizeUser(user),
                isOnboarded: Boolean(user.isOnboarded)
            });
        } catch (err: any) {
            console.error('[IdentityAuthController] login error:', err);
            return res.status(500).json({ success: false, error: 'server_error', message: err.message });
        }
    }

    /**
     * 2. Sign Up - Step 1: Initiate & Send OTP
     */
    static async initiateSignup(req: any, res: any) {
        try {
            const rawName = req.body.name || '180 User';
            const rawContact = req.body.emailOrPhone || req.body.email || req.body.phone || req.body.credential;
            if (!rawContact) {
                return res.status(400).json({
                    success: false,
                    error: 'missing_fields',
                    message: 'Email or Phone number is required'
                });
            }

            const cleanName = String(rawName).trim();
            const cleanInput = String(rawContact).trim();
            const isEmail = cleanInput.includes('@');

            if (!isEmail) {
                return res.status(400).json({
                    success: false,
                    error: 'phone_verification_unavailable',
                    message: 'Mobile number verification is currently unavailable. Please sign up using your email address or Google.'
                });
            }

            const digits = cleanInput.replace(/[^\d]/g, '');

            // Check if credential was terminated due to suspicious activity
            try {
                const cleanLower = cleanInput.toLowerCase();

                const terminationLogs = await prisma.adminAuditLog.findMany({
                    where: { action: 'DELETE_USER_SUSPICIOUS' },
                    orderBy: { createdAt: 'desc' },
                    take: 100
                });

                const matchedLog = terminationLogs.find((log: any) => {
                    const d = (log.details as any) || {};
                    const email = String(d.email || '').toLowerCase();
                    return email && email === cleanLower;
                });

                if (matchedLog) {
                    const reason = (matchedLog.details as any)?.reason || 'Automated security monitoring detected suspicious activity violating platform integrity.';
                    return res.status(403).json({
                        success: false,
                        error: 'account_terminated_suspicious_activity',
                        message: `Your account was deleted because we detected suspicious activity. (${reason})`
                    });
                }
            } catch (_) {}

            // Verify email not already registered
            const existing = await prisma.user.findFirst({
                where: { email: { equals: cleanInput, mode: 'insensitive' } }
            });
            if (existing && existing.passwordHash) {
                return res.status(409).json({
                    success: false,
                    error: 'email_taken',
                    message: 'An account with this email already exists. Please sign in.'
                });
            }

            // Generate 6-digit OTP
            const otpCode = Math.floor(100000 + Math.random() * 900000).toString();
            const otpExpiresAt = new Date(Date.now() + 10 * 60 * 1000); // 10 minutes

            const phoneMeta = !isEmail ? Msg91OtpService.normalizePhone(cleanInput) : null;
            const identifier = isEmail ? cleanInput.toLowerCase() : (phoneMeta?.e164 || digits);

            // Upsert in OtpVerification
            const otpRecord = await prisma.otpVerification.create({
                data: {
                    identifier,
                    type: isEmail ? 'EMAIL' : 'WHATSAPP',
                    code: otpCode,
                    expiresAt: otpExpiresAt,
                    verified: false
                }
            });

            // Dispatch via Email SMTP or MSG91 WhatsApp Outbound
            if (isEmail) {
                const emailResult = await EmailOtpService.sendSignupOtp(cleanInput, otpCode);
                if (!emailResult.success) {
                    console.error('[IdentityAuthController] Email OTP dispatch failed:', emailResult.message);
                    if (process.env.NODE_ENV === 'production') {
                        await prisma.otpVerification.delete({ where: { id: otpRecord.id } }).catch(() => {});
                    }
                    return res.status(500).json({
                        success: false,
                        error: 'email_dispatch_failed',
                        message: `Failed to deliver verification code to ${cleanInput}. ${emailResult.message}`,
                        ...(process.env.NODE_ENV !== 'production' ? { devOtp: otpCode } : {})
                    });
                }
            } else {
                try {
                    await Msg91OtpService.sendWhatsAppOtp(phoneMeta?.e164 || digits, otpCode);
                } catch (smsErr: any) {
                    console.warn('[IdentityAuthController] Msg91 dispatch note:', smsErr.message);
                }
            }

            const tempToken = signTempToken({
                identifier,
                name: cleanName,
                isEmail,
                step: 'otp'
            });

            const displayTarget = isEmail
                ? cleanInput
                : (phoneMeta ? `${phoneMeta.e164.slice(0, 3)} ${phoneMeta.national}` : `+91 ${digits.slice(-10)}`);

            return res.json({
                success: true,
                channel: isEmail ? 'email' : 'whatsapp',
                identifier,
                tempToken,
                message: isEmail
                    ? `Verification code sent to ${cleanInput}`
                    : `WhatsApp verification code dispatched to ${displayTarget}`,
                devOtp: process.env.NODE_ENV !== 'production' ? otpCode : undefined
            });
        } catch (err: any) {
            console.error('[IdentityAuthController] initiateSignup error:', err);
            return res.status(500).json({ success: false, error: 'server_error', message: err.message });
        }
    }

    /**
     * 3. Sign Up - Step 2: Verify OTP
     */
    static async verifySignupOtp(req: any, res: any) {
        try {
            let { emailOrPhone, otp, tempToken } = req.body;
            if (!emailOrPhone && tempToken) {
                try {
                    const decoded: any = jwt.verify(tempToken, getJwtSecret());
                    if (decoded && decoded.identifier) {
                        emailOrPhone = decoded.identifier;
                    }
                } catch (_) {}
            }
            emailOrPhone = emailOrPhone || req.body.credential || req.body.email;
            if (!emailOrPhone || !otp) {
                return res.status(400).json({
                    success: false,
                    error: 'missing_fields',
                    message: 'Email/Phone and OTP code are required'
                });
            }

            const cleanInput = String(emailOrPhone).trim();
            const isEmail = cleanInput.includes('@');
            const cleanOtp = String(otp).trim();
            const digits = cleanInput.replace(/[^\d]/g, '');
            const phoneMeta = !isEmail ? Msg91OtpService.normalizePhone(cleanInput) : null;
            const identifier = isEmail ? cleanInput.toLowerCase() : digits;

            const phoneVariants = isEmail
                ? [identifier]
                : Array.from(new Set([
                    identifier,
                    cleanInput,
                    phoneMeta?.e164,
                    phoneMeta?.national,
                    phoneMeta?.msg91Mobile,
                    digits.slice(-10),
                    `+91${digits.slice(-10)}`,
                    `+${digits}`
                ].filter(Boolean))) as string[];

            // Check database OTP
            let isValid = false;
            const record = await prisma.otpVerification.findFirst({
                where: {
                    identifier: { in: phoneVariants },
                    code: cleanOtp,
                    verified: false,
                    expiresAt: { gt: new Date() }
                },
                orderBy: { createdAt: 'desc' }
            });

            if (record) {
                isValid = true;
                await prisma.otpVerification.update({
                    where: { id: record.id },
                    data: { verified: true }
                });
            } else if (!isEmail && digits.length >= 10) {
                // Secondary check via Msg91 for WhatsApp
                const verifyRes = await Msg91OtpService.verifyWhatsAppOtp(cleanInput, cleanOtp);
                if (verifyRes.valid) {
                    isValid = true;
                }
            }

            // Fallback for dev environment
            if (!isValid && process.env.NODE_ENV !== 'production' && cleanOtp === '123456') {
                isValid = true;
            }

            if (!isValid) {
                return res.status(400).json({
                    success: false,
                    error: 'invalid_otp',
                    message: 'Invalid or expired verification code'
                });
            }

            const verifiedTempToken = signTempToken({
                identifier,
                isEmail,
                verified: true
            });

            return res.json({
                success: true,
                tempToken: verifiedTempToken,
                identifier,
                isEmail,
                message: 'Contact verified successfully'
            });
        } catch (err: any) {
            console.error('[IdentityAuthController] verifySignupOtp error:', err);
            return res.status(500).json({ success: false, error: 'server_error', message: err.message });
        }
    }

    /**
     * 4. Sign Up - Step 3: Set Password & Create User Account
     */
    static async setPassword(req: any, res: any) {
        try {
            let { name, emailOrPhone, password, tempToken } = req.body;
            if (!password || password.length < 6) {
                return res.status(400).json({
                    success: false,
                    error: 'weak_password',
                    message: 'Password must be at least 6 characters long'
                });
            }

            let verifiedIdentifier = emailOrPhone || req.body.credential || req.body.email;
            let isEmail = Boolean(verifiedIdentifier && String(verifiedIdentifier).includes('@'));
            let userName = name;

            if (tempToken) {
                try {
                    const decoded: any = jwt.verify(tempToken, getJwtSecret());
                    if (decoded) {
                        if (!verifiedIdentifier && decoded.identifier) {
                            verifiedIdentifier = decoded.identifier;
                            isEmail = decoded.isEmail ?? String(verifiedIdentifier).includes('@');
                        }
                        if (!userName && decoded.name) {
                            userName = decoded.name;
                        }
                    }
                } catch (_) {}
            }

            if (!verifiedIdentifier) {
                return res.status(400).json({
                    success: false,
                    error: 'missing_identifier',
                    message: 'Email, phone number, or verification token is required'
                });
            }

            const cleanName = String(name || '180 User').trim();
            const salt = await bcrypt.genSalt(10);
            const passwordHash = await bcrypt.hash(password, salt);

            // Generate unique username
            const username = await UsernameService.generateUniqueUsername(cleanName);

            let cleanEmail: string | null = null;
            let cleanPhone: string | null = null;

            if (isEmail) {
                cleanEmail = String(verifiedIdentifier).toLowerCase().trim();
            } else {
                const digits = String(verifiedIdentifier).replace(/[^\d]/g, '');
                const { e164 } = Msg91OtpService.normalizePhone(digits);
                cleanPhone = e164;
            }

            // Find or create User
            let user = await prisma.user.findFirst({
                where: isEmail ? { email: cleanEmail } : { phone: cleanPhone }
            });

            if (user) {
                user = await prisma.user.update({
                    where: { id: user.id },
                    data: {
                        name: cleanName,
                        passwordHash,
                        isEmailVerified: isEmail ? true : user.isEmailVerified,
                        isPhoneVerified: !isEmail ? true : user.isPhoneVerified,
                        isVerified: true
                    }
                });
            } else {
                user = await prisma.user.create({
                    data: {
                        name: cleanName,
                        email: cleanEmail,
                        phone: cleanPhone,
                        username,
                        passwordHash,
                        isEmailVerified: isEmail,
                        isPhoneVerified: !isEmail,
                        isVerified: true,
                        isOnboarded: false,
                        role: 'USER',
                        avatarUrl: `https://api.dicebear.com/7.x/bottts/svg?seed=${username}`
                    }
                });
            }

            const token = signToken(user.id);

            return res.status(201).json({
                success: true,
                token,
                user: sanitizeUser(user),
                isOnboarded: false,
                nextStep: 'onboarding'
            });
        } catch (err: any) {
            console.error('[IdentityAuthController] setPassword error:', err);
            return res.status(500).json({ success: false, error: 'server_error', message: err.message });
        }
    }

    /**
     * 5. Sign Up - Step 4: Complete Onboarding Profile
     */
    static async completeOnboarding(req: any, res: any) {
        try {
            // Support user ID from Authorization header or req.body
            let userId = req.user?.id;
            const authHeader = req.headers?.authorization;
            if (!userId && authHeader && authHeader.startsWith('Bearer ')) {
                try {
                    const decoded: any = jwt.verify(authHeader.split(' ')[1], getJwtSecret());
                    userId = decoded?.id;
                } catch (e) {}
            }
            if (!userId && req.body.userId) {
                userId = req.body.userId;
            }

            if (!userId) {
                return res.status(401).json({
                    success: false,
                    error: 'unauthorized',
                    message: 'Authentication token required to complete onboarding'
                });
            }

            const existingUser = await prisma.user.findUnique({
                where: { id: userId }
            });

            if (!existingUser) {
                return res.status(404).json({
                    success: false,
                    error: 'user_not_found',
                    message: 'User account not found'
                });
            }

            const {
                name,
                username,
                avatarUrl,
                age,
                dob,
                bio,
                gender,
                address,
                securityPreferences,
                headline,
                tagline,
                languages,
                latitude,
                longitude,
                city,
                country,
                secondaryPhone,
                secondaryEmail
            } = req.body;

            // Handle username update if provided and different
            let finalUsername = existingUser.username;
            if (username && username.trim() !== existingUser.username) {
                const cleanUser = UsernameService.normalizeUsername(username);
                const check = await UsernameService.checkAvailability(cleanUser, existingUser.id);
                if (check.available) {
                    finalUsername = cleanUser;
                }
            }

            // Resolve location if coordinates given
            let finalCity = city || existingUser.city || '';
            let finalCountry = country || existingUser.country || '';
            const latNum = latitude !== undefined && latitude !== null ? Number(latitude) : existingUser.latitude;
            const lngNum = longitude !== undefined && longitude !== null ? Number(longitude) : existingUser.longitude;

            if (latNum !== null && lngNum !== null && (!finalCity || !finalCountry)) {
                try {
                    const loc = await LocationService.resolveCoordinates(latNum, lngNum);
                    finalCity = finalCity || loc.city;
                    finalCountry = finalCountry || loc.country;
                } catch (e) {}
            }

            // Secondary contact handling
            let finalPhone = existingUser.phone;
            let finalEmail = existingUser.email;

            if (!finalPhone && secondaryPhone) {
                const digits = String(secondaryPhone).replace(/[^\d]/g, '');
                if (digits.length >= 10) {
                    const { e164 } = Msg91OtpService.normalizePhone(digits);
                    const conflictUser = await prisma.user.findFirst({
                        where: {
                            phone: e164,
                            id: { not: userId }
                        }
                    });

                    if (conflictUser) {
                        if (!conflictUser.passwordHash && !conflictUser.isOnboarded) {
                            await prisma.user.update({
                                where: { id: conflictUser.id },
                                data: { phone: null }
                            });
                            finalPhone = e164;
                        } else {
                            return res.status(409).json({
                                success: false,
                                error: 'phone_in_use',
                                message: 'This mobile phone number is already registered with another account.'
                            });
                        }
                    } else {
                        finalPhone = e164;
                    }
                }
            }

            if (!finalEmail && secondaryEmail && String(secondaryEmail).includes('@')) {
                const cleanEmail = String(secondaryEmail).toLowerCase().trim();
                const conflictUser = await prisma.user.findFirst({
                    where: {
                        email: { equals: cleanEmail, mode: 'insensitive' },
                        id: { not: userId }
                    }
                });

                if (conflictUser) {
                    if (!conflictUser.passwordHash && !conflictUser.isOnboarded) {
                        await prisma.user.update({
                            where: { id: conflictUser.id },
                            data: { email: null }
                        });
                        finalEmail = cleanEmail;
                    } else {
                        return res.status(409).json({
                            success: false,
                            error: 'email_in_use',
                            message: 'This email address is already registered with another account.'
                        });
                    }
                } else {
                    finalEmail = cleanEmail;
                }
            }

            const updatedUser: any = await (prisma.user as any).update({
                where: { id: userId },
                data: {
                    name: name && String(name).trim() ? String(name).trim() : (existingUser as any).name,
                    username: finalUsername,
                    avatarUrl: avatarUrl || (existingUser as any).avatarUrl || '',
                    age: age ? Number(age) : (existingUser as any).age,
                    dob: dob ? new Date(dob) : (existingUser as any).dob,
                    bio: bio !== undefined ? String(bio).trim() : ((existingUser as any).bio || ''),
                    gender: gender !== undefined ? String(gender).trim() : ((existingUser as any).gender || ''),
                    address: address !== undefined ? String(address).trim() : ((existingUser as any).address || ''),
                    securityPreferences: securityPreferences !== undefined ? securityPreferences : ((existingUser as any).securityPreferences || {}),
                    headline: headline !== undefined ? String(headline).trim() : ((tagline !== undefined ? String(tagline).trim() : (existingUser as any).headline) || ''),
                    tagline: tagline !== undefined ? String(tagline).trim() : ((headline !== undefined ? String(headline).trim() : (existingUser as any).tagline) || ''),
                    languages: Array.isArray(languages) ? languages : ((existingUser as any).languages || []),
                    latitude: latNum,
                    longitude: lngNum,
                    city: finalCity,
                    country: finalCountry,
                    phone: finalPhone,
                    email: finalEmail,
                    isOnboarded: true
                } as any
            });

            const token = signToken(updatedUser.id);

            return res.json({
                success: true,
                message: 'Onboarding completed successfully',
                token,
                user: sanitizeUser(updatedUser),
                isOnboarded: true
            });
        } catch (err: any) {
            console.error('[IdentityAuthController] completeOnboarding error:', err);
            if (err.code === 'P2002') {
                const target = Array.isArray(err.meta?.target) ? err.meta.target.join(', ') : (err.meta?.target || 'field');
                return res.status(409).json({
                    success: false,
                    error: 'duplicate_credential',
                    message: `An account already exists with this ${target}. Please use a different value.`
                });
            }
            return res.status(500).json({ success: false, error: 'server_error', message: err.message });
        }
    }

    /**
     * 6. Google Continuation / Direct Google SSO
     */
    static async googleContinue(req: any, res: any) {
        try {
            const {
                tokenId,
                accessToken,
                password,
                email: manualEmail,
                name: manualName,
                avatar: manualAvatar,
                googleId: manualGoogleId
            } = req.body;

            let googleEmail = manualEmail;
            let googleName = manualName;
            let googleAvatar = manualAvatar;
            let googleSub = manualGoogleId;

            // Decode Google ID Token if present
            if (tokenId) {
                try {
                    const decoded: any = jwt.decode(tokenId);
                    if (decoded) {
                        googleEmail = decoded.email || googleEmail;
                        googleName = decoded.name || googleName;
                        googleAvatar = decoded.picture || googleAvatar;
                        googleSub = decoded.sub || googleSub;
                    }
                } catch (e) {}
            }

            // Fetch Google Userinfo if accessToken is provided
            if (accessToken && !googleEmail) {
                try {
                    const gRes = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
                        headers: { Authorization: `Bearer ${accessToken}` }
                    });
                    if (gRes.ok) {
                        const gData: any = await gRes.json();
                        googleEmail = gData.email || googleEmail;
                        googleName = gData.name || googleName;
                        googleAvatar = gData.picture || googleAvatar;
                        googleSub = gData.sub || googleSub;
                    }
                } catch (e) {}
            }

            if (!googleEmail) {
                return res.status(400).json({
                    success: false,
                    error: 'missing_email',
                    message: 'Google account email could not be resolved'
                });
            }

            const cleanEmail = String(googleEmail).toLowerCase().trim();

            // Hash password if submitted
            let hashedPassword: string | null = null;
            if (password && password.length >= 6) {
                const salt = await bcrypt.genSalt(10);
                hashedPassword = await bcrypt.hash(password, salt);
            }

            // Find existing user by email or googleId
            const existingUser = await prisma.user.findFirst({
                where: {
                    OR: [
                        { email: { equals: cleanEmail, mode: 'insensitive' } },
                        ...(googleSub ? [{ googleId: googleSub }] : [])
                    ]
                }
            });

            let user;
            if (existingUser) {
                user = await prisma.user.update({
                    where: { id: existingUser.id },
                    data: {
                        name: existingUser.name || googleName || 'Google User',
                        avatarUrl: existingUser.avatarUrl || googleAvatar || '',
                        googleId: googleSub || existingUser.googleId,
                        isEmailVerified: true,
                        isVerified: true,
                        ...(hashedPassword ? { passwordHash: hashedPassword } : {})
                    }
                });
            } else {
                const uniqueUsername = await UsernameService.generateUniqueUsername(googleName || cleanEmail.split('@')[0]);
                user = await prisma.user.create({
                    data: {
                        name: googleName || 'Google User',
                        email: cleanEmail,
                        username: uniqueUsername,
                        avatarUrl: googleAvatar || `https://api.dicebear.com/7.x/bottts/svg?seed=${uniqueUsername}`,
                        googleId: googleSub || null,
                        passwordHash: hashedPassword || null,
                        isEmailVerified: true,
                        isVerified: true,
                        isOnboarded: false,
                        role: 'USER'
                    }
                });
            }

            const token = signToken(user.id);

            // User requirement: If new or no password set, prompt to set password -> then onboarding
            const requiresPassword = !user.passwordHash;

            return res.json({
                success: true,
                token,
                user: sanitizeUser(user),
                isOnboarded: Boolean(user.isOnboarded),
                requiresPassword,
                nextStep: requiresPassword ? 'password' : (user.isOnboarded ? 'done' : 'onboarding')
            });
        } catch (err: any) {
            console.error('[IdentityAuthController] googleContinue error:', err);
            return res.status(500).json({ success: false, error: 'server_error', message: err.message });
        }
    }

    /**
     * Public Google OAuth Client Configuration Endpoint
     */
    static async getGoogleConfig(req: any, res: any) {
        const clientId =
            process.env.GOOGLE_CLIENT_ID ||
            process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID ||
            '';
        return res.json({
            success: true,
            clientId
        });
    }

    /**
     * Public LinkedIn OAuth Client Configuration Endpoint
     */
    static async getLinkedInConfig(req: any, res: any) {
        const clientId =
            process.env.LINKEDIN_CLIENT_ID ||
            process.env.NEXT_PUBLIC_LINKEDIN_CLIENT_ID ||
            '';
        return res.json({
            success: true,
            clientId
        });
    }

    /**
     * LinkedIn OpenID Connect Sign-In / Sign-Up
     * Accepts { code, redirectUri } or { accessToken }
     */
    static async linkedinContinue(req: any, res: any) {
        try {
            const { code, redirectUri, accessToken, password } = req.body;

            let resolvedAccessToken = accessToken;
            let linkedinEmail = '';
            let linkedinName = '';
            let linkedinAvatar = '';
            let linkedinSub = '';

            // If authorization code provided, exchange for token with LinkedIn OAuth
            if (code) {
                const clientId = process.env.LINKEDIN_CLIENT_ID || process.env.NEXT_PUBLIC_LINKEDIN_CLIENT_ID;
                const clientSecret = process.env.LINKEDIN_CLIENT_SECRET;

                if (!clientId || !clientSecret) {
                    return res.status(500).json({
                        success: false,
                        error: 'config_error',
                        message: 'LinkedIn OAuth credentials not configured on server'
                    });
                }

                const tokenParams = new URLSearchParams({
                    grant_type: 'authorization_code',
                    code,
                    redirect_uri: redirectUri || 'http://localhost:3009/auth/linkedin/callback',
                    client_id: clientId,
                    client_secret: clientSecret
                });

                const tokenRes = await fetch('https://www.linkedin.com/oauth/v2/accessToken', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
                    body: tokenParams.toString()
                });

                if (!tokenRes.ok) {
                    const errData: any = await tokenRes.json().catch(() => ({}));
                    return res.status(400).json({
                        success: false,
                        error: 'token_exchange_failed',
                        message: errData.error_description || 'Failed to exchange LinkedIn authorization code'
                    });
                }

                const tokenData: any = await tokenRes.json();
                resolvedAccessToken = tokenData.access_token;
            }

            if (!resolvedAccessToken) {
                return res.status(400).json({
                    success: false,
                    error: 'missing_token',
                    message: 'LinkedIn authorization code or access token is required'
                });
            }

            // Fetch userinfo from LinkedIn OpenID Connect endpoint
            const userinfoRes = await fetch('https://api.linkedin.com/v2/userinfo', {
                headers: { Authorization: `Bearer ${resolvedAccessToken}` }
            });

            if (!userinfoRes.ok) {
                return res.status(400).json({
                    success: false,
                    error: 'userinfo_failed',
                    message: 'Failed to retrieve profile from LinkedIn OpenID Connect'
                });
            }

            const profile: any = await userinfoRes.json();
            linkedinEmail = profile.email || '';
            linkedinName = profile.name || `${profile.given_name || ''} ${profile.family_name || ''}`.trim() || 'LinkedIn Member';
            linkedinAvatar = profile.picture || '';
            linkedinSub = profile.sub || '';

            if (!linkedinEmail) {
                return res.status(400).json({
                    success: false,
                    error: 'missing_email',
                    message: 'LinkedIn account email could not be resolved'
                });
            }

            const cleanEmail = String(linkedinEmail).toLowerCase().trim();

            let hashedPassword: string | null = null;
            if (password && password.length >= 6) {
                const salt = await bcrypt.genSalt(10);
                hashedPassword = await bcrypt.hash(password, salt);
            }

            // Find existing user by email
            const existingUser = await prisma.user.findFirst({
                where: { email: { equals: cleanEmail, mode: 'insensitive' } }
            });

            let user;
            if (existingUser) {
                const currentSec = (existingUser.securityPreferences as any) || {};
                user = await prisma.user.update({
                    where: { id: existingUser.id },
                    data: {
                        name: existingUser.name || linkedinName,
                        avatarUrl: existingUser.avatarUrl || linkedinAvatar || '',
                        securityPreferences: {
                            ...currentSec,
                            linkedinId: linkedinSub || currentSec.linkedinId
                        },
                        isEmailVerified: true,
                        isVerified: true,
                        ...(hashedPassword ? { passwordHash: hashedPassword } : {})
                    }
                });
            } else {
                const uniqueUsername = await UsernameService.generateUniqueUsername(linkedinName || cleanEmail.split('@')[0]);
                user = await prisma.user.create({
                    data: {
                        name: linkedinName,
                        email: cleanEmail,
                        username: uniqueUsername,
                        avatarUrl: linkedinAvatar || `https://api.dicebear.com/7.x/bottts/svg?seed=${uniqueUsername}`,
                        securityPreferences: {
                            linkedinId: linkedinSub
                        },
                        passwordHash: hashedPassword || null,
                        isEmailVerified: true,
                        isVerified: true,
                        isOnboarded: false,
                        role: 'USER'
                    }
                });
            }

            const token = signToken(user.id);
            const requiresPassword = !user.passwordHash;

            return res.json({
                success: true,
                token,
                user: sanitizeUser(user),
                isOnboarded: Boolean(user.isOnboarded),
                requiresPassword,
                nextStep: requiresPassword ? 'password' : (user.isOnboarded ? 'done' : 'onboarding')
            });
        } catch (err: any) {
            console.error('[IdentityAuthController] linkedinContinue error:', err);
            return res.status(500).json({ success: false, error: 'server_error', message: err.message });
        }
    }

    /**
     * Public GitHub OAuth Client Configuration Endpoint
     */
    static async getGitHubConfig(req: any, res: any) {
        const clientId =
            process.env.GITHUB_CLIENT_ID ||
            process.env.NEXT_PUBLIC_GITHUB_CLIENT_ID ||
            '';
        return res.json({
            success: true,
            clientId
        });
    }

    /**
     * GitHub OAuth Sign-In / Sign-Up
     * Accepts { code, redirectUri } or { accessToken }
     */
    static async githubContinue(req: any, res: any) {
        try {
            const { code, redirectUri, accessToken, password } = req.body;

            let resolvedAccessToken = accessToken;
            let githubEmail = '';
            let githubName = '';
            let githubAvatar = '';
            let githubSub = '';
            let githubLogin = '';

            // If authorization code provided, exchange for token with GitHub OAuth
            if (code) {
                const clientId = process.env.GITHUB_CLIENT_ID || process.env.NEXT_PUBLIC_GITHUB_CLIENT_ID;
                const clientSecret = process.env.GITHUB_CLIENT_SECRET;

                if (!clientId || !clientSecret) {
                    return res.status(500).json({
                        success: false,
                        error: 'config_error',
                        message: 'GitHub OAuth credentials not configured on server'
                    });
                }

                const tokenRes = await fetch('https://github.com/login/oauth/access_token', {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        Accept: 'application/json'
                    },
                    body: JSON.stringify({
                        client_id: clientId,
                        client_secret: clientSecret,
                        code,
                        redirect_uri: redirectUri || 'http://localhost:3009/auth/github/callback'
                    })
                });

                if (!tokenRes.ok) {
                    const errData: any = await tokenRes.json().catch(() => ({}));
                    return res.status(400).json({
                        success: false,
                        error: 'token_exchange_failed',
                        message: errData.error_description || 'Failed to exchange GitHub authorization code'
                    });
                }

                const tokenData: any = await tokenRes.json();
                if (tokenData.error) {
                    return res.status(400).json({
                        success: false,
                        error: tokenData.error,
                        message: tokenData.error_description || 'GitHub authorization token request failed'
                    });
                }
                resolvedAccessToken = tokenData.access_token;
            }

            if (!resolvedAccessToken) {
                return res.status(400).json({
                    success: false,
                    error: 'missing_token',
                    message: 'GitHub authorization code or access token is required'
                });
            }

            // Fetch user profile from GitHub API
            const userRes = await fetch('https://api.github.com/user', {
                headers: {
                    Authorization: `Bearer ${resolvedAccessToken}`,
                    'User-Agent': '180Core-Identity-Provider'
                }
            });

            if (!userRes.ok) {
                return res.status(400).json({
                    success: false,
                    error: 'userinfo_failed',
                    message: 'Failed to retrieve profile from GitHub'
                });
            }

            const profile: any = await userRes.json();
            githubLogin = profile.login || '';
            githubName = profile.name || profile.login || 'GitHub User';
            githubAvatar = profile.avatar_url || '';
            githubSub = String(profile.id || '');
            githubEmail = profile.email || '';

            // If email is private on GitHub, fetch verified emails
            if (!githubEmail) {
                try {
                    const emailsRes = await fetch('https://api.github.com/user/emails', {
                        headers: {
                            Authorization: `Bearer ${resolvedAccessToken}`,
                            'User-Agent': '180Core-Identity-Provider'
                        }
                    });
                    if (emailsRes.ok) {
                        const rawEmails: any = await emailsRes.json();
                        const emails: any[] = Array.isArray(rawEmails) ? rawEmails : [];
                        const primaryEmail = emails.find((e: any) => e.primary && e.verified) || emails.find((e: any) => e.verified) || emails[0];
                        if (primaryEmail?.email) {
                            githubEmail = primaryEmail.email;
                        }
                    }
                } catch (e) {
                    console.warn('[IdentityAuthController] GitHub emails fetch error:', e);
                }
            }

            // Fallback for GitHub accounts with strictly private no-reply email
            if (!githubEmail && githubLogin) {
                githubEmail = `${githubLogin}@users.noreply.github.com`;
            }

            if (!githubEmail) {
                return res.status(400).json({
                    success: false,
                    error: 'missing_email',
                    message: 'GitHub account email could not be resolved'
                });
            }

            const cleanEmail = String(githubEmail).toLowerCase().trim();

            let hashedPassword: string | null = null;
            if (password && password.length >= 6) {
                const salt = await bcrypt.genSalt(10);
                hashedPassword = await bcrypt.hash(password, salt);
            }

            // Find existing user by email
            const existingUser = await prisma.user.findFirst({
                where: { email: { equals: cleanEmail, mode: 'insensitive' } }
            });

            let user;
            if (existingUser) {
                const currentSec = (existingUser.securityPreferences as any) || {};
                user = await prisma.user.update({
                    where: { id: existingUser.id },
                    data: {
                        name: existingUser.name || githubName,
                        avatarUrl: existingUser.avatarUrl || githubAvatar || '',
                        securityPreferences: {
                            ...currentSec,
                            githubId: githubSub || currentSec.githubId
                        },
                        isEmailVerified: true,
                        isVerified: true,
                        ...(hashedPassword ? { passwordHash: hashedPassword } : {})
                    }
                });
            } else {
                const uniqueUsername = await UsernameService.generateUniqueUsername(githubLogin || githubName || cleanEmail.split('@')[0]);
                user = await prisma.user.create({
                    data: {
                        name: githubName,
                        email: cleanEmail,
                        username: uniqueUsername,
                        avatarUrl: githubAvatar || `https://api.dicebear.com/7.x/bottts/svg?seed=${uniqueUsername}`,
                        securityPreferences: {
                            githubId: githubSub
                        },
                        passwordHash: hashedPassword || null,
                        isEmailVerified: true,
                        isVerified: true,
                        isOnboarded: false,
                        role: 'USER'
                    }
                });
            }

            const token = signToken(user.id);
            const requiresPassword = !user.passwordHash;

            return res.json({
                success: true,
                token,
                user: sanitizeUser(user),
                isOnboarded: Boolean(user.isOnboarded),
                requiresPassword,
                nextStep: requiresPassword ? 'password' : (user.isOnboarded ? 'done' : 'onboarding')
            });
        } catch (err: any) {
            console.error('[IdentityAuthController] githubContinue error:', err);
            return res.status(500).json({ success: false, error: 'server_error', message: err.message });
        }
    }

    /**
     * 7. Legacy / Direct Register Endpoint (Full Single Step)
     */
    static async register(req: any, res: any) {
        try {
            const { name, email, phone, password, username, headline, age } = req.body;

            if (!name || (!email && !phone) || !password) {
                return res.status(400).json({
                    success: false,
                    error: 'missing_fields',
                    message: 'Full name, email/phone, and password are required'
                });
            }

            const cleanName = String(name).trim();
            const cleanEmail = email ? String(email).trim().toLowerCase() : null;
            const cleanPhone = phone ? String(phone).trim() : null;

            if (cleanEmail) {
                const existing = await prisma.user.findFirst({
                    where: { email: { equals: cleanEmail, mode: 'insensitive' } }
                });
                if (existing) {
                    return res.status(409).json({ success: false, error: 'email_taken', message: 'Email already registered' });
                }
            }

            if (cleanPhone) {
                const existing = await prisma.user.findFirst({
                    where: { phone: cleanPhone }
                });
                if (existing) {
                    return res.status(409).json({ success: false, error: 'phone_taken', message: 'Phone already registered' });
                }
            }

            let finalUsername = username ? UsernameService.normalizeUsername(username) : '';
            if (!finalUsername || finalUsername.length < 3) {
                finalUsername = await UsernameService.generateUniqueUsername(cleanName);
            }

            const salt = await bcrypt.genSalt(10);
            const passwordHash = await bcrypt.hash(password, salt);

            const user = await prisma.user.create({
                data: {
                    name: cleanName,
                    email: cleanEmail,
                    phone: cleanPhone,
                    username: finalUsername,
                    passwordHash,
                    headline: headline || '',
                    age: age ? Number(age) : null,
                    avatarUrl: `https://api.dicebear.com/7.x/bottts/svg?seed=${finalUsername}`,
                    isEmailVerified: Boolean(cleanEmail),
                    isPhoneVerified: Boolean(cleanPhone),
                    isVerified: true,
                    isOnboarded: false,
                    role: 'USER'
                }
            });

            const token = signToken(user.id);

            return res.status(201).json({
                success: true,
                token,
                user: sanitizeUser(user),
                isOnboarded: false
            });
        } catch (err: any) {
            console.error('[IdentityAuthController] register error:', err);
            return res.status(500).json({ success: false, error: 'server_error', message: err.message });
        }
    }

    /**
     * 8. Forgot Password - OTP Dispatch
     */
    static async forgotPassword(req: any, res: any) {
        try {
            const rawInput = req.body.emailOrPhone || req.body.credential || req.body.email || req.body.phone;
            if (!rawInput) {
                return res.status(400).json({ success: false, error: 'missing_field', message: 'Email address, username, or phone number is required' });
            }

            const cleanInput = String(rawInput).trim();
            const phoneMeta = Msg91OtpService.normalizePhone(cleanInput);

            // Flexible sovereign identity resolution: Email, Username, or Phone number
            const user = await prisma.user.findFirst({
                where: {
                    OR: [
                        { email: { equals: cleanInput, mode: 'insensitive' } },
                        { username: { equals: cleanInput, mode: 'insensitive' } },
                        ...(phoneMeta?.e164 ? [
                            { phone: phoneMeta.e164 },
                            { phone: phoneMeta.national },
                            { phone: phoneMeta.msg91Mobile },
                            { phone: `+${phoneMeta.national}` }
                        ] : [{ phone: cleanInput }])
                    ]
                }
            });

            if (!user) {
                return res.status(404).json({
                    success: false,
                    error: 'user_not_found',
                    message: 'No account found matching this email address, username, or phone number.'
                });
            }

            const otpCode = Math.floor(100000 + Math.random() * 900000).toString();
            const otpExpiresAt = new Date(Date.now() + 10 * 60 * 1000);

            await prisma.user.update({
                where: { id: user.id },
                data: { otpCode, otpExpiresAt }
            });

            let channel: 'email' | 'whatsapp' = 'email';
            let target = user.email || '';
            let dispatched = false;
            let dispatchError = '';

            // Priority 1: If user has an email, dispatch via EmailOtpService (IPv4 SMTP)
            if (user.email) {
                channel = 'email';
                target = user.email;
                try {
                    const emailResult = await EmailOtpService.sendPasswordResetOtp(user.email, otpCode);
                    if (emailResult.success) {
                        dispatched = true;
                    } else {
                        dispatchError = emailResult.message;
                        console.warn('[IdentityAuthController] Password reset email dispatch failed:', emailResult.message);
                        if (user.phone) {
                            const waResult = await Msg91OtpService.sendWhatsAppOtp(user.phone, otpCode);
                            if (waResult.success && (!waResult.simulated || process.env.NODE_ENV !== 'production')) {
                                dispatched = true;
                                channel = 'whatsapp';
                                target = user.phone;
                            }
                        }
                    }
                } catch (emailErr: any) {
                    dispatchError = emailErr.message;
                    console.warn('[IdentityAuthController] Email OTP dispatch error:', emailErr.message);
                    if (user.phone) {
                        try {
                            const waResult = await Msg91OtpService.sendWhatsAppOtp(user.phone, otpCode);
                            if (waResult.success && (!waResult.simulated || process.env.NODE_ENV !== 'production')) {
                                dispatched = true;
                                channel = 'whatsapp';
                                target = user.phone;
                            }
                        } catch (_) {}
                    }
                }
            } else if (user.phone) {
                // Priority 2: Dispatch via WhatsApp
                channel = 'whatsapp';
                target = user.phone;
                try {
                    const waResult = await Msg91OtpService.sendWhatsAppOtp(user.phone, otpCode);
                    if (waResult.success && (!waResult.simulated || process.env.NODE_ENV !== 'production')) {
                        dispatched = true;
                    } else {
                        dispatchError = waResult.message || 'WhatsApp verification dispatch failed.';
                    }
                } catch (smsErr: any) {
                    dispatchError = smsErr.message;
                    console.warn('[IdentityAuthController] Msg91 dispatch note:', smsErr.message);
                }
            } else {
                return res.status(400).json({
                    success: false,
                    error: 'no_contact_method',
                    message: 'No verified email or mobile phone is linked to this account for password recovery.'
                });
            }

            if (!dispatched) {
                if (process.env.NODE_ENV === 'production') {
                    await prisma.user.update({
                        where: { id: user.id },
                        data: { otpCode: null, otpExpiresAt: null }
                    }).catch(() => {});
                }
                return res.status(500).json({
                    success: false,
                    error: 'email_dispatch_failed',
                    message: `Failed to deliver password reset verification code. ${dispatchError || 'Please verify email transport configuration.'}`,
                    ...(process.env.NODE_ENV !== 'production' ? { devOtp: otpCode } : {})
                });
            }

            const tempToken = signTempToken({
                id: user.id,
                emailOrPhone: cleanInput,
                purpose: 'forgot_password'
            });

            // Mask target for user privacy
            const maskedTarget = channel === 'email'
                ? target.replace(/^(.)(.*)(@.*)$/, (_, a, b, c) => `${a}***${c}`)
                : target.slice(-4).padStart(target.length, '*');

            return res.json({
                success: true,
                channel,
                tempToken,
                identifier: cleanInput,
                message: channel === 'email'
                    ? `Verification code sent to ${maskedTarget}`
                    : `Verification code dispatched to WhatsApp (${maskedTarget})`,
                devOtp: process.env.NODE_ENV !== 'production' ? otpCode : undefined
            });
        } catch (err: any) {
            console.error('[IdentityAuthController] forgotPassword error:', err);
            return res.status(500).json({ success: false, error: 'server_error', message: err.message });
        }
    }

    /**
     * 8b. Verify Reset Password OTP
     */
    static async verifyResetOtp(req: any, res: any) {
        try {
            let { emailOrPhone, otp, tempToken } = req.body;
            if (!emailOrPhone && tempToken) {
                try {
                    const decoded: any = jwt.verify(tempToken, getJwtSecret());
                    if (decoded) emailOrPhone = decoded.emailOrPhone;
                } catch (_) {}
            }
            emailOrPhone = emailOrPhone || req.body.credential || req.body.email;
            if (!emailOrPhone || !otp) {
                return res.status(400).json({
                    success: false,
                    error: 'missing_fields',
                    message: 'Email, username, or phone and verification code are required'
                });
            }

            const cleanInput = String(emailOrPhone).trim();
            const phoneMeta = Msg91OtpService.normalizePhone(cleanInput);

            const user = await prisma.user.findFirst({
                where: {
                    OR: [
                        { email: { equals: cleanInput, mode: 'insensitive' } },
                        { username: { equals: cleanInput, mode: 'insensitive' } },
                        ...(phoneMeta?.e164 ? [
                            { phone: phoneMeta.e164 },
                            { phone: phoneMeta.national },
                            { phone: phoneMeta.msg91Mobile },
                            { phone: `+${phoneMeta.national}` }
                        ] : [{ phone: cleanInput }])
                    ]
                }
            });

            if (!user) {
                return res.status(404).json({ success: false, error: 'not_found', message: 'Account not found' });
            }

            let isValidOtp = false;
            if (user.otpCode === String(otp).trim() && user.otpExpiresAt && user.otpExpiresAt > new Date()) {
                isValidOtp = true;
            } else if (user.phone) {
                const whatsappVerify = await Msg91OtpService.verifyWhatsAppOtp(user.phone, String(otp).trim());
                isValidOtp = whatsappVerify.valid;
            }

            if (!isValidOtp) {
                return res.status(400).json({ success: false, error: 'invalid_otp', message: 'Invalid or expired verification code' });
            }

            const resetToken = jwt.sign(
                { id: user.id, emailOrPhone: cleanInput, purpose: 'reset_password' },
                getJwtSecret(),
                { expiresIn: '15m' }
            );

            return res.json({
                success: true,
                message: 'Verification code confirmed',
                resetToken,
                tempToken: resetToken
            });
        } catch (err: any) {
            console.error('[IdentityAuthController] verifyResetOtp error:', err);
            return res.status(500).json({ success: false, error: 'server_error', message: err.message });
        }
    }

    /**
     * 9. Reset Password with OTP or Reset Token
     */
    static async resetPassword(req: any, res: any) {
        try {
            let { emailOrPhone, otp, resetToken, tempToken, newPassword, password } = req.body;
            const finalToken = resetToken || tempToken;
            const finalPassword = newPassword || password;

            if (!emailOrPhone && finalToken) {
                try {
                    const decoded: any = jwt.verify(finalToken, getJwtSecret());
                    if (decoded) emailOrPhone = decoded.emailOrPhone;
                } catch (_) {}
            }
            emailOrPhone = emailOrPhone || req.body.credential || req.body.email;

            if (!emailOrPhone || (!otp && !finalToken) || !finalPassword) {
                return res.status(400).json({
                    success: false,
                    error: 'missing_fields',
                    message: 'Credentials, verification code or reset token, and new password are required'
                });
            }

            if (finalPassword.length < 6) {
                return res.status(400).json({
                    success: false,
                    error: 'weak_password',
                    message: 'Password must be at least 6 characters long'
                });
            }

            const cleanInput = String(emailOrPhone).trim();
            const phoneMeta = Msg91OtpService.normalizePhone(cleanInput);

            const user = await prisma.user.findFirst({
                where: {
                    OR: [
                        { email: { equals: cleanInput, mode: 'insensitive' } },
                        { username: { equals: cleanInput, mode: 'insensitive' } },
                        ...(phoneMeta?.e164 ? [
                            { phone: phoneMeta.e164 },
                            { phone: phoneMeta.national },
                            { phone: phoneMeta.msg91Mobile },
                            { phone: `+${phoneMeta.national}` }
                        ] : [{ phone: cleanInput }])
                    ]
                }
            });

            if (!user) {
                return res.status(404).json({ success: false, error: 'not_found', message: 'Account not found' });
            }

            let isValid = false;

            if (finalToken) {
                try {
                    const decoded: any = jwt.verify(finalToken, getJwtSecret());
                    if (decoded && (decoded.purpose === 'reset_password' || decoded.purpose === 'forgot_password') && decoded.id === user.id) {
                        isValid = true;
                    }
                } catch (e) {}
            }

            if (!isValid && otp) {
                if (user.otpCode === String(otp).trim() && user.otpExpiresAt && user.otpExpiresAt > new Date()) {
                    isValid = true;
                }
            }

            if (!isValid) {
                return res.status(400).json({ success: false, error: 'invalid_verification', message: 'Invalid or expired verification session' });
            }

            const salt = await bcrypt.genSalt(10);
            const passwordHash = await bcrypt.hash(finalPassword, salt);

            await prisma.user.update({
                where: { id: user.id },
                data: {
                    passwordHash,
                    otpCode: null,
                    otpExpiresAt: null
                }
            });

            return res.json({
                success: true,
                message: 'Password reset successfully. You can now sign in with your new password.'
            });
        } catch (err: any) {
            console.error('[IdentityAuthController] resetPassword error:', err);
            return res.status(500).json({ success: false, error: 'server_error', message: err.message });
        }
    }
}
